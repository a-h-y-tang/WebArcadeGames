// Noah's Dove — see DESIGN.md. All game logic is in world units: the sky is
// always HEIGHT units tall and viewW units wide, whatever size it is drawn at.

// --- Dimensions & tuning constants ---
const HEIGHT = 600;
const MIN_VIEW_W = 400;       // a narrow phone sees this much sky
const MAX_VIEW_W = 900;       // a wide window sees this much

const BIRD_X = 90;            // the dove's fixed horizontal position
const BIRD_R = 14;            // half-size of her collision box
const START_Y = HEIGHT * 0.42;

const GRAVITY = 0.45;         // downward acceleration per physics tick
const FLAP = -8;              // upward velocity applied on a flap
const MAX_FALL = 12;          // terminal downward velocity

const PIPE_W = 62;            // width of a gate (cloud above, peak below)
const FIRST_GATE_X = 460;     // where the first gate stands after a (re)start
const GAP_MARGIN = 50;        // least rock or cloud above and below a gap
const STAGE_BREATHER = 70;    // extra open sky before each new flight

const LIVES = 3;
const LEAVES_PER_LIFE = 10;
const LEAF_REACH = 26;

const TICK_MS = 22;           // fixed physics timestep
const MAX_STEPS = 5;          // most physics steps in one frame
const CRASH_TICKS = 40;       // how long the dove tumbles after a crash
const BANNER_TICKS = 110;
const RESTART_DELAY_MS = 450; // a late flap must not skip the game-over screen

// The twelve flights follow Genesis 8 in verse order.
//   gates: how many to clear     gap: height of each opening
//   speed: scroll per tick       spacing: distance between gates
//   shift: most a gap may move from the last one
//   gust: strength of the winds between gates (0 = calm)
//   water: depth of the flood at the bottom of the sky
const STAGES = [
    { name: 'A Wind over the Waters', ref: 'Genesis 8:1',  gates: 4,  gap: 195, speed: 2.2, spacing: 250, shift: 90,  gust: 0,    water: 130 },
    { name: 'The Rain Is Stilled',    ref: 'Genesis 8:2',  gates: 5,  gap: 185, speed: 2.3, spacing: 245, shift: 110, gust: 0,    water: 121 },
    { name: 'The Waters Go Down',     ref: 'Genesis 8:3',  gates: 5,  gap: 178, speed: 2.4, spacing: 240, shift: 125, gust: 0,    water: 112 },
    { name: 'The Ark at Rest',        ref: 'Genesis 8:4',  gates: 6,  gap: 172, speed: 2.5, spacing: 240, shift: 135, gust: 0,    water: 103 },
    { name: 'The Tops of the Mountains', ref: 'Genesis 8:5', gates: 6, gap: 167, speed: 2.6, spacing: 240, shift: 145, gust: 0.05, water: 94 },
    { name: 'The Open Window',        ref: 'Genesis 8:6',  gates: 7,  gap: 162, speed: 2.7, spacing: 238, shift: 150, gust: 0.06, water: 85 },
    { name: 'The Dove Goes Out',      ref: 'Genesis 8:8',  gates: 7,  gap: 158, speed: 2.8, spacing: 238, shift: 155, gust: 0.07, water: 76 },
    { name: 'No Place to Rest',       ref: 'Genesis 8:9',  gates: 8,  gap: 154, speed: 2.9, spacing: 236, shift: 160, gust: 0.08, water: 67 },
    { name: 'Seven Days More',        ref: 'Genesis 8:10', gates: 8,  gap: 150, speed: 3.0, spacing: 236, shift: 160, gust: 0.09, water: 58 },
    { name: 'The Olive Leaf',         ref: 'Genesis 8:11', gates: 9,  gap: 147, speed: 3.1, spacing: 236, shift: 165, gust: 0.10, water: 50 },
    { name: 'Sent Out Again',         ref: 'Genesis 8:12', gates: 9,  gap: 144, speed: 3.2, spacing: 236, shift: 165, gust: 0.11, water: 42 },
    { name: 'Dry Land',               ref: 'Genesis 8:13', gates: 10, gap: 141, speed: 3.3, spacing: 236, shift: 170, gust: 0.12, water: 34 },
];
const TOTAL_GATES = STAGES.reduce((n, s) => n + s.gates, 0);

/** Index of a flight's first gate, counting from the start of the journey. */
function stageStart(i) {
    let n = 0;
    for (let k = 0; k < i; k++) n += STAGES[k].gates;
    return n;
}

/** The flight that gate number `index` belongs to. */
function stageOf(index) {
    let i = 0;
    while (i < STAGES.length - 1 && index >= stageStart(i + 1)) i++;
    return i;
}

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const wrapper = document.getElementById('canvas-wrapper');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const livesEl = document.getElementById('lives');
const leavesEl = document.getElementById('leaves');
const stageEl = document.getElementById('stage');
const stageNameEl = document.getElementById('stage-name');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const btnContinue = document.getElementById('btn-continue');

// --- Saved progress (a browser may refuse storage; the game still runs) ---
const BEST_KEY = 'noahs-dove-best';
const OLD_BEST_KEY = 'flappy-best';     // used before the twelve flights
const REACHED_KEY = 'noahs-dove-reached';

function load(key) {
    try { return parseInt(localStorage.getItem(key), 10) || 0; } catch (_) { return 0; }
}
function save(key, value) {
    try { localStorage.setItem(key, value); } catch (_) { /* play on without saving */ }
}

// --- State ---
// state: idle | running | paused | over | won
// phase (within a run): fly | crash (tumbling) | ready (hovering until a flap)
let state = 'idle';
let phase = 'fly';
let phaseTicks = 0;
let bird = { x: BIRD_X, y: START_Y, vy: 0 };
let pipes = [];               // gates: { index, x, gapY, gap, lead, gust, leaf, passed }
let score = 0;
let best = load(BEST_KEY) || load(OLD_BEST_KEY);
let lives = LIVES;
let leaves = 0;
let lastLeafIndex = -1;       // a leaf already gathered does not grow back
let stage = 0;
let reached = Math.min(load(REACHED_KEY), STAGES.length - 1);
let gatesPassed = 0;          // whole journey, not just this flight
let spawned = 0;
let floorY = HEIGHT - STAGES[0].water;
let bannerTicks = 0;
let endedAt = -Infinity;

// Cosmetic only
let dist = 0;
let mood = 0;                 // sky colour, eased towards the current flight
let clock = 0;
let wingTicks = 0;

let viewW = MIN_VIEW_W;
let viewScale = 1;
let lastTime = null;

// --- Lifecycle ---
function startGame(fromStage = 0) {
    score = 0;
    lives = LIVES;
    leaves = 0;
    lastLeafIndex = -1;
    gatesPassed = stageStart(fromStage);
    enterStage(fromStage);
    floorY = HEIGHT - STAGES[stage].water;
    mood = stage;
    state = 'running';
    lastTime = null;
    resetSky();
    phase = 'fly';
    flap(); // an immediate hop
    hideOverlay();
    updateHud();
}

/** Puts the dove in open air, with the next uncleared gate well ahead. */
function resetSky() {
    bird = { x: BIRD_X, y: START_Y, vy: 0 };
    pipes = [];
    spawned = gatesPassed;
    spawnAhead();
}

function enterStage(i) {
    stage = i;
    bannerTicks = BANNER_TICKS;
    if (i > reached) {
        reached = i;
        save(REACHED_KEY, reached);
    }
    updateHud();
}

function loseLife() {
    lives--;
    updateHud();
    if (lives <= 0) {
        endGame();
        return;
    }
    phase = 'crash';
    phaseTicks = CRASH_TICKS;
    bird.vy = -5;
}

function bankBest() {
    if (score <= best) return false;
    best = score;
    save(BEST_KEY, best);
    updateHud();
    return true;
}

function endGame() {
    if (state === 'over' || state === 'won') return;
    state = 'over';
    endedAt = performance.now();
    const isBest = bankBest();
    showOverlay('Rest Your Wings', `${score}`,
        `${isBest ? 'A new best! ' : ''}You reached Flight ${stage + 1}, ${STAGES[stage].name}. Press Space to fly again`,
        'Play Again');
}

function winGame() {
    state = 'won';
    endedAt = performance.now();
    bankBest();
    showOverlay('Dry Land!', `${score}`,
        'The dove has found a home, and the waters are gone from the earth. Press Space to fly again',
        'Play Again');
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showOverlay('Paused', '', 'Press P to resume', 'Resume');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    lastTime = null;
    // Hover until the player is ready, rather than dropping her at once.
    if (phase === 'fly') phase = 'ready';
    hideOverlay();
}

function showOverlay(title, scoreText, sub, button) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = button;
    offerContinue();
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

function offerContinue() {
    btnContinue.hidden = state === 'paused' || reached === 0;
    btnContinue.textContent = `Continue from Flight ${reached + 1}`;
}

function updateHud() {
    scoreEl.textContent = score;
    bestEl.textContent = best;
    leavesEl.textContent = leaves;
    livesEl.textContent = '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, LIVES - lives));
    livesEl.setAttribute('aria-label', `${lives} ${lives === 1 ? 'life' : 'lives'}`);
    stageEl.textContent = `${stage + 1}/${STAGES.length}`;
    stageNameEl.textContent = `${STAGES[stage].name} · ${STAGES[stage].ref}`;
}

// --- Gates ---
function spawnPipe() {
    const index = spawned++;
    const s = STAGES[stageOf(index)];
    const prev = pipes[pipes.length - 1];
    const opensFlight = index > 0 && index === stageStart(stageOf(index));
    const x = prev ? prev.x + s.spacing + (opensFlight ? STAGE_BREATHER : 0) : FIRST_GATE_X;
    const lead = prev ? x - prev.x - PIPE_W : FIRST_GATE_X - BIRD_X - 60;

    // The gap wanders from the last one by at most `shift`, so there is always
    // time to climb or fall to it, and it always clears the water.
    const prevMid = prev ? prev.gapY + prev.gap / 2 : START_Y;
    const lo = GAP_MARGIN + s.gap / 2;
    const hi = HEIGHT - s.water - GAP_MARGIN - s.gap / 2;
    const from = Math.max(lo, prevMid - s.shift);
    const to = Math.min(hi, prevMid + s.shift);
    const mid = Math.max(lo, Math.min(hi, from + Math.random() * (to - from)));

    const p = { index, x, gapY: mid - s.gap / 2, gap: s.gap, lead, gust: 0, leaf: null, passed: false };
    if (s.gust && index % 3 === 1) p.gust = Math.random() < 0.5 ? s.gust : -s.gust;
    if (index % 2 === 1 && index > lastLeafIndex) {
        p.leaf = { dx: lead / 2, y: (prevMid + mid) / 2 + (Math.random() - 0.5) * 60, taken: false };
    }
    pipes.push(p);
}

/** Keeps gates coming, always from beyond the right-hand edge of the view. */
function spawnAhead() {
    while (spawned < TOTAL_GATES && (!pipes.length || pipes[pipes.length - 1].x < viewW)) spawnPipe();
}

function gatherLeaf(leaf, index = lastLeafIndex) {
    leaf.taken = true;
    lastLeafIndex = index;
    leaves++;
    score++;
    if (leaves % LEAVES_PER_LIFE === 0) lives = Math.min(LIVES, lives + 1);
    updateHud();
}

function flap() {
    if (phase === 'crash') return;
    phase = 'fly';
    bird.vy = FLAP;
    wingTicks = 12;
}

// --- Physics: one fixed step ---
function tick() {
    if (bannerTicks > 0) bannerTicks--;
    if (wingTicks > 0) wingTicks--;
    floorY += (HEIGHT - STAGES[stage].water - floorY) * 0.02;
    mood += (stage - mood) * 0.02;

    if (phase === 'ready') return;
    if (phase === 'crash') {
        tumble();
        return;
    }

    const speed = STAGES[stage].speed;
    dist += speed;
    for (const p of pipes) p.x -= speed;
    pipes = pipes.filter(p => p.x + PIPE_W > -20);
    spawnAhead();

    let wind = 0;
    for (const p of pipes) if (inWind(p)) wind += p.gust;
    bird.vy = Math.min(bird.vy + GRAVITY + wind, MAX_FALL);
    bird.y += bird.vy;

    // The top of the sky stops her gently
    if (bird.y < BIRD_R) {
        bird.y = BIRD_R;
        bird.vy = 0;
    }

    for (const p of pipes) {
        if (p.leaf && !p.leaf.taken && Math.hypot(p.x - p.leaf.dx - BIRD_X, p.leaf.y - bird.y) < LEAF_REACH) {
            gatherLeaf(p.leaf, p.index);
        }
    }

    if (hitsSomething()) {
        loseLife();
        return;
    }

    for (const p of pipes) {
        if (!p.passed && p.x + PIPE_W < BIRD_X - BIRD_R) {
            p.passed = true;
            clearGate();
            if (state === 'won') return;
        }
    }
}

function inWind(p) {
    return !!p.gust && BIRD_X < p.x && BIRD_X > p.x - p.lead;
}

function hitsSomething() {
    if (bird.y + BIRD_R >= floorY) {
        bird.y = floorY - BIRD_R;
        return true;
    }
    return pipes.some(p => BIRD_X + BIRD_R > p.x && BIRD_X - BIRD_R < p.x + PIPE_W
        && (bird.y - BIRD_R < p.gapY || bird.y + BIRD_R > p.gapY + p.gap));
}

function clearGate() {
    gatesPassed++;
    score++;
    updateHud();
    if (gatesPassed >= TOTAL_GATES) winGame();
    else if (stageOf(gatesPassed) !== stage) enterStage(stageOf(gatesPassed));
}

/** After a crash the dove tumbles a moment, then hovers until the next flap. */
function tumble() {
    bird.vy = Math.min(bird.vy + GRAVITY, MAX_FALL);
    bird.y = Math.min(bird.y + bird.vy, floorY - BIRD_R);
    if (--phaseTicks > 0) return;
    stage = stageOf(gatesPassed);
    resetSky();
    phase = 'ready';
    updateHud();
}

// ---------------------------------------------------------------------------
// Fitting the screen. The canvas takes all the room the page has left; the sky
// stays 600 units tall and simply shows more of what lies ahead when it is wide.
// ---------------------------------------------------------------------------
const px = v => parseFloat(v) || 0;

function fitBoard() {
    const body = getComputedStyle(document.body);
    const chrome = container.offsetHeight - wrapper.offsetHeight;
    const availW = document.documentElement.clientWidth - px(body.paddingLeft) - px(body.paddingRight);
    const availH = Math.max(120, window.innerHeight - px(body.paddingTop) - px(body.paddingBottom) - chrome - 2);

    viewW = Math.max(MIN_VIEW_W, Math.min(MAX_VIEW_W, (availW / availH) * HEIGHT));
    const scale = Math.min(availW / viewW, availH / HEIGHT);
    const cssW = Math.floor(viewW * scale);
    const cssH = Math.floor(HEIGHT * scale);
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    viewScale = canvas.height / HEIGHT;
    // The overlay sizes its text from the canvas, so it never spills out.
    wrapper.style.setProperty('--u', Math.min(cssW / 22, cssH / 17, 24) + 'px');
}

// The shared touch layer makes room for its buttons by padding the body, and
// phone address bars slide away; neither reliably fires a resize event. So
// re-measure a few times a second, and refit only when something has changed.
let lastFitCheck = -Infinity;
let lastFitKey = '';
function maybeFit(now) {
    if (now - lastFitCheck < 150) return;
    lastFitCheck = now;
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio,
        getComputedStyle(document.body).paddingBottom,
        container.offsetHeight - wrapper.offsetHeight].join();
    if (key === lastFitKey) return;
    lastFitKey = key;
    fitBoard();
}

// --- The one and only frame loop ---
function loop(now) {
    maybeFit(now);
    let ahead = 1; // how far between the last two physics steps to draw
    if (state === 'running') {
        if (lastTime == null) lastTime = now;
        let acc = now - lastTime;
        for (let n = 0; acc >= TICK_MS && n < MAX_STEPS && state === 'running'; n++) {
            tick();
            acc -= TICK_MS;
        }
        acc %= TICK_MS; // after a stall, drop the backlog instead of racing through it
        lastTime = now - acc;
        if (state === 'running' && phase === 'fly') ahead = acc / TICK_MS;
    }
    clock = now;
    draw(ahead);
    requestAnimationFrame(loop);
}

// --- Rendering ---
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join()})`;

// Sky from the last of the storm, through dawn, to a clear morning.
const SKY = [
    { top: [43, 54, 84],   low: [125, 135, 156], cloud: [74, 84, 108],   sea: [30, 62, 92] },
    { top: [59, 79, 122],  low: [242, 199, 155], cloud: [112, 116, 146], sea: [30, 79, 122] },
    { top: [74, 150, 210], low: [253, 240, 200], cloud: [150, 166, 190], sea: [38, 110, 156] },
];
function skyColour(part) {
    const t = Math.min(0.9999, mood / (STAGES.length - 1)) * 2;
    const i = Math.floor(t);
    return mix(SKY[i][part], SKY[i + 1][part], t - i);
}

function draw(ahead = 1) {
    const behind = 1 - ahead;
    const slide = STAGES[stage].speed * behind;
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);

    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, skyColour('top'));
    sky.addColorStop(1, skyColour('low'));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW + 1, HEIGHT);

    if (state === 'won') drawRainbow();
    drawRidge(0.12, 95, 'rgba(255,255,255,0.10)', 0);
    drawRidge(0.28, 60, 'rgba(20,30,50,0.16)', 2);
    drawArk();
    if (stage === 0) drawRain();

    for (const p of pipes) if (p.gust) drawWind(p, slide);
    for (const p of pipes) drawGate(p, slide);
    drawWater();
    for (const p of pipes) if (p.leaf && !p.leaf.taken) {
        drawLeaf(p.x + slide - p.leaf.dx, p.leaf.y + Math.sin(clock / 300 + p.index) * 3, 1.5);
    }
    drawBird(bird.y - (phase === 'fly' ? bird.vy * behind : 0));
    if (state === 'running' || state === 'paused') {
        drawProgress();
        drawMessages();
    }
}

/** Distant mountains: overlapping slow waves, scrolling slower than the gates. */
function drawRidge(rate, size, colour, seed) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= viewW + 12; x += 12) {
        const u = (x + dist * rate) / 100 + seed;
        const h = Math.abs(Math.sin(u)) * 0.6 + Math.abs(Math.sin(u * 0.43 + 1)) * 0.5;
        ctx.lineTo(x, floorY - 10 - h * size);
    }
    ctx.lineTo(viewW + 12, HEIGHT);
    ctx.fill();
}

function drawArk() {
    const x = viewW * 0.72 - (dist * 0.18) % (viewW + 500);
    for (const at of [x, x + viewW + 500]) {
        if (at < -90 || at > viewW + 90) continue;
        ctx.save();
        ctx.translate(at, floorY + 3 + Math.sin(clock / 900) * 1.5);
        ctx.fillStyle = '#5b3a22';
        ctx.beginPath();
        ctx.moveTo(-48, -20);
        ctx.lineTo(48, -20);
        ctx.quadraticCurveTo(44, 6, 28, 8);
        ctx.lineTo(-28, 8);
        ctx.quadraticCurveTo(-44, 6, -48, -20);
        ctx.fill();
        ctx.fillStyle = '#7a5232';
        ctx.fillRect(-26, -36, 52, 16);
        ctx.fillStyle = '#4a2f1b';
        ctx.beginPath();
        ctx.moveTo(-32, -36);
        ctx.lineTo(0, -48);
        ctx.lineTo(32, -36);
        ctx.fill();
        ctx.fillStyle = '#ffe7a3'; // the window he opened
        ctx.fillRect(-4, -32, 8, 7);
        ctx.restore();
    }
}

function drawRain() {
    ctx.strokeStyle = 'rgba(200,215,240,0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < viewW / 11; i++) {
        const x = (i * 97.3) % viewW;
        const y = (i * 53.7 + clock * 0.45) % floorY;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y + 12);
    }
    ctx.stroke();
}

function drawRainbow() {
    ['#e05a5a', '#e99a4b', '#efd85c', '#69b56b', '#5a8fd0', '#8a6bbd'].forEach((c, i) => {
        ctx.strokeStyle = c;
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(viewW / 2, floorY, Math.min(viewW * 0.46, 400) - i * 9, Math.PI, 0);
        ctx.stroke();
    });
    ctx.globalAlpha = 1;
}

/** Streaks and chevrons between two gates show which way the wind is blowing. */
function drawWind(p, slide) {
    const right = p.x + slide;
    const left = right - p.lead;
    const dir = Math.sign(p.gust);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(left, 0, p.lead, floorY);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
        const x = left + ((i * 0.37 + 0.13) % 1) * p.lead;
        const travel = (i * 71 + clock * 0.13) % floorY;
        const y = dir > 0 ? travel : floorY - travel;
        ctx.moveTo(x, y - dir * 26);
        ctx.lineTo(x, y);
        ctx.moveTo(x - 5, y - dir * 6);
        ctx.lineTo(x, y);
        ctx.lineTo(x + 5, y - dir * 6);
    }
    ctx.stroke();
}

/** A storm cloud above and a mountain peak below, with clear air between. */
function drawGate(p, slide) {
    const x = p.x + slide;
    if (x > viewW + 40) return;
    const mid = x + PIPE_W / 2;
    const seed = p.index || 0;

    // Cloud: its puffs reach down to the edge of the gap and no further.
    ctx.fillStyle = skyColour('cloud');
    ctx.beginPath();
    ctx.rect(x, -5, PIPE_W, Math.max(0, p.gapY - 11));
    for (let y = p.gapY - 32, i = seed; y > -30; y -= 34, i++) {
        const r = 19 + (i % 3) * 3;
        ctx.moveTo(x + 5 + r, y);
        ctx.arc(x + 5, y, r, 0, Math.PI * 2);
        ctx.moveTo(x + PIPE_W - 5 + r, y - 9);
        ctx.arc(x + PIPE_W - 5, y - 9, r, 0, Math.PI * 2);
    }
    for (const [dx, r] of [[13, 15], [31, 18], [49, 15]]) {
        ctx.moveTo(x + dx + r, p.gapY - r);
        ctx.arc(x + dx, p.gapY - r, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath();
    for (let y = p.gapY - 44, i = seed; y > -30; y -= 68, i++) {
        const cx = x + 16 + (i % 2) * 18;
        ctx.moveTo(cx + 15, y);
        ctx.ellipse(cx, y, 15, 9, -0.2, 0, Math.PI * 2);
    }
    ctx.fill();

    // Peak
    const top = p.gapY + p.gap;
    const base = HEIGHT;
    const flare = Math.min(34, (base - top) * 0.16);
    ctx.fillStyle = '#7a6a58';
    ctx.beginPath();
    ctx.moveTo(x - flare, base);
    ctx.lineTo(x, top + 14);
    ctx.lineTo(x + 8, top + 3);
    ctx.lineTo(x + 20, top + 5);
    ctx.lineTo(mid, top);
    ctx.lineTo(x + PIPE_W - 16, top + 4);
    ctx.lineTo(x + PIPE_W - 5, top + 3);
    ctx.lineTo(x + PIPE_W, top + 14);
    ctx.lineTo(x + PIPE_W + flare, base);
    ctx.fill();
    ctx.fillStyle = '#5c4f41'; // the side away from the light
    ctx.beginPath();
    ctx.moveTo(mid, top);
    ctx.lineTo(x + PIPE_W - 16, top + 4);
    ctx.lineTo(x + PIPE_W - 5, top + 3);
    ctx.lineTo(x + PIPE_W, top + 14);
    ctx.lineTo(x + PIPE_W + flare, base);
    ctx.lineTo(mid + 8, base);
    ctx.lineTo(mid + 14, top + 70);
    ctx.lineTo(mid + 3, top + 40);
    ctx.fill();
    ctx.fillStyle = '#93a86c'; // green returning where the waters have gone
    ctx.beginPath();
    ctx.moveTo(x - 1, top + 18);
    ctx.lineTo(x, top + 12);
    ctx.lineTo(x + 8, top + 2);
    ctx.lineTo(x + 20, top + 4);
    ctx.lineTo(mid, top);
    ctx.lineTo(x + PIPE_W - 16, top + 3);
    ctx.lineTo(x + PIPE_W - 5, top + 2);
    ctx.lineTo(x + PIPE_W, top + 12);
    ctx.lineTo(x + PIPE_W + 1, top + 18);
    ctx.lineTo(x + 50, top + 14);
    ctx.lineTo(x + 40, top + 23);
    ctx.lineTo(x + 28, top + 15);
    ctx.lineTo(x + 14, top + 22);
    ctx.fill();
}

function drawWater() {
    ctx.fillStyle = skyColour('sea');
    ctx.fillRect(0, floorY, viewW + 1, HEIGHT - floorY);
    ctx.fillStyle = 'rgba(190,225,245,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, floorY + 6);
    for (let x = 0; x <= viewW + 10; x += 10) ctx.lineTo(x, floorY + 1 + Math.sin((x + dist) / 16) * 1.5);
    ctx.lineTo(viewW + 10, floorY + 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
        const y = floorY + 16 + (i % 4) * 20;
        const x = viewW + 40 - (i * 149 + dist * (0.6 + (i % 4) * 0.15)) % (viewW + 80);
        ctx.moveTo(x, y);
        ctx.lineTo(x + 28, y);
    }
    ctx.stroke();
}

function drawLeaf(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate(-0.5);
    ctx.strokeStyle = '#5b4a26';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.stroke();
    ctx.fillStyle = '#6f9a2b';
    ctx.strokeStyle = '#f4f8dc';
    ctx.lineWidth = 0.8;
    for (const [lx, ly, a] of [[-3, -4, -0.7], [-1, 4, 0.7], [5, -4, -0.7], [8, 3, 0.5]]) {
        ctx.beginPath();
        ctx.ellipse(lx, ly, 5.2, 2.3, a, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    ctx.restore();
}

function drawBird(y) {
    const hovering = phase === 'ready' || state === 'idle';
    if (hovering) y += Math.sin(clock / 260) * 4;
    ctx.save();
    ctx.translate(BIRD_X, y);
    if (phase === 'crash') ctx.rotate((CRASH_TICKS - phaseTicks) * 0.28);
    else if (!hovering) ctx.rotate(Math.max(-0.4, Math.min(0.9, bird.vy / 13)));

    ctx.strokeStyle = 'rgba(50,62,84,0.55)';
    ctx.lineWidth = 1.2;
    ctx.fillStyle = '#e6ebf2'; // tail
    ctx.beginPath();
    ctx.moveTo(-9, -1);
    ctx.lineTo(-23, -6);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-23, 6);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff'; // body, then head
    ctx.beginPath();
    ctx.ellipse(-1, 2, 14, 9.5, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(10, -6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(10, -6, 7, -2.6, 1.3);
    ctx.stroke();

    ctx.fillStyle = '#e8a15c';
    ctx.beginPath();
    ctx.moveTo(16, -8);
    ctx.lineTo(23, -5);
    ctx.lineTo(16, -3);
    ctx.fill();
    ctx.fillStyle = '#1b2433';
    ctx.beginPath();
    ctx.arc(12, -7.5, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Wing: a quick beat on each flap, a slow one while hovering
    const beat = hovering ? Math.sin(clock / 90) : wingTicks > 0 ? Math.cos(wingTicks * 0.55) : -0.45;
    ctx.fillStyle = '#d5deea';
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.quadraticCurveTo(-4, -16 * beat - 4, -17, -20 * beat);
    ctx.quadraticCurveTo(-13, 3, -4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(50,62,84,0.55)';
    ctx.stroke();

    if (stage >= 9) drawLeaf(26, -3, 0.75); // Genesis 8:11
    ctx.restore();
}

/** One dot for each gate of this flight, along the bottom of the water. */
function drawProgress() {
    const n = STAGES[stage].gates;
    const done = gatesPassed - stageStart(stage);
    for (let i = 0; i < n; i++) {
        ctx.beginPath();
        ctx.arc(viewW / 2 + (i - (n - 1) / 2) * 17, HEIGHT - 14, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = i < done ? '#fde68a' : 'rgba(255,255,255,0.28)';
        ctx.fill();
    }
}

function drawMessages() {
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(15,23,42,0.75)';
    ctx.lineWidth = 5;
    const say = (text, y, size, colour) => {
        ctx.font = `700 ${size}px 'Segoe UI', system-ui, sans-serif`;
        ctx.strokeText(text, viewW / 2, y);
        ctx.fillStyle = colour;
        ctx.fillText(text, viewW / 2, y);
    };
    if (phase === 'ready') {
        say('Flap to fly on', 340, 24, '#ffffff');
    } else if (bannerTicks > 0) {
        ctx.globalAlpha = Math.min(1, bannerTicks / 25);
        say(`Flight ${stage + 1}`, 64, 17, '#fde68a');
        say(STAGES[stage].name, 92, 24, '#ffffff');
        ctx.globalAlpha = 1;
    }
}

// --- Input ---
const FLAP_KEYS = new Set([' ', 'Spacebar', 'ArrowUp', 'w', 'W']);

function handleFlapInput() {
    if (state === 'running') flap();
    else if (state === 'idle') startGame();
    else if ((state === 'over' || state === 'won') && performance.now() - endedAt > RESTART_DELAY_MS) startGame();
    // 'paused' ignores flaps; use P or the Resume button
}

document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'p' || e.key === 'P') {
        if (e.repeat) return;
        if (state === 'running') pauseGame();
        else if (state === 'paused') resumeGame();
        return;
    }
    if (FLAP_KEYS.has(e.key)) {
        e.preventDefault(); // also stops the page scrolling
        if (!e.repeat) handleFlapInput();
    }
});

// pointerdown, not mousedown: on a touch screen mousedown only arrives once the
// finger has lifted, which made every flap late. In flight, a tap anywhere on
// the page counts; the start and end screens listen on the sky itself.
document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button, a, #tc-bar')) return;
    if (state === 'running' || wrapper.contains(e.target)) handleFlapInput();
});

btnStart.addEventListener('click', () => {
    btnStart.blur(); // or the next Space would press it again
    if (state === 'paused') resumeGame();
    else startGame();
});

btnContinue.addEventListener('click', () => {
    btnContinue.blur();
    startGame(reached);
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame();
});
window.addEventListener('resize', () => { lastFitCheck = -Infinity; });

// --- Init ---
updateHud();
offerContinue();
fitBoard();
resetSky();
draw();
requestAnimationFrame(loop);
