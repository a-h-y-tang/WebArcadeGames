// Sandlot Slugger — a timing-based home run contest.
//
// Script-level state and the pure helpers are deliberately global so the
// Playwright tests can read them and drive the game directly.

// --- Field geometry (one pixel is one foot across the field) ---
const CANVAS_W = 640;
const CANVAS_H = 420;
const GROUND_Y = 350;           // the grass line
const PLATE_X = 90;             // the sweet spot: where the ball crosses the plate
const PITCH_START_X = 326;      // the pitcher's release point, out at his hand
const RELEASE_Y = 238;
const MOUND_X = 345;

const ZONE_TOP = 250;           // strike zone, chest to knee
const ZONE_BOTTOM = 320;
const BAT_MIN_Y = ZONE_TOP - 30;
const BAT_MAX_Y = ZONE_BOTTOM + 25;
const BAT_STEP = 8;
const BAT_REACH = 26;           // how far from the ball the bat can still reach

const SWING_WINDOW = 30;        // px either side of the plate that the bat can cover
const FOUL_TIMING = 0.6;        // worse timing than this is a foul ball
const FENCE_FT = 330;
const FENCE_H = 30;
const TARGET_TOL = 12;          // feet either side of the hay cart that still counts

// --- Hitting physics ---
const MIN_EXIT = 62;            // ft/s off the bat for the feeblest contact
const MAX_EXIT = 130;           // ft/s for a flush swing
const G = 32;                   // ft/s²
const DRAG = 0.92;              // takes the sting out of the textbook range formula
const WIND_FT = 2.2;            // feet of carry per mph of wind
const V_EXAGGERATION = 2.2;     // the drawn arc is taller than life so it reads well

// --- Contest shape ---
const PITCHES_PER_ROUND = 10;
const RESULT_MS = 1000;
const BREAK_MS = 1700;
const SWING_ANIM_MS = 140;

const ROUNDS = [
    { pitcher: 'Warm-up arm', mix: ['fastball', 'fastball', 'changeup'], flightMs: 1400, wind: 5, target: 360 },
    { pitcher: 'The youth team ace', mix: ['fastball', 'changeup', 'curve'], flightMs: 1150, wind: -4, target: 385 },
    { pitcher: 'Deacon Hale', mix: ['fastball', 'curve', 'curve', 'changeup'], flightMs: 950, wind: 2, target: 400 },
];

const BREAK_BY_TYPE = { fastball: 10, changeup: 26, curve: 48 };

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const roundEl = document.getElementById('round');
const pitchesEl = document.getElementById('pitches');
const scoreEl = document.getElementById('score');
const homersEl = document.getElementById('homers');
const longestEl = document.getElementById('longest');
const bestEl = document.getElementById('best');
const pitcherEl = document.getElementById('pitcher');
const windEl = document.getElementById('wind');
const streakEl = document.getElementById('streak');
const streakBox = document.getElementById('streak-box');
const statusEl = document.getElementById('status');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');

// --- State ---
let state = 'idle';             // idle | running | over
let phase = 'pitch';            // pitch | flight | result | break
let round = 1;
let pitchNo = 0;
let score = 0;
let homers = 0;
let swings = 0;
let longest = 0;
let streak = 0;                 // consecutive home runs, and the multiplier with them
let best = null;
let batY = (ZONE_TOP + ZONE_BOTTOM) / 2;
let ball = null;                // { x, y, type, targetY, inZone, t0, dur, brk }
let flight = null;              // { d, angle, dur, t0, x0, y0, apex, done }
let lastResult = null;          // { kind, text, distance, points }
let nextAt = 0;                 // deadline for the result / between-rounds pause
let swungAt = -1e9;             // timestamp of the last swing, for the bat animation
let animId = null;

// --- Seeded randomness, so a test can replay the same pitches ---
let rngSeed = 1;

function setSeed(n) {
    rngSeed = (n | 0) || 1;
}

function rnd() {
    // xorshift32, scaled to [0, 1)
    rngSeed ^= rngSeed << 13;
    rngSeed ^= rngSeed >>> 17;
    rngSeed ^= rngSeed << 5;
    rngSeed |= 0;
    return ((rngSeed >>> 0) % 100000) / 100000;
}

function now() {
    return performance.now();
}

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function roundCfg(r = round) {
    return ROUNDS[clamp(r, 1, ROUNDS.length) - 1];
}

// --- Pure: planning a pitch ---
function planPitch(r) {
    const cfg = roundCfg(r);
    const type = cfg.mix[Math.floor(rnd() * cfg.mix.length)];
    const inZone = rnd() > 0.25;
    let targetY;
    if (inZone) {
        targetY = ZONE_TOP + 10 + rnd() * (ZONE_BOTTOM - ZONE_TOP - 20);
    } else {
        targetY = rnd() < 0.5
            ? ZONE_TOP - 8 - rnd() * 18        // high
            : ZONE_BOTTOM + 8 + rnd() * 16;    // low
    }
    return { type, targetY, inZone, brk: BREAK_BY_TYPE[type], dur: cfg.flightMs };
}

// --- Pure: contact ---
function contactFor(timingE, heightErr) {
    const a = Math.abs(timingE);
    const b = Math.abs(heightErr);
    const launchAngle = clamp(32 - heightErr * 38, 4, 72);
    if (a > 1 || b > 1) return { kind: 'miss', quality: 0, exitSpeed: 0, launchAngle };
    const quality = Math.max(0, 1 - Math.hypot(timingE, heightErr));
    if (a > FOUL_TIMING) return { kind: 'foul', quality, exitSpeed: 0, launchAngle };
    return {
        kind: 'hit',
        quality,
        exitSpeed: MIN_EXIT + quality * (MAX_EXIT - MIN_EXIT),
        launchAngle,
    };
}

// --- Pure: flight ---
function flightDistance(exitSpeed, launchAngle, wind) {
    const theta = (launchAngle * Math.PI) / 180;
    const range = ((exitSpeed * exitSpeed * Math.sin(2 * theta)) / G) * DRAG;
    return Math.max(0, range + (wind || 0) * WIND_FT);
}

// --- Pure: scoring ---
function scoreHit(distance, launchAngle, r) {
    const cfg = roundCfg(r);
    if (distance >= FENCE_FT) {
        const basePoints = 10 + Math.floor((distance - FENCE_FT) / 10);
        const bonus = Math.abs(distance - cfg.target) <= TARGET_TOL ? 25 : 0;
        return {
            kind: 'homer',
            base: basePoints,
            bonus,
            points: basePoints + bonus,
            text: bonus ? 'Home run — right on the hay cart!' : 'Home run!',
        };
    }
    if (launchAngle < 12) {
        return { kind: 'grounder', base: 0, bonus: 0, points: 0, text: 'Grounder — fielded at short' };
    }
    return { kind: 'flyout', base: 0, bonus: 0, points: 0, text: 'Caught out in the grass' };
}

// --- HUD ---
function updateHUD() {
    roundEl.textContent = `${clamp(round, 1, ROUNDS.length)} / ${ROUNDS.length}`;
    pitchesEl.textContent = `${Math.min(pitchNo, PITCHES_PER_ROUND)} / ${PITCHES_PER_ROUND}`;
    scoreEl.textContent = score;
    homersEl.textContent = homers;
    longestEl.textContent = longest ? `${Math.round(longest)} ft` : '—';
    bestEl.textContent = best == null ? '—' : best;

    const cfg = roundCfg();
    pitcherEl.textContent = state === 'idle' ? '—' : cfg.pitcher;
    windEl.textContent = state === 'idle'
        ? '—'
        : `${Math.abs(cfg.wind)} mph ${cfg.wind >= 0 ? 'out to the fence' : 'in off the fence'}`;

    const mult = Math.max(1, streak);
    streakEl.textContent = `×${mult}`;
    streakBox.classList.toggle('hidden', mult < 2);
}

function say(text) {
    statusEl.textContent = text;
}

// --- Swinging ---
function swing() {
    if (state !== 'running' || phase !== 'pitch' || !ball) return;
    swings += 1;
    swungAt = now();

    const timingE = (ball.x - PLATE_X) / SWING_WINDOW;
    const heightErr = (ball.y - batY) / BAT_REACH;
    const c = contactFor(timingE, heightErr);

    if (c.kind === 'miss') {
        streak = 0;
        lastResult = { kind: 'miss', text: 'Swing and a miss', distance: 0, points: 0 };
        say(lastResult.text);
        updateHUD();
        endPitch();
        return;
    }

    if (c.kind === 'foul') {
        streak = 0;
        lastResult = { kind: 'foul', text: 'Foul ball — back of the field', distance: 0, points: 0 };
        say(lastResult.text);
        updateHUD();
        endPitch();
        return;
    }

    const d = flightDistance(c.exitSpeed, c.launchAngle, roundCfg().wind);
    flight = {
        d,
        angle: c.launchAngle,
        x0: PLATE_X,
        y0: Math.min(ball.y, GROUND_Y - 10),
        apex: Math.min(((d * Math.tan((c.launchAngle * Math.PI) / 180)) / 4) * V_EXAGGERATION, GROUND_Y - 20),
        dur: 900 + d * 1.9,
        t0: now(),
    };
    phase = 'flight';
    say(d >= FENCE_FT ? 'Well struck!' : 'In play…');
}

/** Scores a ball that has come down, and closes out the pitch. */
function applyLanding(distance, launchAngle) {
    const s = scoreHit(distance, launchAngle, round);
    if (s.kind === 'homer') {
        streak = Math.min(3, streak + 1);
        homers += 1;
        score += s.points * streak;
    } else {
        streak = 0;
    }
    if (distance > longest) longest = distance;

    const mult = s.kind === 'homer' && streak > 1 ? ` ×${streak}` : '';
    lastResult = {
        kind: s.kind,
        text: `${s.text} ${Math.round(distance)} ft${s.kind === 'homer' ? ` · +${s.points * streak}${mult}` : ''}`,
        distance,
        points: s.kind === 'homer' ? s.points * streak : 0,
    };
    say(lastResult.text);
    updateHUD();
    endPitch();
}

// --- Pitch / round flow ---
function endPitch() {
    flight = null;
    if (pitchNo >= PITCHES_PER_ROUND) {
        endRound();
        return;
    }
    phase = 'result';
    nextAt = now() + RESULT_MS;
}

function endRound() {
    if (round >= ROUNDS.length) {
        endGame();
        return;
    }
    round += 1;
    pitchNo = 0;
    phase = 'break';
    nextAt = now() + BREAK_MS;
    ball = null;
    updateHUD();
    say(`Round ${round}: ${roundCfg().pitcher} takes the mound.`);
}

function nextPitch() {
    pitchNo += 1;
    const p = planPitch(round);
    ball = {
        x: PITCH_START_X,
        y: RELEASE_Y,
        type: p.type,
        targetY: p.targetY,
        inZone: p.inZone,
        brk: p.brk,
        dur: p.dur,
        t0: now(),
    };
    phase = 'pitch';
    updateHUD();
    if (pitchNo === 1) say(`${roundCfg().pitcher} winds up…`);
}

function startGame() {
    state = 'running';
    round = 1;
    pitchNo = 0;
    score = 0;
    homers = 0;
    swings = 0;
    longest = 0;
    streak = 0;
    lastResult = null;
    flight = null;
    batY = (ZONE_TOP + ZONE_BOTTOM) / 2;
    overlay.classList.remove('visible');
    updateHUD();
    nextPitch();
    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
}

function endGame() {
    state = 'over';
    phase = 'result';
    ball = null;
    flight = null;
    if (best == null || score > best) {
        best = score;
        try { localStorage.setItem('sandlot-slugger-best', String(best)); } catch (e) { /* private mode */ }
    }
    overlayTitle.textContent = homers ? 'Game over — nice cut!' : 'Game over';
    overlayScore.textContent = `${score} points · ${homers} home run${homers === 1 ? '' : 's'}`
        + (longest ? ` · longest ${Math.round(longest)} ft` : '');
    overlaySub.textContent = 'Press Space to bat again';
    btnStart.textContent = 'Bat Again';
    overlay.classList.add('visible');
    updateHUD();
    say(`That's the contest: ${score} points.`);
    draw();
}

// --- Loop ---
function loop(ts) {
    if (state !== 'running') return;

    if (phase === 'pitch' && ball) {
        const t = (ts - ball.t0) / ball.dur;
        ball.x = PITCH_START_X + (PLATE_X - PITCH_START_X) * t;
        ball.y = RELEASE_Y + (ball.targetY - RELEASE_Y - ball.brk) * t + ball.brk * t * t;
        if (ball.x < PLATE_X - SWING_WINDOW - 12) {
            lastResult = ball.inZone
                ? { kind: 'taken-strike', text: 'Strike — that one was there to hit', distance: 0, points: 0 }
                : { kind: 'ball', text: 'Ball — well left alone', distance: 0, points: 0 };
            say(lastResult.text);
            endPitch();
        }
    } else if (phase === 'flight' && flight) {
        const t = (ts - flight.t0) / flight.dur;
        if (t >= 1) {
            applyLanding(flight ? flight.d : 0, flight ? flight.angle : 0);
        }
    } else if ((phase === 'result' || phase === 'break') && ts >= nextAt) {
        nextPitch();
    }

    draw(ts);
    if (state === 'running') animId = requestAnimationFrame(loop);
}

// --- Drawing ---
function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, '#13243c');
    g.addColorStop(0.55, '#2b4a6f');
    g.addColorStop(1, '#6a7f8e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    // distant hills
    ctx.fillStyle = '#20384a';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= CANVAS_W; x += 40) {
        ctx.lineTo(x, GROUND_Y - 34 - 16 * Math.sin(x / 90) - 8 * Math.cos(x / 37));
    }
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // a little white church away past the outfield
    const cx = 462;
    ctx.fillStyle = '#20384f';
    ctx.fillRect(cx - 24, GROUND_Y - 60, 48, 34);
    ctx.fillRect(cx - 7, GROUND_Y - 88, 15, 30);
    ctx.beginPath();
    ctx.moveTo(cx - 9, GROUND_Y - 88);
    ctx.lineTo(cx, GROUND_Y - 110);
    ctx.lineTo(cx + 9, GROUND_Y - 88);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#33546f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, GROUND_Y - 110);
    ctx.lineTo(cx, GROUND_Y - 121);
    ctx.moveTo(cx - 4, GROUND_Y - 117);
    ctx.lineTo(cx + 4, GROUND_Y - 117);
    ctx.stroke();

    // trees behind the fence
    for (const [x, h] of [[508, 30], [548, 44], [592, 32], [624, 24]]) {
        ctx.fillStyle = '#1d3a2b';
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 24 - h * 0.5, h * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a2016';
        ctx.fillRect(x - 2, GROUND_Y - 26, 4, 26);
    }
}

function drawGround() {
    ctx.fillStyle = '#2f6b3a';
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);
    // mowed stripes
    ctx.fillStyle = '#35793f';
    for (let x = 0; x < CANVAS_W; x += 56) ctx.fillRect(x, GROUND_Y, 28, CANVAS_H - GROUND_Y);
    // infield dirt around the plate
    ctx.fillStyle = '#8a6239';
    ctx.beginPath();
    ctx.ellipse(PLATE_X + 10, GROUND_Y + 22, 120, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    // home plate
    ctx.fillStyle = '#f3f6fb';
    ctx.beginPath();
    ctx.moveTo(PLATE_X - 14, GROUND_Y + 8);
    ctx.lineTo(PLATE_X + 14, GROUND_Y + 8);
    ctx.lineTo(PLATE_X + 10, GROUND_Y + 16);
    ctx.lineTo(PLATE_X - 10, GROUND_Y + 16);
    ctx.closePath();
    ctx.fill();
}

function drawFence() {
    const x = PLATE_X + FENCE_FT;
    const top = GROUND_Y - FENCE_H;
    ctx.fillStyle = '#3f3122';
    ctx.fillRect(x, top, 11, FENCE_H);
    ctx.fillStyle = '#56412c';
    for (let y = top + 2; y < GROUND_Y; y += 7) ctx.fillRect(x, y, 11, 4);
    ctx.fillStyle = '#f6e27a';
    ctx.fillRect(x - 1, top - 4, 13, 4);          // the yellow top rail
    ctx.fillStyle = '#e9edf3';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${FENCE_FT} ft`, x + 5, top - 30);

    // a flag on the fence, streaming the way the wind is blowing
    const wind = state === 'idle' ? ROUNDS[0].wind : roundCfg().wind;
    const dir = wind >= 0 ? 1 : -1;
    const poleY = top - 26;
    ctx.strokeStyle = '#9aa4b2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 5, top - 4);
    ctx.lineTo(x + 5, poleY);
    ctx.stroke();
    ctx.fillStyle = '#d8604a';
    ctx.beginPath();
    ctx.moveTo(x + 5, poleY);
    ctx.lineTo(x + 5 + dir * 16, poleY + 5);
    ctx.lineTo(x + 5, poleY + 10);
    ctx.closePath();
    ctx.fill();
}

function drawHayCart() {
    const cfg = roundCfg();
    const x = PLATE_X + cfg.target;
    const y = GROUND_Y + 6;
    ctx.fillStyle = '#7a5a2c';
    ctx.fillRect(x - 16, y - 12, 32, 10);
    ctx.fillStyle = '#d8b24a';
    ctx.beginPath();
    ctx.ellipse(x, y - 18, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a8842f';
    ctx.lineWidth = 1;
    for (let i = -10; i <= 10; i += 5) {
        ctx.beginPath();
        ctx.moveTo(x + i, y - 26);
        ctx.lineTo(x + i, y - 11);
        ctx.stroke();
    }
    ctx.fillStyle = '#3b2b1a';
    for (const dx of [-11, 11]) {
        ctx.beginPath();
        ctx.arc(x + dx, y, 5, 0, Math.PI * 2);
        ctx.fill();
    }
    if (state === 'running') {
        ctx.fillStyle = '#f6e27a';
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${cfg.target} ft`, x, y + 16);
    }
}

function drawPitcher() {
    const y = GROUND_Y;
    ctx.fillStyle = '#7a5733';
    ctx.beginPath();
    ctx.ellipse(MOUND_X, y + 8, 46, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    const windingUp = !(phase === 'pitch' && ball && ball.x < PITCH_START_X - 18);
    const hip = y - 54;
    const shoulder = y - 96;

    ctx.strokeStyle = '#dfe7f1';
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(MOUND_X, hip);
    ctx.lineTo(MOUND_X, shoulder);                       // trunk
    ctx.moveTo(MOUND_X, hip);
    ctx.lineTo(MOUND_X + 16, y + 2);                     // back leg
    ctx.moveTo(MOUND_X, hip);
    ctx.lineTo(MOUND_X - (windingUp ? 10 : 26), y + 2);  // stride toward the plate
    ctx.stroke();

    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(MOUND_X, shoulder + 6);
    if (windingUp) {
        ctx.lineTo(MOUND_X + 20, shoulder - 22);         // arm cocked back
    } else {
        ctx.lineTo(PITCH_START_X, RELEASE_Y);            // arm out at the release point
    }
    ctx.moveTo(MOUND_X, shoulder + 8);
    ctx.lineTo(MOUND_X + 14, shoulder + 26);             // glove arm
    ctx.stroke();

    ctx.fillStyle = '#f2d2ab';
    ctx.beginPath();
    ctx.arc(MOUND_X - 1, shoulder - 12, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b2452f';
    ctx.beginPath();
    ctx.arc(MOUND_X - 1, shoulder - 15, 12, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(MOUND_X - 17, shoulder - 16, 10, 3);
}

function drawBatter() {
    const y = GROUND_Y + 8;             // the batter stands a touch in front of the plate line
    const bx = PLATE_X - 34;            // his feet, just back from the plate
    const swinging = now() - swungAt < SWING_ANIM_MS;
    const hip = y - 74;
    const shoulder = y - 122;

    ctx.strokeStyle = '#e8eef7';
    ctx.lineCap = 'round';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(bx, hip);
    ctx.lineTo(bx, shoulder);                       // trunk
    ctx.moveTo(bx, hip);
    ctx.lineTo(bx - 14, y);                         // back leg
    ctx.moveTo(bx, hip);
    ctx.lineTo(bx + 16, y);                         // front leg, striding at the pitcher
    ctx.stroke();

    ctx.fillStyle = '#f2d2ab';
    ctx.beginPath();
    ctx.arc(bx + 3, shoulder - 14, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f6fbd';
    ctx.beginPath();
    ctx.arc(bx + 3, shoulder - 17, 13, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(bx + 11, shoulder - 18, 11, 3);

    // hands on the bat, at whatever height the bat is being held
    const hx = PLATE_X - 14;
    ctx.strokeStyle = '#e8eef7';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(bx, shoulder + 6);
    ctx.lineTo(hx, batY);
    ctx.stroke();

    ctx.save();
    ctx.translate(hx, batY);
    ctx.rotate(swinging ? 0.04 : -0.62);
    const grd = ctx.createLinearGradient(0, 0, 54, 0);
    grd.addColorStop(0, '#b4894f');
    grd.addColorStop(1, '#eccf9c');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.lineTo(52, -7);
    ctx.lineTo(52, 7);
    ctx.lineTo(0, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (swinging) {
        ctx.strokeStyle = 'rgba(255,255,255,0.38)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(hx, batY, 54, -0.85, 0.4);
        ctx.stroke();
    }
}

function drawZone() {
    if (state !== 'running' || phase !== 'pitch') return;
    ctx.strokeStyle = 'rgba(246,226,122,0.45)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.strokeRect(PLATE_X - 16, ZONE_TOP, 32, ZONE_BOTTOM - ZONE_TOP);
    ctx.setLineDash([]);
}

function drawBall() {
    if (phase === 'pitch' && ball) {
        const closeness = clamp((PITCH_START_X - ball.x) / (PITCH_START_X - PLATE_X), 0, 1.2);
        const r = 4.5 + closeness * 2.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c04a3a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ball.x + r * 0.35, ball.y, r * 0.75, 1.1, 2.6);
        ctx.stroke();
        return;
    }
    if (phase === 'flight' && flight) {
        const t = clamp((now() - flight.t0) / flight.dur, 0, 1);
        const x = flight.x0 + flight.d * t;
        const y = GROUND_Y - ((GROUND_Y - flight.y0) * (1 - t) + 4 * flight.apex * t * (1 - t));
        // trail
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k <= 14; k++) {
            const tt = t * (k / 14);
            const px = flight.x0 + flight.d * tt;
            const py = GROUND_Y - ((GROUND_Y - flight.y0) * (1 - tt) + 4 * flight.apex * tt * (1 - tt));
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawLandingMark() {
    if (!lastResult || !lastResult.distance || phase !== 'result') return;
    const x = PLATE_X + lastResult.distance;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(x, GROUND_Y + 4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (const r of [10, 17]) {
        ctx.beginPath();
        ctx.ellipse(x, GROUND_Y + 4, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function drawBanner() {
    if (state === 'idle') return;
    const text = phase === 'break'
        ? `Round ${round} — ${roundCfg().pitcher}`
        : lastResult && (phase === 'result' || state === 'over') ? lastResult.text : '';
    if (!text) return;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 28;
    ctx.fillStyle = 'rgba(8,12,20,0.72)';
    ctx.fillRect((CANVAS_W - w) / 2, 22, w, 32);
    ctx.fillStyle = lastResult && lastResult.kind === 'homer' && phase === 'result' ? '#f6e27a' : '#e6edf3';
    ctx.fillText(text, CANVAS_W / 2, 38);
}

function drawPitchLabel() {
    if (state !== 'running' || phase !== 'pitch' || !ball) return;
    ctx.fillStyle = 'rgba(230,237,243,0.75)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(ball.type, CANVAS_W - 12, 12);
}

function draw() {
    drawSky();
    drawGround();
    drawFence();
    drawHayCart();
    drawPitcher();
    drawZone();
    drawBatter();
    drawBall();
    drawLandingMark();
    drawPitchLabel();
    drawBanner();
}

// --- Input ---
function pressAction() {
    if (state !== 'running') {
        startGame();
        return;
    }
    swing();
}

function moveBat(dy) {
    batY = clamp(batY + dy, BAT_MIN_Y, BAT_MAX_Y);
    if (state !== 'running') draw();
}

document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        pressAction();
    } else if (e.key === 'Enter') {
        if (state !== 'running') startGame();
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveBat(-BAT_STEP);
    } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveBat(BAT_STEP);
    }
});

function canvasY(e) {
    const rect = canvas.getBoundingClientRect();
    return (e.clientY - rect.top) * (CANVAS_H / rect.height);
}

canvas.addEventListener('mousemove', (e) => {
    batY = clamp(canvasY(e), BAT_MIN_Y, BAT_MAX_Y);
    if (state !== 'running') draw();
});

canvas.addEventListener('click', (e) => {
    if (state !== 'running') {
        startGame();
        return;
    }
    batY = clamp(canvasY(e), BAT_MIN_Y, BAT_MAX_Y);
    swing();
});

btnStart.addEventListener('click', (e) => {
    e.stopPropagation();
    startGame();
});

// --- Init ---
try {
    const stored = localStorage.getItem('sandlot-slugger-best');
    best = stored == null ? null : parseInt(stored, 10);
} catch (e) {
    best = null;
}
setSeed((Date.now() % 100000) + 1);
updateHUD();
draw();
