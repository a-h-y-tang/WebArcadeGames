// Uzziah's Engines: the rules. step(ms) moves everything; the page around the
// board belongs to ui.js.

const GRAVITY = 0.0009;       // units per ms per ms
const SPEED = 0.01;           // units per ms for each point of power
const WIND_PUSH = 0.0003 / 9; // units per ms per ms for each point of wind
const SUB_STEP = 4;           // ms; stones always move by this much at a time
const SLING_H = 26;           // how high above its floor an engine lets go

const ANGLE_MIN = 15;
const ANGLE_MAX = 80;
const POWER_MIN = 20;
const POWER_MAX = 100;

const THINK_MS = 900;         // the rival takes aim
const REST_MS = 600;          // time to see where a stone came down

const MARK_POINTS = 50;       // each of these is multiplied by the trial's number
const TRIAL_POINTS = 100;
const STANDING_POINTS = 50;
const STONE_POINTS = 10;      // for each stone fewer than PAR_STONES
const PAR_STONES = 10;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let state = 'idle';           // 'idle' | 'running' | 'paused' | 'cleared' | 'over'
let won = false;
let reached = loadReached();
let best = loadBest();
let score = 0;
let level = 1;
let trial = TRIALS[0];
let marks = { you: [], rival: [] }; // each { x, h, standing }
let turn = 'you';             // 'you' | 'rival'
let angle = 45;               // your aim: degrees up from level
let power = 45;
let rivalAngle = 45;          // the aim of the rival's last shot, for the picture
let wind = 0;                 // whole number, positive to the right
let stones = 0;               // how many you have shot in this trial
let stone = null;             // in the air: { x, h, vx, vh, owner, spare }
let trail = [];               // your last stone's path
let lastHit = false;          // did the last stone to come down hit?
let rest = 0;                 // ms left before the turn passes
let think = 0;                // ms left before the rival shoots

const other = (side) => (side === 'you' ? 'rival' : 'you');
const standing = (side) => marks[side].filter((m) => m.standing).length;

// ---------------------------------------------------------------------------
// Ground and flight
// ---------------------------------------------------------------------------

/** The height of the ground at x. Past the ends it goes on level. */
function groundAt(x) {
    const g = trial.ground;
    if (x <= g[0][0]) return g[0][1];
    for (let i = 1; i < g.length; i++) {
        const [x1, h1] = g[i];
        if (x > x1) continue;
        const [x0, h0] = g[i - 1];
        return h0 + (h1 - h0) * ((x - x0) / (x1 - x0));
    }
    return g[g.length - 1][1];
}

function launch(owner, degrees, strength) {
    const x = owner === 'you' ? YOU_X : RIVAL_X;
    const rad = degrees * Math.PI / 180;
    const v = strength * SPEED;
    return {
        x,
        h: groundAt(x) + SLING_H,
        vx: v * Math.cos(rad) * (owner === 'you' ? 1 : -1),
        vh: v * Math.sin(rad),
        owner,
        spare: 0, // ms not yet used up by a whole sub-step
    };
}

function advance(s) {
    s.vx += wind * WIND_PUSH * SUB_STEP;
    s.vh -= GRAVITY * SUB_STEP;
    s.x += s.vx * SUB_STEP;
    s.h += s.vh * SUB_STEP;
}

/** The standing mark a stone is touching. It passes its own side's marks by. */
const struck = (s) => marks[other(s.owner)].find((m) => m.standing && Math.hypot(s.x - m.x, s.h - m.h) < trial.size);
const landed = (s) => s.h <= groundAt(s.x);

/** Works out a shot without taking it: the mark it would hit, if any. */
function fly(owner, degrees, strength) {
    const s = launch(owner, degrees, strength);
    for (;;) {
        advance(s);
        const hit = struck(s);
        if (hit || landed(s)) return { hit, x: s.x };
    }
}

/** How near a shot comes to the middle of a mark before something else stops it. */
function nearest(owner, degrees, strength, mark) {
    const s = launch(owner, degrees, strength);
    let near = Infinity;
    for (;;) {
        advance(s);
        near = Math.min(near, Math.hypot(s.x - mark.x, s.h - mark.h));
        const hit = struck(s);
        if ((hit && hit !== mark) || landed(s)) return near;
    }
}

const TRUE_ENOUGH = 4; // units from the middle of a mark

/** An aim that hits a mark in the wind there is now, over whatever stands between. */
function solve(owner, mark) {
    let found = { angle: ANGLE_MIN, power: POWER_MIN, near: Infinity };
    for (const degrees of [45, 55, 65, 72, 78, 38, 30]) {
        for (let strength = POWER_MIN; strength <= POWER_MAX; strength++) {
            const near = nearest(owner, degrees, strength, mark);
            if (near < found.near) found = { angle: degrees, power: strength, near };
        }
        if (found.near < TRUE_ENOUGH) break;
    }
    return found;
}

/** The rival picks one of your marks, aims true, and its hand strays. */
function rivalAim() {
    const targets = marks.you.filter((m) => m.standing);
    const target = targets[Math.min(targets.length - 1, Math.floor(Math.random() * targets.length))];
    const { angle: a, power: p } = solve('rival', target);
    return {
        angle: clamp(a + (Math.random() - 0.5) * trial.err, ANGLE_MIN, ANGLE_MAX),
        power: clamp(p + (Math.random() - 0.5) * 2 * trial.err, POWER_MIN, POWER_MAX),
    };
}

// ---------------------------------------------------------------------------
// Aiming and shooting
// ---------------------------------------------------------------------------

const yourShot = () => state === 'running' && turn === 'you' && !stone && rest <= 0;

function setAim(degrees, strength) {
    if (!yourShot()) return;
    angle = clamp(Math.round(degrees), ANGLE_MIN, ANGLE_MAX);
    power = clamp(Math.round(strength), POWER_MIN, POWER_MAX);
    updateHud();
}

const aim = (byAngle, byPower) => setAim(angle + byAngle, power + byPower);

function shoot() {
    if (!yourShot()) return;
    stones++;
    stone = launch('you', angle, power);
    trail = [{ x: stone.x, h: stone.h }];
}

function rivalShoot() {
    const a = rivalAim();
    rivalAngle = a.angle;
    stone = launch('rival', a.angle, a.power);
}

function comeDown(hit) {
    const { owner } = stone;
    stone = null;
    rest = REST_MS;
    lastHit = Boolean(hit);
    if (hit) {
        hit.standing = false;
        if (owner === 'you') score += MARK_POINTS * level;
    }
    updateHud();
    tellShot(owner, lastHit);
}

function passTurn() {
    if (!standing('rival')) { endTrial(); return; }
    if (!standing('you')) { endGame(); return; }
    turn = other(turn);
    if (turn === 'rival') think = THINK_MS;
    else if (trial.gusts) blow();
    updateHud();
}

/** A new wind. From the third trial there is always some. */
function blow() {
    const least = Math.floor(trial.wind / 3);
    const strength = least + Math.floor(Math.random() * (trial.wind - least + 1));
    wind = strength && Math.random() < 0.5 ? -strength : strength;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

function step(ms) {
    if (state !== 'running') return;
    if (stone) {
        moveStone(ms);
    } else if (rest > 0) {
        rest -= ms;
        if (rest <= 0) passTurn();
    } else if (turn === 'rival') {
        think -= ms;
        if (think <= 0) rivalShoot();
    }
}

function moveStone(ms) {
    stone.spare += ms;
    while (stone.spare >= SUB_STEP) {
        stone.spare -= SUB_STEP;
        advance(stone);
        const hit = struck(stone);
        const down = hit || landed(stone);
        if (stone.owner === 'you') trail.push({ x: stone.x, h: stone.h });
        if (down) { comeDown(hit); return; }
    }
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function loadTrial(n) {
    level = n;
    trial = TRIALS[n - 1];
    const place = (x, up) => ({ x, h: groundAt(x) + up, standing: true });
    marks = {
        rival: trial.marks.map(([x, up]) => place(x, up)),
        you: trial.marks.map(([x, up]) => place(W - x, up)),
    };
    turn = 'you';
    angle = 45;
    power = 45;
    rivalAngle = 45;
    stones = 0;
    stone = null;
    trail = [];
    rest = 0;
    think = 0;
    blow();
}

function play(n) {
    loadTrial(n);
    state = 'running';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    won = false;
    play(n);
}

const nextTrial = () => play(level + 1);

const standingPoints = () => STANDING_POINTS * level * standing('you');
const stonePoints = () => STONE_POINTS * level * Math.max(0, PAR_STONES - stones);

function endTrial() {
    score += TRIAL_POINTS * level + standingPoints() + stonePoints();
    if (level === TRIALS.length) {
        won = true;
        endGame();
        return;
    }
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function endGame() {
    state = 'over';
    best = Math.max(best, score);
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}
