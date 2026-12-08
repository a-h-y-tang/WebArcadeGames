// ---------------------------------------------------------------------------
// Run the Race — a 400 metre stadium foot race on an HTML5 canvas.
//
// "Let us run with endurance the race that is set before us." (Hebrews 12:1)
//
// Speed is built by alternating two stride keys; the same key twice in a row
// does nothing. Every metre run above a steady cruise burns strength, and a
// runner who burns it all is spent and can only jog, so the race is won by
// pacing rather than mashing. Six hurdles must be jumped and three water cups
// give strength back.
//
// Written as a single classic (non-module) script so the state and the rules
// are reachable from the Playwright tests as plain globals, mirroring the other
// games in this repo. All motion is expressed per second and advanced through
// `step(dt)`, so a whole race can be simulated deterministically without
// depending on requestAnimationFrame wall-clock timing. Nothing here is random.
// ---------------------------------------------------------------------------

// --- Track ---------------------------------------------------------------
const RACE_LENGTH = 400;          // metres
const CANVAS_W = 720;
const CANVAS_H = 420;
const PX_PER_M = 6;               // a 120 m view of the track
const PLAYER_X = 210;             // the player's fixed screen x

// --- Striding ------------------------------------------------------------
const STRIDE_IMPULSE = 1.8;       // m/s added by one accepted stride
const DRAG = 0.9;                 // per second, on the ground
const AIR_DRAG = 0.15;            // per second, in the air
const MAX_SPEED = 11;             // m/s
const SPENT_MAX_SPEED = 2.5;      // m/s once strength runs out
const OVER_CAP_DECEL = 6;         // m/s^2 pulling an over-cap runner down

// --- Strength ------------------------------------------------------------
const STRENGTH_MAX = 100;
const CRUISE_SPEED = 7;           // m/s: free to hold, costs above, pays below
const DRAIN_K = 1.0;              // drain = DRAIN_K * (speed - cruise)^2
const RECOVER_RATE = 1.8;         // recovery = RATE * (cruise - speed)
const SPENT_RECOVERY = 80;        // strength needed to run freely again

// --- Hurdles and water ---------------------------------------------------
const HURDLE_MARKS = [60, 130, 180, 250, 320, 370];
const CUP_MARKS = [100, 200, 300];
const CUP_STRENGTH = 30;
const JUMP_TIME = 0.55;           // seconds airborne
const JUMP_HEIGHT = 40;           // pixels at the top of the arc
const STUMBLE_TIME = 0.8;         // seconds of no strides and no jumps
const STUMBLE_FACTOR = 0.3;       // speed kept when a hurdle is clipped

// --- Race ----------------------------------------------------------------
const COUNTDOWN = 2.0;            // seconds on the blocks
const RIVAL_ACCEL = 3;            // how fast a rival reaches its target pace
const RIVAL_PLANS = [
    { name: 'Blue', colour: '#4a79ff', vest: '#2f55c9', pace: (d) => (d < 150 ? 10.0 : 6.4) },
    { name: 'Green', colour: '#3fbf6a', vest: '#2a8f4c', pace: () => 8.0 },
    { name: 'Amber', colour: '#ffa63d', vest: '#d97b16', pace: (d) => (d < 280 ? 6.8 : 9.5) },
];
const BEST_KEY = 'runtherace-best';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle';               // idle | countdown | running | paused | over
let dist = 0;                     // metres covered by the player
let speed = 0;                    // m/s
let strength = STRENGTH_MAX;
let spent = false;
let airborne = false;
let airTime = 0;
let stumble = 0;                  // seconds of stumble left
let raceTime = 0;
let countdown = 0;
let lastSide = null;              // the side of the last accepted stride
let strides = 0;
let jumps = 0;
let finishPlace = 0;              // set when the player crosses the line
let best = 0;                     // fastest finishing time, in seconds
let hurdles = [];                 // { mark, passed, hit }
let cups = [];                    // { mark, taken }
let rivals = [];                  // { name, dist, speed, finished, ... }
let legPhase = 0;                 // runner animation
let banner = '';
let bannerTimer = 0;
let inputCount = 0;               // bumped by every keydown, for the tests

// The render loop advances the simulation. The Playwright specs switch this off
// and call step(dt) themselves, so a race runs frame by frame and the same race
// twice over gives the same numbers.
let autoStep = true;

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const elDistance = document.getElementById('distance');
const elSpeed = document.getElementById('speed');
const elStrength = document.getElementById('strength');
const elPlace = document.getElementById('place');
const elTime = document.getElementById('time');
const elBest = document.getElementById('best');

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** The speed the player cannot exceed right now. */
function maxSpeed() {
    return spent ? SPENT_MAX_SPEED : MAX_SPEED;
}

/**
 * One stride, on 'left' or 'right'. Only an alternating stride counts: the
 * same side twice in a row is refused and leaves the rhythm where it was.
 * Returns whether the stride was accepted.
 */
function stride(side) {
    if (state !== 'running' || stumble > 0 || airborne) return false;
    if (side === lastSide) return false;
    lastSide = side;
    strides++;
    speed = Math.min(maxSpeed(), speed + STRIDE_IMPULSE);
    return true;
}

/** Leaves the ground to clear a hurdle. No double jumps. */
function jump() {
    if (state !== 'running' || airborne || stumble > 0) return false;
    airborne = true;
    airTime = 0;
    jumps++;
    return true;
}

/** How high off the ground the runner is, in pixels. */
function jumpHeight() {
    if (!airborne) return 0;
    return Math.sin(Math.PI * Math.min(1, airTime / JUMP_TIME)) * JUMP_HEIGHT;
}

function say(text, seconds = 1.4) {
    banner = text;
    bannerTimer = seconds;
}

/** Clips a hurdle: the runner loses most of the speed and cannot act for a bit. */
function trip() {
    speed *= STUMBLE_FACTOR;
    stumble = STUMBLE_TIME;
    lastSide = null;
    say('Hurdle!');
}

/** Judges every hurdle and cup mark crossed between `from` and `to` metres. */
function checkMarkers(from, to) {
    hurdles.forEach((h) => {
        if (h.passed || h.mark <= from || h.mark > to) return;
        h.passed = true;
        if (!airborne) {
            h.hit = true;
            trip();
        }
    });
    cups.forEach((c) => {
        if (c.taken || c.mark <= from || c.mark > to) return;
        c.taken = true;
        strength = Math.min(STRENGTH_MAX, strength + CUP_STRENGTH);
        say('Water! +' + CUP_STRENGTH);
    });
}

/**
 * Marks every hurdle and cup behind the runner as dealt with, without judging
 * them. Used when the runner is placed on the track directly (by the tests)
 * rather than running there.
 */
function settleMarkers() {
    hurdles.forEach((h) => { if (h.mark <= dist) h.passed = true; });
    cups.forEach((c) => { if (c.mark <= dist) c.taken = true; });
}

function updateStrength(dt) {
    if (speed > CRUISE_SPEED) {
        const over = speed - CRUISE_SPEED;
        strength -= DRAIN_K * over * over * dt;
    } else {
        strength += RECOVER_RATE * (CRUISE_SPEED - speed) * dt;
    }
    strength = Math.max(0, Math.min(STRENGTH_MAX, strength));

    if (!spent && strength <= 0) {
        spent = true;
        say('Spent — ease off!', 2);
    } else if (spent && strength >= SPENT_RECOVERY) {
        spent = false;
        say('Second wind!');
    }
}

function updateRivals(dt) {
    rivals.forEach((r) => {
        if (r.finished) return;
        const target = r.pace(r.dist);
        r.speed += (target - r.speed) * RIVAL_ACCEL * dt;
        r.dist += r.speed * dt;
        r.legPhase += r.speed * dt * 1.2;
        if (r.dist >= RACE_LENGTH) {
            r.dist = RACE_LENGTH;
            r.finished = true;
        }
        // Rivals hop their own hurdles; they are never tripped by them.
        const next = HURDLE_MARKS.find((m) => m > r.dist - 3 && m < r.dist + 2.2);
        r.air = next === undefined ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, (r.dist - (next - 3)) / 5))) * JUMP_HEIGHT * 0.9;
    });
}

/** 1 for the lead, counting every rival in front of the player. */
function place() {
    if (finishPlace) return finishPlace;
    return 1 + rivals.filter((r) => r.dist > dist).length;
}

function ordinal(n) {
    return n + (['th', 'st', 'nd', 'rd'][n % 10] || 'th');
}

function finish() {
    dist = RACE_LENGTH;
    speed = 0;
    state = 'over';
    finishPlace = 1 + rivals.filter((r) => r.dist >= RACE_LENGTH).length;

    const record = !best || raceTime < best;
    if (record) {
        best = raceTime;
        try {
            localStorage.setItem(BEST_KEY, String(best));
        } catch (err) {
            /* a browser with storage switched off still plays */
        }
    }

    const titles = {
        1: 'YOU WON THE RACE',
        2: 'SECOND PLACE',
        3: 'THIRD PLACE',
        4: 'FOURTH PLACE',
    };
    const sub = finishPlace === 1
        ? 'The crown is yours. Press Space to run it again.'
        : 'Pace it better — ease off before the strength is gone. Press Space to run again.';
    showOverlay(
        titles[finishPlace] || 'FINISHED',
        ordinal(finishPlace) + ' of 4 · ' + raceTime.toFixed(2) + 's' + (record ? ' · new best' : ''),
        sub
    );
    updateHud();
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function step(dt) {
    if (dt <= 0) return;

    if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) banner = '';
    }

    if (state === 'countdown') {
        countdown -= dt;
        if (countdown <= 0) {
            countdown = 0;
            state = 'running';
            say('Go!', 1);
        }
        return;
    }

    if (state !== 'running') return;

    raceTime += dt;

    // Airborne and stumbling timers.
    if (airborne) {
        airTime += dt;
        if (airTime >= JUMP_TIME) {
            airborne = false;
            airTime = 0;
        }
    }
    if (stumble > 0) {
        stumble = Math.max(0, stumble - dt);
    }

    // Drag, then the speed cap (a fading runner is pulled down, not snapped).
    speed -= speed * (airborne ? AIR_DRAG : DRAG) * dt;
    const cap = maxSpeed();
    if (speed > cap) speed = Math.max(cap, speed - OVER_CAP_DECEL * dt);
    if (speed < 0) speed = 0;

    // Move, and judge everything crossed on the way.
    const from = dist;
    dist = Math.min(RACE_LENGTH, dist + speed * dt);
    checkMarkers(from, dist);

    legPhase += speed * dt * 1.2;
    updateStrength(dt);
    updateRivals(dt);

    if (dist >= RACE_LENGTH) {
        finish();
        return;
    }

    updateHud();
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------

function startGame() {
    dist = 0;
    speed = 0;
    strength = STRENGTH_MAX;
    spent = false;
    airborne = false;
    airTime = 0;
    stumble = 0;
    raceTime = 0;
    countdown = COUNTDOWN;
    lastSide = null;
    strides = 0;
    jumps = 0;
    finishPlace = 0;
    legPhase = 0;
    hurdles = HURDLE_MARKS.map((mark) => ({ mark, passed: false, hit: false }));
    cups = CUP_MARKS.map((mark) => ({ mark, taken: false }));
    rivals = RIVAL_PLANS.map((plan, i) => ({
        name: plan.name,
        colour: plan.colour,
        vest: plan.vest,
        pace: plan.pace,
        lane: i + 1,
        dist: 0,
        speed: 0,
        finished: false,
        legPhase: i * 0.7,
        air: 0,
    }));
    state = 'countdown';
    say('On your marks…', COUNTDOWN);
    hideOverlay();
    updateHud();
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('PAUSED', '', 'Press P or Space to run on');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

// ---------------------------------------------------------------------------
// HUD and overlay
// ---------------------------------------------------------------------------

function updateHud() {
    elDistance.textContent = String(Math.floor(dist));
    elSpeed.textContent = speed.toFixed(1);
    elStrength.textContent = String(Math.floor(strength));
    elPlace.textContent = ordinal(place());
    elTime.textContent = raceTime.toFixed(2);
    elBest.textContent = best ? best.toFixed(2) : '—';
}

function showOverlay(title, score, sub) {
    overlayTitle.textContent = title;
    overlayScore.textContent = score;
    overlaySub.textContent = sub;
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const LANE_Y = [350, 300, 258, 222];   // player is lane 0, nearest the camera
const LANE_SCALE = [1, 0.86, 0.76, 0.68];
const HORIZON = 150;

function camX() {
    return dist * PX_PER_M - PLAYER_X;
}

/** Screen x of a point `metres` down the track. */
function screenX(metres) {
    return metres * PX_PER_M - camX();
}

function drawSky() {
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, '#5aa6e8');
    sky.addColorStop(1, '#cfe7fb');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, HORIZON);
}

function drawCrowd() {
    // Tiered stand, scrolling slowly for depth.
    ctx.fillStyle = '#2f3d4f';
    ctx.fillRect(0, 60, CANVAS_W, HORIZON - 60);

    const off = (camX() * 0.25) % 16;
    for (let row = 0; row < 5; row++) {
        const y = 66 + row * 16;
        ctx.fillStyle = row % 2 ? '#39495d' : '#334356';
        ctx.fillRect(0, y, CANVAS_W, 14);
        for (let x = -off; x < CANVAS_W + 16; x += 16) {
            const i = Math.floor((x + off + camX() * 0.25) / 16) + row * 7;
            const shirts = ['#d9d2c4', '#c98a6b', '#8fa9c9', '#cfae63', '#a9c08f', '#b98fa9'];
            ctx.fillStyle = shirts[Math.abs(i) % shirts.length];
            ctx.beginPath();
            ctx.arc(x + 8, y + 8, 4.2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Stand roof and rail.
    ctx.fillStyle = '#1f2a37';
    ctx.fillRect(0, 54, CANVAS_W, 8);
    ctx.fillStyle = '#7e8ca0';
    ctx.fillRect(0, HORIZON - 6, CANVAS_W, 6);
}

function drawTrack() {
    // Infield grass behind the lanes.
    ctx.fillStyle = '#3f7a35';
    ctx.fillRect(0, HORIZON, CANVAS_W, LANE_Y[3] - 22 - HORIZON);

    // Lanes, far to near, so the near ones overlap the far ones.
    for (let lane = 3; lane >= 0; lane--) {
        const y = LANE_Y[lane];
        const h = 34 * LANE_SCALE[lane];
        const grd = ctx.createLinearGradient(0, y - h, 0, y + h * 0.4);
        grd.addColorStop(0, lane % 2 ? '#b8542f' : '#c05c33');
        grd.addColorStop(1, lane % 2 ? '#d46c40' : '#dc7445');
        ctx.fillStyle = grd;
        ctx.fillRect(0, y - h, CANVAS_W, h + h * 0.4);

        // Solid line along the back of each lane.
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fillRect(0, y - h, CANVAS_W, 1.5);

        // Lane line, dashed every 10 m so the speed reads on screen.
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        const step10 = 10 * PX_PER_M;
        const start = Math.floor(camX() / step10) * step10;
        for (let m = start; m < camX() + CANVAS_W + step10; m += step10) {
            const x = m - camX();
            ctx.fillRect(x, y + h * 0.4 - 2, step10 * 0.5, 2);
        }
    }

    // Apron in front of the near lane, so the track reads as the near edge.
    const apronY = LANE_Y[0] + 34 * 0.4;
    ctx.fillStyle = '#f2f6ef';
    ctx.fillRect(0, apronY, CANVAS_W, 3);
    const apron = ctx.createLinearGradient(0, apronY, 0, CANVAS_H);
    apron.addColorStop(0, '#2f5a26');
    apron.addColorStop(1, '#1d3a18');
    ctx.fillStyle = apron;
    ctx.fillRect(0, apronY + 3, CANVAS_W, CANVAS_H - apronY - 3);

    // Distance posts every 50 m, in the player's lane.
    ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let m = 0; m <= RACE_LENGTH; m += 50) {
        const x = screenX(m);
        if (x < -40 || x > CANVAS_W + 40) continue;
        ctx.fillStyle = '#f2f6ef';
        ctx.fillRect(x - 1, LANE_Y[0] + 14, 2, 14);
        ctx.fillStyle = 'rgba(236, 246, 230, 0.95)';
        ctx.fillText(m + ' m', x, LANE_Y[0] + 42);
    }
    ctx.textAlign = 'left';

    drawFinish();
}

function drawFinish() {
    const x = screenX(RACE_LENGTH);
    if (x < -60 || x > CANVAS_W + 120) return;

    // Chequered line across every lane.
    for (let lane = 3; lane >= 0; lane--) {
        const y = LANE_Y[lane];
        const h = 34 * LANE_SCALE[lane];
        for (let i = 0; i < 6; i++) {
            ctx.fillStyle = i % 2 ? '#1d2630' : '#f4f7f1';
            ctx.fillRect(x - 5, y - h + (i * (h * 1.4)) / 6, 10, (h * 1.4) / 6);
        }
    }

    // Banner over the line.
    ctx.fillStyle = '#7b5a2a';
    ctx.fillRect(x - 3, HORIZON - 4, 6, LANE_Y[3] - HORIZON);
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(x - 54, HORIZON - 30, 108, 24);
    ctx.fillStyle = '#2a3a18';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', x, HORIZON - 12);
    ctx.textAlign = 'left';
}

function drawHurdles() {
    hurdles.forEach((h) => {
        const x = screenX(h.mark);
        if (x < -30 || x > CANVAS_W + 30) return;
        const y = LANE_Y[0];
        const top = y - 26;
        ctx.strokeStyle = h.hit ? '#9a4b3f' : '#e8ecE4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 11, y + 8);
        ctx.lineTo(x - 7, top);
        ctx.moveTo(x + 11, y + 8);
        ctx.lineTo(x + 7, top);
        ctx.stroke();
        ctx.fillStyle = h.hit ? '#9a4b3f' : '#f4f7f1';
        ctx.fillRect(x - 13, top, 26, 7);
        ctx.fillStyle = h.hit ? '#7d3a30' : '#d8dfd2';
        ctx.fillRect(x - 13, top + 7, 26, 3);
    });
}

function drawCups() {
    cups.forEach((c) => {
        const x = screenX(c.mark);
        if (x < -30 || x > CANVAS_W + 30) return;
        const y = LANE_Y[0] - 34;

        // Trestle table beside the lane.
        ctx.fillStyle = '#8c6b3f';
        ctx.fillRect(x - 18, y, 36, 5);
        ctx.fillRect(x - 15, y + 5, 3, 12);
        ctx.fillRect(x + 12, y + 5, 3, 12);

        if (c.taken) return;
        for (let i = 0; i < 3; i++) {
            const cx = x - 11 + i * 11;
            ctx.fillStyle = '#f6f8f4';
            ctx.beginPath();
            ctx.moveTo(cx - 4, y - 10);
            ctx.lineTo(cx + 4, y - 10);
            ctx.lineTo(cx + 3, y);
            ctx.lineTo(cx - 3, y);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#6fb6e8';
            ctx.fillRect(cx - 3.4, y - 9, 6.8, 2.4);
        }
    });
}

/**
 * One runner, seen from the side. `x`/`y` is the point on the track under the
 * runner's feet, `lift` raises them for a jump, and `phase` drives the running
 * cycle: hip and knee angles for the legs, the opposite swing for the arms.
 */
function drawRunner(x, y, scale, skin, vest, phase, lift, leaning) {
    const s = scale;
    const flying = lift > 0.5;
    const hipY = y - 42 * s - lift;
    const lean = leaning * 8 * s;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // --- Legs: thigh from the hip, shin from the knee ---------------------
    const legPairs = flying ? [[0.95, 0.35], [-0.75, 1.5]] : null;
    for (let i = 0; i < 2; i++) {
        const t = phase + i * Math.PI;
        const thigh = legPairs ? legPairs[i][0] : Math.sin(t) * 0.85;
        const bend = legPairs ? legPairs[i][1] : 0.35 + 0.85 * Math.max(0, -Math.cos(t));
        const kx = x + Math.sin(thigh) * 17 * s + lean * 0.25;
        const ky = hipY + Math.cos(thigh) * 17 * s;
        const shin = thigh - bend;
        let fx = kx + Math.sin(shin) * 17 * s;
        let fy = ky + Math.cos(shin) * 17 * s;
        if (!flying && fy > y) fy = y;              // the foot cannot sink in
        ctx.strokeStyle = i ? '#b8835e' : skin;     // the far leg is shaded
        ctx.lineWidth = 5 * s;
        ctx.beginPath();
        ctx.moveTo(x, hipY);
        ctx.lineTo(kx, ky);
        ctx.lineTo(fx, fy);
        ctx.stroke();
        // Shoe
        ctx.strokeStyle = i ? '#cfd6c8' : '#f4f7f1';
        ctx.lineWidth = 4 * s;
        ctx.beginPath();
        ctx.moveTo(fx - 1 * s, fy);
        ctx.lineTo(fx + 6 * s, fy);
        ctx.stroke();
    }

    // --- Torso ------------------------------------------------------------
    const shX = x + lean;
    const shY = hipY - 22 * s;
    ctx.strokeStyle = vest;
    ctx.lineWidth = 12 * s;
    ctx.beginPath();
    ctx.moveTo(x, hipY);
    ctx.lineTo(shX, shY);
    ctx.stroke();

    // --- Arms: elbow bent, swinging against the legs ----------------------
    for (let i = 0; i < 2; i++) {
        const t = phase + i * Math.PI;
        const upper = flying ? (i ? -0.5 : 0.9) : -Math.sin(t) * 0.9;
        const ex = shX + Math.sin(upper) * 12 * s;
        const ey = shY + Math.cos(upper) * 12 * s;
        const fore = upper + 1.5;
        ctx.strokeStyle = i ? '#b8835e' : skin;
        ctx.lineWidth = 4.2 * s;
        ctx.beginPath();
        ctx.moveTo(shX, shY);
        ctx.lineTo(ex, ey);
        ctx.lineTo(ex + Math.sin(fore) * 11 * s, ey + Math.cos(fore) * 11 * s);
        ctx.stroke();
    }

    // --- Head -------------------------------------------------------------
    const hx = shX + lean * 0.4 + 1.5 * s;
    const hy = shY - 8 * s;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(hx, hy, 7 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath();
    ctx.arc(hx - 1 * s, hy - 1.5 * s, 7 * s, Math.PI * 1.05, Math.PI * 2.1);
    ctx.fill();
}

function drawRivals() {
    rivals.forEach((r) => {
        const x = PLAYER_X + (r.dist - dist) * PX_PER_M;
        if (x < -22 || x > CANVAS_W + 22) {
            // Out of view: a chevron at the edge of their lane says which way
            // they are and how far, so the race can still be felt.
            const ahead = x > 0;
            const ex = ahead ? CANVAS_W - 16 : 16;
            const y = LANE_Y[r.lane] - 18;
            ctx.fillStyle = r.colour;
            ctx.beginPath();
            ctx.moveTo(ex + (ahead ? 9 : -9), y);
            ctx.lineTo(ex - (ahead ? 7 : -7), y - 8);
            ctx.lineTo(ex - (ahead ? 7 : -7), y + 8);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.font = '10px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(Math.round(Math.abs(r.dist - dist)) + ' m', ex, y + 22);
            ctx.textAlign = 'left';
            return;
        }
        ctx.fillStyle = 'rgba(60, 20, 10, 0.22)';
        ctx.beginPath();
        ctx.ellipse(x, LANE_Y[r.lane] + 1, 13 * LANE_SCALE[r.lane], 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        drawRunner(x, LANE_Y[r.lane], LANE_SCALE[r.lane], '#c99a72', r.vest, r.legPhase * 2, r.air, 0.6);
    });
}

function drawPlayer() {
    const leaning = stumble > 0 ? -0.9 : Math.min(1, speed / MAX_SPEED);
    const lift = jumpHeight();

    // A shadow on the track, so a jump reads as height.
    ctx.fillStyle = 'rgba(60, 20, 10, ' + (lift ? 0.18 : 0.28) + ')';
    ctx.beginPath();
    ctx.ellipse(PLAYER_X, LANE_Y[0] + 2, 15 - lift * 0.08, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    drawRunner(PLAYER_X, LANE_Y[0], 1, '#e3b58c', '#ffd24a', legPhase * 2, lift, leaning);
}

function drawStrengthBar() {
    const w = 190;
    const h = 14;
    const x = 16;
    const y = 16;
    ctx.fillStyle = 'rgba(10, 20, 8, 0.55)';
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);

    const frac = strength / STRENGTH_MAX;
    ctx.fillStyle = spent ? '#ff6b5e' : frac > 0.5 ? '#6fd06a' : frac > 0.22 ? '#ffd24a' : '#ff9a4a';
    ctx.fillRect(x, y, w * frac, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);

    // The cruise mark: hold the pace here and strength holds too.
    ctx.fillStyle = '#eef7e6';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(spent ? 'SPENT — EASE OFF' : 'STRENGTH', x, y + h + 13);

    // Speed read-out with the cruise speed marked.
    const sx = x + w + 24;
    ctx.fillStyle = 'rgba(10, 20, 8, 0.55)';
    ctx.fillRect(sx - 4, y - 4, 120 + 8, h + 8);
    ctx.fillStyle = speed > CRUISE_SPEED ? '#ffd24a' : '#9fd6f0';
    ctx.fillRect(sx, y, Math.min(120, (speed / MAX_SPEED) * 120), h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.strokeRect(sx, y, 120, h);
    ctx.fillStyle = '#eef7e6';
    ctx.fillRect(sx + (CRUISE_SPEED / MAX_SPEED) * 120, y - 3, 2, h + 6);
    ctx.fillText(speed.toFixed(1) + ' m/s', sx, y + h + 13);
}

function drawProgress() {
    const w = 260;
    const x = CANVAS_W - w - 16;
    const y = 22;
    ctx.fillStyle = 'rgba(10, 20, 8, 0.55)';
    ctx.fillRect(x - 4, y - 6, w + 8, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(x, y + 3, w, 2);
    rivals.forEach((r) => {
        ctx.fillStyle = r.colour;
        ctx.fillRect(x + (r.dist / RACE_LENGTH) * w - 2, y - 2, 4, 8);
    });
    ctx.fillStyle = '#f4f7f1';
    ctx.fillRect(x + (dist / RACE_LENGTH) * w - 2, y - 5, 4, 14);
    ctx.fillStyle = '#eef7e6';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(Math.floor(dist) + ' / ' + RACE_LENGTH + ' m', x, y + 22);
}

function drawBanner() {
    if (state === 'countdown') {
        const n = Math.ceil(countdown);
        ctx.fillStyle = '#ffd24a';
        ctx.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(n), CANVAS_W / 2, 120);
        ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(n > 1 ? 'On your marks…' : 'Set…', CANVAS_W / 2, 150);
        ctx.textAlign = 'left';
        return;
    }
    if (!banner) return;
    ctx.globalAlpha = Math.min(1, bannerTimer);
    ctx.fillStyle = banner.startsWith('Hurdle') || banner.startsWith('Spent') ? '#ff8f7e' : '#ffd24a';
    ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(banner, CANVAS_W / 2, 120);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
}

function draw() {
    drawSky();
    drawCrowd();
    drawTrack();
    drawCups();
    drawRivals();
    drawHurdles();
    drawPlayer();
    drawStrengthBar();
    drawProgress();
    drawBanner();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const STRIDE_KEYS = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    a: 'left',
    d: 'right',
};

window.addEventListener('keydown', (e) => {
    inputCount++;

    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (key === 'p') {
        togglePause();
        e.preventDefault();
        return;
    }

    if (key === ' ' || e.code === 'Space' || key === 'Enter' || key === 'ArrowUp' || key === 'w') {
        if (state === 'idle' || state === 'over') startGame();
        else if (state === 'paused') togglePause();
        else jump();
        e.preventDefault();
        return;
    }

    const side = STRIDE_KEYS[key];
    if (side) {
        stride(side);
        e.preventDefault();
    }
});

btnStart.addEventListener('click', () => {
    if (state === 'paused') togglePause();
    else if (state === 'idle' || state === 'over') startGame();
});

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (autoStep) step(dt);
    draw();
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

try {
    best = parseFloat(localStorage.getItem(BEST_KEY) || '0') || 0;
} catch (err) {
    best = 0;
}

hurdles = HURDLE_MARKS.map((mark) => ({ mark, passed: false, hit: false }));
cups = CUP_MARKS.map((mark) => ({ mark, taken: false }));
rivals = RIVAL_PLANS.map((plan, i) => ({
    name: plan.name,
    colour: plan.colour,
    vest: plan.vest,
    pace: plan.pace,
    lane: i + 1,
    dist: 0,
    speed: 0,
    finished: false,
    legPhase: i * 0.7,
    air: 0,
}));
updateHud();
showOverlay('RUN THE RACE', '', 'Press Space or click Start to race');
requestAnimationFrame(frame);
