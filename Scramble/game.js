// Ravens of Cherith: the rules. step(dt) moves everything on; nothing here draws.

const COL_W = 20;
const VIEW_H = 400;
const INTRO_COLS = 10;       // level ground to set out over
const OUTRO_COLS = 10;       // and to land on
const LANDING = 120;         // Elijah is this far from the end of the ravine
const GROUND = 70;           // the height of both
const ROCK_EASE = 0.16;      // how fast the rock moves to its next height
const ROCK_STEP = 8;         // columns from one such height to the next
const LEDGE_W = 60 * COL_W;  // from one resting place to the next
const FIG_EVERY = 20;        // columns without a fig tree before one must come

const RAVEN_W = 30;
const RAVEN_H = 14;
const RAVEN_SPEED = 168;
const RAVEN_MIN = 40;        // how far back in the view it may drop
const RAVEN_MAX = 400;       // and how far forward it may push
const START_X = 140;
const SET_OUT = 100;         // where in the view a raven sets out

const FULL = 100;
const LOW = 25;
const FIG_MEAL = 22;

const CALL_SPEED = 430;
const CALL_MAX = 4;
const CALL_REST = 0.16;
const CALL_REACH = 640;      // from the back of the view, on every screen
const PEBBLE_MAX = 3;
const PEBBLE_REST = 0.3;
const PEBBLE_LAG = 12;       // how much slower than the raven a pebble goes forward
const PEBBLE_VY = 30;
const GRAVITY = 400;

const KINDS = {
    fig: { w: 22, h: 20, points: 80 },
    partridge: { w: 16, h: 16, points: 50 },
    hawk: { w: 26, h: 12, points: 100 },
};
const TRIGGER = 210;         // a partridge is startled when a raven is this near
const RISE_SPEED = 78;
const HAWK_SPEED = 55;
const ACTIVE_RANGE = 900;    // birds further off than this wait their turn

const FLIGHT_POINTS = 1000;
const STRENGTH_POINTS = 5;
const START_LIVES = 3;
const EXTRA_LIFE_EVERY = 4;
const DOWN_TIME = 1.2;
const SAFE_TIME = 1.5;
const MAX_STEP = 1 / 60;     // small enough that nothing can pass through anything

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

let state = 'idle';          // idle, playing, down, paused, cleared, over
let resumeTo = 'playing';    // what a pause goes back to
let won = false;
let level = 1;               // the flight, from 1
let lives = START_LIVES;
let score = 0;
let best = loadBest();
let reached = loadReached();
let strength = FULL;
let camX = 0;
let ledge = 0;               // the last resting place reached; 0 is the start
let downFor = 0;
let callRest = 0;
let pebbleRest = 0;
let restBonus = 0;           // what the last flight paid for strength left

const keys = { up: false, down: false, left: false, right: false, call: false, drop: false };
const raven = { x: START_X, y: 0, safe: 0 };
const ravine = { floor: [], roof: [] };
const things = [];           // fig trees, partridges and hawks
const calls = [];
const pebbles = [];
const leaving = [];          // for the picture only: birds flying off
const motes = [];            // feathers, figs and dust
const notes = [];            // points, where they were won

const flight = () => FLIGHTS[level - 1];
const finishX = () => flight().cols * COL_W - LANDING;

// ---------------------------------------------------------------------------
// The ravine
// ---------------------------------------------------------------------------

/** Numbers from 0 to 1 that are the same every time for the same seed. */
function makeRandom(seed) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function makeRavine({ cols, seed, floor, roof, gap }) {
    const random = makeRandom(seed);
    const pick = ([lo, hi]) => lo + random() * (hi - lo);
    let f = GROUND;
    let r = 0;
    let nextF = f;
    let nextR = r;
    ravine.floor.length = 0;
    ravine.roof.length = 0;
    for (let i = 0; i <= cols; i++) {
        if (i % ROCK_STEP === 0) {
            nextF = pick(floor);
            nextR = pick(roof);
        }
        if (i >= cols - OUTRO_COLS - ROCK_STEP) { // down to the landing place
            nextF = GROUND;
            nextR = 0;
        }
        if (i >= INTRO_COLS) {
            f += (nextF - f) * ROCK_EASE;
            r += (nextR - r) * ROCK_EASE;
        }
        // Where the rock would come too close, both sides give way.
        const squeeze = Math.max(0, gap - (VIEW_H - f - r));
        const fromRoof = Math.min(r, squeeze / 2);
        ravine.roof.push(r - fromRoof);
        ravine.floor.push(f - (squeeze - fromRoof));
    }
}

/** The height of a side of the ravine at x, straight from column to column. */
function heightAt(side, x) {
    const at = clamp(x / COL_W, 0, side.length - 1);
    const i = Math.min(Math.floor(at), side.length - 2);
    return side[i] + (side[i + 1] - side[i]) * (at - i);
}
const roofAt = (x) => heightAt(ravine.roof, x);
const floorAt = (x) => VIEW_H - heightAt(ravine.floor, x);

function hitsRock(x, y, w, h) {
    const touches = (at) => y < roofAt(at) || y + h > floorAt(at);
    if (touches(x) || touches(x + w)) return true;
    // Between its two sides the rock can only be nearest at a column.
    for (let i = Math.ceil(x / COL_W); i * COL_W < x + w; i++) {
        if (touches(i * COL_W)) return true;
    }
    return false;
}

/** Adds something to the ravine at x: on the ground, unless a height is given. */
function addThing(type, x, y) {
    const { w, h } = KINDS[type];
    const thing = { type, x, w, h, y: y ?? floorAt(x + w / 2) - h, gone: false };
    if (type === 'partridge') thing.up = false;
    if (type === 'hawk') Object.assign(thing, { base: thing.y, phase: 0 });
    things.push(thing);
    return thing;
}

function fillRavine({ cols, seed, figs, partridges, hawks }) {
    const random = makeRandom(seed + 1);
    let lastFig = INTRO_COLS;
    things.length = 0;
    for (let i = INTRO_COLS + 4; i < cols - OUTRO_COLS; i += 2) {
        const x = i * COL_W;
        const roll = random();
        if (Math.abs(x - Math.round(x / LEDGE_W) * LEDGE_W) <= COL_W * 2) continue; // a resting place
        if (roll < figs || i - lastFig >= FIG_EVERY) {
            addThing('fig', x);
            lastFig = i;
        } else if (roll < figs + partridges) {
            addThing('partridge', x);
        } else if (roll < figs + partridges + hawks && i > cols / 4) {
            const middle = x + KINDS.hawk.w / 2;
            const top = roofAt(middle) + 24;
            const bottom = floorAt(middle) - KINDS.hawk.h - 34;
            addThing('hawk', x, top + random() * (bottom - top)).phase = random() * Math.PI * 2;
        }
    }
}

// ---------------------------------------------------------------------------
// Setting out
// ---------------------------------------------------------------------------

function clearAir() {
    calls.length = 0;
    pebbles.length = 0;
    callRest = 0;
    pebbleRest = 0;
}

function setOut(x) {
    raven.x = x;
    raven.y = (roofAt(x + RAVEN_W / 2) + floorAt(x + RAVEN_W / 2) - RAVEN_H) / 2;
    raven.safe = 0;
    camX = x - SET_OUT;
    strength = FULL;
    clearAir();
}

function loadFlight(n) {
    level = n;
    makeRavine(flight());
    fillRavine(flight());
    ledge = 0;
    for (const list of [leaving, motes, notes]) list.length = 0;
    setOut(START_X);
}

function play() {
    state = 'playing';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    loadFlight(n);
    play();
}

function nextFlight() {
    loadFlight(level + 1);
    play();
}

// ---------------------------------------------------------------------------
// Calls, pebbles and what they reach
// ---------------------------------------------------------------------------

function call() {
    if (state !== 'playing' || callRest > 0 || calls.length >= CALL_MAX) return false;
    calls.push({ x: raven.x + RAVEN_W, y: raven.y + RAVEN_H / 2 });
    callRest = CALL_REST;
    return true;
}

function dropPebble() {
    if (state !== 'playing' || pebbleRest > 0 || pebbles.length >= PEBBLE_MAX) return false;
    pebbles.push({
        x: raven.x + RAVEN_W / 2, y: raven.y + RAVEN_H, vx: flight().speed - PEBBLE_LAG, vy: PEBBLE_VY,
    });
    pebbleRest = PEBBLE_REST;
    return true;
}

function scatter(x, y, colour, count) {
    for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count;
        const speed = 40 + (i % 4) * 25;
        motes.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 30, life: 0.7, colour });
    }
}

/** The first thing, going from left to right, that this box touches. */
function thingAt(x, y, w, h) {
    let first = null;
    for (const t of things) {
        if (t.gone || x >= t.x + t.w || x + w <= t.x || y >= t.y + t.h || y + h <= t.y) continue;
        if (!first || t.x < first.x) first = t;
    }
    return first;
}

/** Takes a thing out of the way: figs fall, and a bird flies off. */
function moveOn(thing) {
    thing.gone = true;
    const x = thing.x + thing.w / 2;
    const y = thing.y + thing.h / 2;
    if (thing.type === 'fig') scatter(x, y, '#7a3f8c', 10);
    else {
        scatter(x, y, '#f1e4cc', 5);
        leaving.push({ type: thing.type, x: thing.x, y: thing.y, w: thing.w, h: thing.h, life: 1.2 });
    }
}

function pay(thing, byPebble) {
    const { points } = KINDS[thing.type];
    const meal = byPebble && thing.type === 'fig';
    score += points;
    if (meal) strength = Math.min(FULL, strength + FIG_MEAL);
    notes.push({ x: thing.x + thing.w / 2, y: thing.y, text: meal ? `+${points}  A meal!` : `+${points}`, meal, life: 1 });
    moveOn(thing);
}

// ---------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------

/** Moves the game on by dt seconds, in pieces of at most MAX_STEP. */
function step(dt) {
    const time = Math.min(dt, 0.05);
    const pieces = Math.max(1, Math.ceil(time / MAX_STEP - 1e-6));
    for (let i = 0; i < pieces && (state === 'playing' || state === 'down'); i++) tick(time / pieces);
}

function tick(dt) {
    moveSights(dt);
    if (state === 'down') {
        downFor -= dt;
        if (downFor <= 0) comeBack();
        return;
    }
    moveRaven(dt);
    strength = Math.max(0, strength - flight().burn * dt);
    callRest = Math.max(0, callRest - dt);
    pebbleRest = Math.max(0, pebbleRest - dt);
    if (keys.call) call();
    if (keys.drop) dropPebble();
    moveThings(dt);
    moveCalls(dt);
    movePebbles(dt);

    if (strength <= 0) fall();
    else if (raven.safe <= 0) meetTrouble();
    if (state === 'playing' && raven.x >= finishX()) finishFlight();
    updateHud();
}

function moveRaven(dt) {
    const { speed } = flight();
    camX += speed * dt;
    raven.x += (speed + (keys.right - keys.left) * RAVEN_SPEED) * dt;
    raven.x = clamp(raven.x, camX + RAVEN_MIN, camX + RAVEN_MAX);
    raven.y = clamp(raven.y + (keys.down - keys.up) * RAVEN_SPEED * dt, 0, VIEW_H - RAVEN_H);
    if (raven.safe > 0) {
        raven.safe = Math.max(0, raven.safe - dt);
        keepOffRock();
    }
    ledge = Math.max(ledge, Math.floor(raven.x / LEDGE_W));
}

/** The nearest height to the raven's own at which it touches no rock. */
function keepOffRock() {
    const columns = [raven.x, raven.x + RAVEN_W / 3, raven.x + (RAVEN_W * 2) / 3, raven.x + RAVEN_W];
    for (let i = Math.ceil(raven.x / COL_W); i * COL_W < raven.x + RAVEN_W; i++) columns.push(i * COL_W);
    const top = Math.max(...columns.map(roofAt));
    const bottom = Math.min(...columns.map(floorAt)) - RAVEN_H;
    raven.y = clamp(raven.y, top, bottom);
}

function meetTrouble() {
    const met = thingAt(raven.x, raven.y, RAVEN_W, RAVEN_H);
    if (met) moveOn(met); // for nothing: points are for calls and pebbles
    if (met || hitsRock(raven.x, raven.y, RAVEN_W, RAVEN_H)) fall();
}

function moveThings(dt) {
    for (const t of things) {
        if (t.gone || t.x < camX - 200 || t.x > camX + ACTIVE_RANGE) continue;
        if (t.type === 'partridge') {
            t.up = t.up || Math.abs(t.x - raven.x) < TRIGGER;
            if (t.up) t.y -= RISE_SPEED * dt;
            t.gone = t.y + t.h < 0;
        } else if (t.type === 'hawk') {
            t.x -= HAWK_SPEED * dt;
            t.phase += dt * 2.2;
            const middle = t.x + t.w / 2;
            const lowest = Math.min(floorAt(t.x), floorAt(middle), floorAt(t.x + t.w)) - t.h - 4;
            const highest = Math.max(roofAt(t.x), roofAt(middle), roofAt(t.x + t.w)) + 4;
            t.y = clamp(t.base + Math.sin(t.phase) * 26, highest, lowest);
            t.gone = t.x + t.w < camX - 60;
        }
    }
}

function moveCalls(dt) {
    for (let i = calls.length - 1; i >= 0; i--) {
        const c = calls[i];
        c.x += CALL_SPEED * dt;
        const met = thingAt(c.x - 4, c.y - 2, 8, 4);
        if (met) pay(met, false);
        if (met || c.x > camX + CALL_REACH || hitsRock(c.x, c.y, 0, 0)) calls.splice(i, 1);
    }
}

function movePebbles(dt) {
    for (let i = pebbles.length - 1; i >= 0; i--) {
        const p = pebbles[i];
        p.vy += GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const met = thingAt(p.x - 4, p.y - 4, 8, 8);
        const landed = !met && hitsRock(p.x, p.y, 0, 0);
        if (met) pay(met, true);
        if (landed) scatter(p.x, p.y, '#e6d2ac', 5);
        if (met || landed) pebbles.splice(i, 1);
    }
}

/** What is only there to be looked at. It moves between ravens too. */
function moveSights(dt) {
    for (const list of [leaving, motes, notes]) {
        for (let i = list.length - 1; i >= 0; i--) {
            list[i].life -= dt;
            if (list[i].life <= 0) list.splice(i, 1);
        }
    }
    for (const b of leaving) { b.x += 90 * dt; b.y -= 150 * dt; }
    for (const n of notes) n.y -= 25 * dt;
    for (const m of motes) { m.vy += 180 * dt; m.x += m.vx * dt; m.y += m.vy * dt; }
}

// ---------------------------------------------------------------------------
// Mishaps, and the end of a flight or a game
// ---------------------------------------------------------------------------

function fall() {
    if (state !== 'playing') return;
    lives -= 1;
    state = 'down';
    downFor = DOWN_TIME;
    clearAir();
    scatter(raven.x + RAVEN_W / 2, raven.y + RAVEN_H / 2, '#2b2b3a', 12);
    updateHud();
}

/** Another raven sets out from the last resting place, if there is one. */
function comeBack() {
    if (lives <= 0) {
        endGame();
        return;
    }
    setOut(Math.max(START_X, ledge * LEDGE_W));
    raven.safe = SAFE_TIME;
    for (const t of things) {
        if (t.gone || !t.up) continue;
        t.up = false;
        t.y = floorAt(t.x + t.w / 2) - t.h;
    }
    state = 'playing';
    updateHud();
}

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, String(best));
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function finishFlight() {
    restBonus = Math.round(strength) * STRENGTH_POINTS;
    score += FLIGHT_POINTS + restBonus;
    raven.x = finishX();
    clearAir();
    if (level === FLIGHTS.length) {
        won = true;
        endGame();
        return;
    }
    state = 'cleared';
    if (level % EXTRA_LIFE_EVERY === 0) lives += 1;
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, String(reached));
    }
    keepBest();
    updateHud();
    showScreen('cleared');
}

function pauseGame() {
    if (state !== 'playing' && state !== 'down') return;
    resumeTo = state;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = resumeTo;
    hideOverlay();
}

loadFlight(reached);
