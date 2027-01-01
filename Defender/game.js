// Bringing in the Sheaves: the rules. step(dt) moves everything on; nothing here draws.

const WORLD_W = 3200;        // the land goes round and joins up at this width
const VIEW_H = 400;
const MAP_H = 60;            // the map, above the view
const GROUND_Y = 360;
const SKY_Y = 20;            // the crane flies no higher
const LOST_Y = 12;           // where a whirlwind gets away with its sheaf

const PUSH = 700;
const TOP_SPEED = 420;
const GLIDE = 1.6;           // how quickly the speed fades once a key is let go
const CLIMB = 260;
const CRANE_R = 12;
const SAFE_TIME = 2;
const LEAD = 0.2;            // how far ahead of the crane the view looks, of its width
const VIEW_EASE = 3;

const GUST_SPEED = 900;
const GUST_LIFE = 0.65;
const GUST_REST = 0.14;
const HAIL_SPEED = 260;
const HAIL_LIFE = 2.5;
const VIEW_EDGE = 40;        // this far outside the view still counts as in it

const WIND_R = 14;
const WIND_SPEED = 60;
const WIND_DROP = 70;
const WIND_LIFT = 60;
const LIFT_X = 16;           // how near a sheaf a whirlwind must be to lift it
const LIFT_Y = 26;
const DRIFT_Y = 140;         // where they drift when there is nothing to lift
const LOAD_Y = 22;           // a sheaf hangs this far below its whirlwind
const STORM_PUSH = 340;
const STORM_MAX = 230;
const WIND_REST = [1.8, 3.6]; // least and most seconds between two throws of hail
const STORM_REST = [1.1, 2.2];
const CLEAR_START = 240;     // no whirlwind starts nearer the crane than this,
const CLEAR_LATER = 620;     // and those that come later start out of sight

const SHEAF_COUNT = 10;
const FALL_SPEED = 120;
const SAFE_FALL = 120;
const CATCH_R = 22;
const HELD_Y = 24;           // a sheaf hangs this far below the crane

const WIND_POINTS = 150;
const SHEAF_POINTS = 500;
const FIELD_POINTS = 100;    // for each sheaf left, times the number of the field

const START_LIVES = 3;
const EXTRA_LIFE_EVERY = 4;
const START_CALMS = 3;
const MAX_CALMS = 6;
const CLEAR_DELAY = 2;
const MAX_FRAME = 0.05;
const MAX_STEP = 1 / 60;     // small enough that nothing can pass through anything

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

let state = 'idle';          // idle, playing, paused, cleared, over
let won = false;
let level = 1;               // the field, from 1
let lives = START_LIVES;
let calms = START_CALMS;
let score = 0;
let best = loadBest();
let reached = loadReached();
let stripped = false;        // every sheaf is lost
let toCome = 0;              // whirlwinds still to blow in
let nextIn = 0;              // seconds to the next of them
let clearIn = CLEAR_DELAY;
let fieldBonus = 0;          // what the last field paid for its sheaves
let camX = 0;                // the left edge of the view
let viewW = 800;             // how much of the land is in view; set by fitBoard() in ui.js
let clock = 0;               // for the picture
let calmAt = -1;             // when the last calm came, for the picture

const keys = { up: false, down: false, left: false, right: false, gust: false };
const crane = { x: 0, y: 0, vx: 0, dir: 1, rest: 0, safe: 0 };
const sheaves = [];          // { x, y, state, fellFrom }: standing, lifted, falling, held, lost
const winds = [];            // { x, y, vx, vy, storm, load, rest, turn, still }
const gusts = [];
const hail = [];
const leaving = [];          // for the picture only: winds dying down
const motes = [];            // straw, feathers and dust
const notes = [];            // points, where they were won

const field = () => FIELDS[level - 1];
const sheavesLeft = () => sheaves.filter((s) => s.state !== 'lost').length;

// ---------------------------------------------------------------------------
// Chance, and a land that goes round
// ---------------------------------------------------------------------------

/** Numbers from 0 to 1 that are the same every time for the same seed. */
function makeRandom(seed) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

let random = Math.random;    // the tests put a seeded one here
const between = (lo, hi) => lo + random() * (hi - lo);

function wrapX(x) {
    const m = x % WORLD_W;
    return m < 0 ? m + WORLD_W : m;
}

/** From one x to another by the short way round: below zero is to the left. */
function worldDx(from, to) {
    const d = wrapX(to - from);
    return d > WORLD_W / 2 ? d - WORLD_W : d;
}

/** Where an x is in the view. Things just off its left edge are below zero. */
const screenX = (x) => worldDx(camX + viewW / 2, x) + viewW / 2;

function inView(x) {
    const sx = screenX(x);
    return sx >= -VIEW_EDGE && sx <= viewW + VIEW_EDGE;
}

const near = (a, b, r) => Math.abs(worldDx(a.x, b.x)) < r && Math.abs(a.y - b.y) < r;

// ---------------------------------------------------------------------------
// For the picture
// ---------------------------------------------------------------------------

function scatter(x, y, kind, count) {
    for (let i = 0; i < count; i++) {
        // Math.random, so that the picture never changes what happens in the game.
        const turn = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 130;
        motes.push({ x, y, vx: Math.cos(turn) * speed, vy: Math.sin(turn) * speed, kind, life: 0.4 + Math.random() * 0.6 });
    }
}

const note = (x, y, text) => notes.push({ x, y, text, life: 1.1 });

// ---------------------------------------------------------------------------
// Sheaves
// ---------------------------------------------------------------------------

function standSheaves() {
    sheaves.length = 0;
    const gap = WORLD_W / SHEAF_COUNT;
    for (let i = 0; i < SHEAF_COUNT; i++) {
        sheaves.push({ x: i * gap + between(20, gap - 20), y: GROUND_Y, state: 'standing', fellFrom: GROUND_Y });
    }
}

function dropSheaf(s, y) {
    s.state = 'falling';
    s.y = y;
    s.fellFrom = y;
}

function standSheaf(s) {
    s.state = 'standing';
    s.y = GROUND_Y;
}

function loseSheaf(s) {
    s.state = 'lost';
    scatter(s.x, s.y, 'straw', 16);
    if (sheavesLeft() > 0) return;
    stripped = true;
    for (const w of winds) becomeStorm(w);
}

/** Sets down a sheaf the crane has caught. */
function bringIn(s) {
    standSheaf(s);
    score += SHEAF_POINTS;
    note(s.x, GROUND_Y - 30, `+${SHEAF_POINTS}`);
    scatter(s.x, GROUND_Y - 10, 'straw', 10);
}

function moveSheaves(dt) {
    for (const s of sheaves) {
        if (s.state === 'falling') {
            s.y += FALL_SPEED * dt;
            if (near(crane, s, CATCH_R)) {
                s.state = 'held';
            } else if (s.y >= GROUND_Y) {
                s.y = GROUND_Y;
                if (GROUND_Y - s.fellFrom > SAFE_FALL) loseSheaf(s);
                else standSheaf(s);
            }
        }
        if (s.state === 'held') {
            s.x = crane.x;
            s.y = Math.min(crane.y + HELD_Y, GROUND_Y);
            if (crane.y >= GROUND_Y - 6) bringIn(s);
        }
    }
}

// ---------------------------------------------------------------------------
// Whirlwinds and storms
// ---------------------------------------------------------------------------

const hailRest = (w) => between(...(w.storm ? STORM_REST : WIND_REST)) / field().pace;

/** `still` is for the tests: it stays where it is. */
function addWind({ x, y, storm = false, load = null, still = false }) {
    const w = { x: wrapX(x), y, vx: 0, vy: 0, storm, load, rest: 0, turn: between(0, Math.PI * 2), still };
    w.rest = hailRest(w);
    if (load) Object.assign(load, { state: 'lifted', x: w.x, y: w.y + LOAD_Y });
    winds.push(w);
    return w;
}

/** A new whirlwind, high up and not too near the crane. */
function blowIn(clear, y) {
    let x = between(0, WORLD_W);
    if (Math.abs(worldDx(crane.x, x)) < clear) x += WORLD_W / 2;
    addWind({ x, y, storm: stripped });
}

function firstWinds() {
    const { first, winds: all, every } = field();
    for (let i = 0; i < first; i++) blowIn(CLEAR_START, between(30, 140));
    toCome = all - first;
    nextIn = every;
}

function laterWinds(dt) {
    if (!toCome) return;
    nextIn -= dt;
    if (nextIn > 0 && winds.length) return; // with the sky clear there is no wait
    blowIn(CLEAR_LATER, between(SKY_Y, 60));
    toCome -= 1;
    nextIn = field().every;
}

function becomeStorm(w) {
    if (w.storm) return;
    w.storm = true;
    w.rest = hailRest(w);
    const { load } = w;
    w.load = null;
    if (load) loseSheaf(load);
}

function stillWind(w) {
    winds.splice(winds.indexOf(w), 1);
    score += WIND_POINTS;
    note(w.x, w.y - 24, `+${WIND_POINTS}`);
    leaving.push({ x: w.x, y: w.y, storm: w.storm, turn: w.turn, life: 0.6 });
    scatter(w.x, w.y, 'dust', 10);
    if (w.load) dropSheaf(w.load, w.load.y);
}

function nearestSheaf(x) {
    let found = null;
    let least = Infinity;
    for (const s of sheaves) {
        const far = Math.abs(worldDx(x, s.x));
        if (s.state === 'standing' && far < least) { least = far; found = s; }
    }
    return found;
}

function moveWhirlwind(w, dt) {
    const { pace } = field();
    if (w.load) {
        w.y = Math.max(LOST_Y, w.y - WIND_LIFT * pace * dt);
        w.load.x = w.x;
        w.load.y = w.y + LOAD_Y;
        if (w.y === LOST_Y) becomeStorm(w);
        return;
    }
    const sheaf = nearestSheaf(w.x);
    if (!sheaf) {
        w.x = wrapX(w.x + Math.cos(clock + w.turn) * WIND_SPEED * dt);
        w.y += clamp(DRIFT_Y - w.y, -1, 1) * WIND_DROP * 0.4 * dt;
        return;
    }
    const dx = worldDx(w.x, sheaf.x);
    const reach = WIND_SPEED * pace * dt;
    w.x = wrapX(w.x + clamp(dx, -reach, reach));
    w.y = Math.min(GROUND_Y - LIFT_Y, w.y + WIND_DROP * pace * dt);
    if (w.y === GROUND_Y - LIFT_Y && Math.abs(dx) < LIFT_X) {
        w.load = sheaf;
        sheaf.state = 'lifted';
    }
}

function moveStorm(w, dt) {
    const { pace } = field();
    const top = STORM_MAX * pace;
    w.turn += dt * 6;
    w.vx += (Math.sign(worldDx(w.x, crane.x)) * STORM_PUSH * pace + Math.sin(w.turn) * 90) * dt;
    w.vy += (Math.sign(crane.y - w.y) * STORM_PUSH * pace * 0.7 + Math.cos(w.turn) * 60) * dt;
    w.vx = clamp(w.vx, -top, top);
    w.vy = clamp(w.vy, -top, top);
    w.x = wrapX(w.x + w.vx * dt);
    w.y = clamp(w.y + w.vy * dt, SKY_Y - 10, GROUND_Y - 6);
}

function addHail(w) {
    const dx = worldDx(w.x, crane.x);
    const dy = crane.y - w.y;
    const far = Math.hypot(dx, dy) || 1;
    const speed = HAIL_SPEED * (w.storm ? 1.2 : 1);
    hail.push({ x: w.x, y: w.y, vx: (dx / far) * speed, vy: (dy / far) * speed, life: HAIL_LIFE });
}

function moveWinds(dt) {
    for (const w of winds) {
        if (!w.still) (w.storm ? moveStorm : moveWhirlwind)(w, dt);
        w.rest -= dt;
        if (w.rest > 0) continue;
        w.rest = hailRest(w);
        if (inView(w.x) && crane.safe <= 0) addHail(w);
    }
}

// ---------------------------------------------------------------------------
// The crane
// ---------------------------------------------------------------------------

/** Beats the wings. Returns whether it did: there is a short rest between. */
function gust() {
    if (state !== 'playing' || crane.rest > 0) return false;
    crane.rest = GUST_REST;
    gusts.push({ x: wrapX(crane.x + crane.dir * 18), y: crane.y, dir: crane.dir, life: GUST_LIFE });
    return true;
}

/** Stills every wind in view. Returns whether there was a calm left to use. */
function calm() {
    if (state !== 'playing' || calms < 1) return false;
    calms -= 1;
    calmAt = clock;
    for (const w of winds.filter((o) => inView(o.x))) stillWind(w);
    hail.length = 0;
    updateHud();
    return true;
}

function loseCrane() {
    scatter(crane.x, crane.y, 'feather', 18);
    lives -= 1;
    for (const s of sheaves) if (s.state === 'held') dropSheaf(s, s.y);
    hail.length = 0;
    Object.assign(crane, { y: VIEW_H / 2, vx: 0, safe: SAFE_TIME });
    if (lives < 1) endGame();
}

function moveCrane(dt) {
    const push = keys.right - keys.left;
    if (push) {
        crane.dir = push;
        crane.vx = clamp(crane.vx + push * PUSH * dt, -TOP_SPEED, TOP_SPEED);
    } else {
        crane.vx *= Math.exp(-GLIDE * dt);
        if (Math.abs(crane.vx) < 0.5) crane.vx = 0;
    }
    crane.x = wrapX(crane.x + crane.vx * dt);
    crane.y = clamp(crane.y + (keys.down - keys.up) * CLIMB * dt, SKY_Y, GROUND_Y);
    crane.rest = Math.max(0, crane.rest - dt);
    crane.safe = Math.max(0, crane.safe - dt);
    if (keys.gust) gust();
}

const viewGoal = () => crane.x - viewW * (0.5 - crane.dir * LEAD);

function moveView(dt) {
    camX = wrapX(camX + worldDx(camX, viewGoal()) * Math.min(1, dt * VIEW_EASE));
}

function snapView() {
    camX = wrapX(viewGoal());
}

// ---------------------------------------------------------------------------
// What meets what
// ---------------------------------------------------------------------------

function moveGusts(dt) {
    for (let i = gusts.length - 1; i >= 0; i--) {
        const g = gusts[i];
        g.x = wrapX(g.x + g.dir * GUST_SPEED * dt);
        g.life -= dt;
        // Only the first in its way.
        const [hit] = winds.filter((w) => near(g, w, WIND_R)).sort((a, b) => worldDx(b.x, a.x) * g.dir);
        if (hit) stillWind(hit);
        if (hit || g.life <= 0) gusts.splice(i, 1);
    }
}

function moveHail(dt) {
    for (let i = hail.length - 1; i >= 0; i--) {
        const h = hail[i];
        h.x = wrapX(h.x + h.vx * dt);
        h.y += h.vy * dt;
        h.life -= dt;
        if (h.life <= 0 || h.y < 0 || h.y > GROUND_Y) hail.splice(i, 1);
    }
}

const craneHit = () => crane.safe <= 0
    && (hail.some((h) => near(h, crane, CRANE_R)) || winds.some((w) => near(w, crane, CRANE_R + WIND_R * 0.6)));

function movePicture(dt) {
    clock += dt;
    for (const list of [motes, notes, leaving]) {
        for (let i = list.length - 1; i >= 0; i--) {
            list[i].life -= dt;
            if (list[i].life <= 0) list.splice(i, 1);
        }
    }
    for (const m of motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vy += 120 * dt;
    }
    for (const n of notes) n.y -= 26 * dt;
}

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

function loadField(n) {
    level = n;
    stripped = false;
    clearIn = CLEAR_DELAY;
    calmAt = -1;
    for (const list of [winds, gusts, hail, leaving, motes, notes]) list.length = 0;
    Object.assign(crane, { x: WORLD_W / 2, y: 180, vx: 0, dir: 1, rest: 0, safe: SAFE_TIME });
    standSheaves();
    firstWinds();
    snapView();
}

function play(n) {
    loadField(n);
    state = 'playing';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    won = false;
    score = 0;
    lives = START_LIVES;
    calms = START_CALMS;
    play(n);
}

function nextField() {
    if (state === 'cleared') play(level + 1);
}

// Another tab may have saved since this page was opened, so look again before writing.
function keepBest() {
    best = Math.max(best, loadBest());
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, String(best));
}

function finishField() {
    for (const s of sheaves) if (s.state === 'held') bringIn(s);
    fieldBonus = FIELD_POINTS * level * sheavesLeft();
    score += fieldBonus;
    if (level === FIELDS.length) {
        won = true;
        endGame();
        return;
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives += 1;
    calms = Math.min(MAX_CALMS, calms + 1);
    reached = Math.max(reached, loadReached(), level + 1);
    store.set(REACHED_KEY, String(reached));
    keepBest();
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideOverlay();
}

function checkField(dt) {
    if (winds.length) {
        clearIn = CLEAR_DELAY;
        return;
    }
    clearIn -= dt;
    // A falling sheaf can still be caught, so it is waited for.
    if (clearIn <= 0 && !sheaves.some((s) => s.state === 'falling')) finishField();
}

function tick(dt) {
    movePicture(dt);
    moveCrane(dt);
    laterWinds(dt);
    moveWinds(dt);
    moveGusts(dt);
    moveHail(dt);
    moveSheaves(dt);
    moveView(dt);
    if (craneHit()) loseCrane();
    if (state === 'playing') checkField(dt);
}

function step(dt) {
    const frame = Math.min(dt, MAX_FRAME);
    const parts = Math.ceil(frame / MAX_STEP - 1e-9);
    for (let i = 0; i < parts && state === 'playing'; i++) tick(frame / parts);
    updateHud();
}
