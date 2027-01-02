// Good Tidings: the rules. valleys.js holds the valleys, scores.js what the
// browser remembers, draw.js the picture, and ui.js the menus and input.
//
// These are classic scripts, so the Playwright tests can reach every name here.
// All motion is per second and goes through step(dt), so a test can play the
// game without waiting for the clock.
//
// y grows up the valley. The messenger's own y is `distance`, and things are
// placed by their middle.

const VIEW_W = 480;
const MIN_VIEW_H = 480;
const MAX_VIEW_H = 760;
const RUNNER_FOOT = 80;      // the messenger's middle, above the bottom of the board

const ROW_H = 20;
const START_ROWS = 12;       // straight path to begin on
const GATE_ROWS = 52;        // rows from one gate to the next
const CLEAR_ROWS = 2;        // rows either side of a gate with nothing on them
const WALL_MARGIN = 24;
const PAST_GATE = 90;        // past the last gate by this much, the valley is done
const WALL_DRIFT = 5;        // the most the middle or the width changes in a row

const FULL = 100;
const BURN = 5.2;            // strength a second at the valley's own pace
const DRINK = 55;            // and what a well gives back a second
const LOW = 25;

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;
const FAST = 1.65;           // the quickest and slowest paces, by the valley's own
const SLOW = 0.6;
const QUICKEN = 150;         // how fast the pace changes, units a second each second
const GATE_HASTE = 3;        // every gate passed quickens the valley's pace by this
const STEER = 250;
const CALL_SPEED = 520;      // as seen from the messenger, so a fast pace gains nothing
const CALL_RANGE = 400;      // no further than the shortest board shows
const MAX_CALLS = 6;
const CALL_EVERY = 0.2;      // seconds between calls while the key is held
const ROLL_AT = 300;         // a stone this far ahead begins to roll
const SAFE_TIME = 1.6;
const SAFE_PATH = 200;       // cleared around the messenger after a fall

const GATE_POINTS = 500;
const VALLEY_POINTS = 1000;
const STRENGTH_POINTS = 5;

// speed: the slowest and the quickest they cross the valley.
const KINDS = {
    flock: { w: 54, h: 20, points: 30, speed: [25, 50] },
    rider: { w: 40, h: 20, points: 60, speed: [55, 95] },
    well: { w: 32, h: 38, points: 80, speed: [0, 0] },
    stone: { w: 30, h: 28, points: 0, speed: [70, 115] }, // only once it rolls
    gate: { w: 0, h: 26, points: GATE_POINTS, speed: [0, 0] }, // as wide as the valley
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const toward = (v, to, by) => v + clamp(to - v, -by, by);
let random = Math.random; // the tests put a seeded one here
const between = (lo, hi) => lo + random() * (hi - lo);

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle'; // idle, playing, paused, cleared or over
let won = false;
let score = 0;
let lives = START_LIVES;
let level = 1;
let best = loadBest();
let reached = loadReached();

let distance = 0;
let pace = 0;                // units a second, now
let strength = FULL;
let gatesPassed = 0;
let restBonus = 0;           // what the last valley paid for strength left
let drinking = false;
let callWait = 0;            // seconds until a held key calls again
let clock = 0;               // seconds of play, for the picture
let viewH = 600;             // how much of the valley the board shows; see fitBoard()

const rows = [];             // { left, right }, one for each ROW_H of valley
const things = [];           // { type, x, y, w, h, vx, roll, open }
const effects = [];          // things only to look at: { kind, x, y, age, life, ... }
const calls = [];            // { x, y }
const runner = { x: VIEW_W / 2, w: 24, h: 30, safe: 0 }; // a little less than is drawn, to be fair
const keys = { left: false, right: false, up: false, down: false, call: false };

const valley = () => VALLEYS[level - 1];
const lastGateY = () => (valley().gates * GATE_ROWS + 0.5) * ROW_H;

// ---------------------------------------------------------------------------
// The valley
// ---------------------------------------------------------------------------

// Where the valley maker is, and what it is making for.
const maker = { middle: 0, width: 0, toMiddle: 0, toWidth: 0, hold: 0, quiet: 0, wellIn: 0 };

const wellSoon = () => Math.round(between(0.6, 1) * valley().wells);

function addThing(type, x, y) {
    const { w, h, speed } = KINDS[type];
    const b = pathAt(y);
    const going = speed[1] ? between(...speed) * (random() < 0.5 ? -1 : 1) : 0;
    const thing = { type, x, y, w, h, vx: going, roll: 0, open: false };
    if (type === 'gate') {
        thing.w = b.right - b.left + 8;
        thing.x = midPath(y);
    } else if (type === 'stone') {
        // It waits at the nearer wall, ready to roll to the other.
        const side = nearSide(x, y);
        thing.x = side < 0 ? b.left + w / 2 : b.right - w / 2;
        thing.roll = -side * Math.abs(going);
        thing.vx = 0;
    }
    things.push(thing);
    return thing;
}

function pickKind() {
    const { riders, stones } = valley();
    const roll = random();
    if (roll < stones) return 'stone';
    return roll < stones + riders ? 'rider' : 'flock';
}

function makeRow() {
    const { width, traffic, gates } = valley();
    const n = rows.length;
    if (n >= START_ROWS) {
        if (maker.hold <= 0) {
            maker.toWidth = between(...width);
            const edge = WALL_MARGIN + maker.toWidth / 2;
            maker.toMiddle = between(edge, VIEW_W - edge);
            maker.hold = Math.round(between(8, 20));
        }
        maker.hold -= 1;
        maker.width = toward(maker.width, maker.toWidth, WALL_DRIFT);
        const edge = WALL_MARGIN + maker.width / 2;
        maker.middle = clamp(toward(maker.middle, maker.toMiddle, WALL_DRIFT), edge, VIEW_W - edge);
    }
    const row = { left: maker.middle - maker.width / 2, right: maker.middle + maker.width / 2 };
    rows.push(row);

    const y = (n + 0.5) * ROW_H;
    const gate = Math.round(n / GATE_ROWS); // the nearest one
    const off = Math.abs(n - gate * GATE_ROWS);
    maker.quiet -= 1;
    maker.wellIn -= 1;
    if (gate > gates || n < START_ROWS + 4) return;
    if (gate > 0 && off === 0) addThing('gate', 0, y);
    if ((gate > 0 && off <= CLEAR_ROWS) || n > gates * GATE_ROWS || maker.quiet > 0) return;

    let type = null;
    if (maker.wellIn <= 0) {
        type = 'well';
        maker.wellIn = wellSoon();
    } else if (random() < traffic) {
        type = pickKind();
    }
    if (!type) return;
    const half = KINDS[type].w / 2 + 4;
    addThing(type, between(row.left + half, row.right - half), y);
    maker.quiet = 3; // rows until the next, so nothing overlaps
}

function makeValley(y) {
    while (rows.length * ROW_H < y) makeRow();
}

/** Both walls at a height, blended between the middles of two rows. */
function pathAt(y) {
    const at = Math.max(0, y / ROW_H - 0.5);
    const i = Math.min(Math.floor(at), rows.length - 1);
    const a = rows[i];
    const b = rows[i + 1] || a;
    const t = at - i;
    return { left: a.left + (b.left - a.left) * t, right: a.right + (b.right - a.right) * t };
}

/** Enough valley for the tallest board, whatever the board is now. */
const makeAhead = () => makeValley(distance + MAX_VIEW_H + 100);

function midPath(y = distance) {
    const b = pathAt(y);
    return (b.left + b.right) / 2;
}

/** Which wall is nearer: -1 for the left, 1 for the right. */
const nearSide = (x, y) => (x < midPath(y) ? -1 : 1);

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

/** Points gained, floating up from where they were. */
function award(points, x, y) {
    score += points;
    effects.push({ kind: 'text', text: `+${points}`, x, y, age: 0, life: 1 });
}

function loadValley(n) {
    level = clamp(n, 1, VALLEYS.length);
    rows.length = things.length = effects.length = calls.length = 0;
    const width = valley().width[1] * 0.9;
    const middle = VIEW_W / 2;
    Object.assign(maker, { middle, width, toMiddle: middle, toWidth: width, hold: 0, quiet: 0, wellIn: wellSoon() });
    distance = 0;
    pace = valley().speed;
    strength = FULL;
    gatesPassed = 0;
    drinking = false;
    callWait = 0;
    makeAhead();
    runner.x = midPath();
    runner.safe = 0;
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    enterValley(n);
}

function enterValley(n) {
    loadValley(n);
    state = 'playing';
    updateHud();
    hideOverlay();
}

function nextValley() {
    if (state === 'cleared') enterValley(level + 1);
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

function keepBest() {
    if (score > best) {
        best = score;
        store.set(BEST_KEY, best);
    }
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function clearValley() {
    restBonus = Math.floor(strength) * STRENGTH_POINTS;
    score += VALLEY_POINTS + restBonus;
    if (level === VALLEYS.length) {
        won = true;
        endGame();
        return;
    }
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives = Math.min(MAX_LIVES, lives + 1);
    state = 'cleared';
    keepBest();
    updateHud();
    showScreen('cleared');
}

/** A fall: a life gone, and the messenger back mid-path with the way clear. */
function crash() {
    effects.push({ kind: 'dust', x: runner.x, y: distance, age: 0, life: 0.7 });
    calls.length = 0;
    lives -= 1;
    if (lives <= 0) {
        endGame();
        return;
    }
    strength = FULL;
    pace = valley().speed;
    runner.x = midPath();
    runner.safe = SAFE_TIME;
    for (let i = things.length - 1; i >= 0; i--) {
        if (things[i].type !== 'gate' && Math.abs(things[i].y - distance) < SAFE_PATH) things.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Calling out
// ---------------------------------------------------------------------------

function call() {
    if (state !== 'playing' || calls.length >= MAX_CALLS) return false;
    calls.push({ x: runner.x, y: distance + runner.h / 2 });
    callWait = CALL_EVERY;
    return true;
}

function openGate(gate) {
    gate.open = true;
    gatesPassed += 1;
    pace += GATE_HASTE;
}

/** Someone has heard: they rejoice, and leave the path to tell it at home. */
function tell(thing) {
    award(KINDS[thing.type].points, thing.x, thing.y);
    if (thing.type === 'gate') {
        openGate(thing);
        return;
    }
    things.splice(things.indexOf(thing), 1);
    const { type, x, y } = thing;
    effects.push({ kind: 'told', type, x, y, side: nearSide(x, y), age: 0, life: 1.1 });
}

const CALL_HALF = 8;
const canHear = (o) => !o.open && o.type !== 'stone';

function updateCalls(dt) {
    callWait -= dt;
    if (keys.call && callWait <= 0) call();
    for (let i = calls.length - 1; i >= 0; i--) {
        const c = calls[i];
        const from = c.y;
        c.y += (pace + CALL_SPEED) * dt;
        // Everyone it passed in this step, of whom the nearest hears it.
        const hearer = things
            .filter((o) => canHear(o) && Math.abs(o.x - c.x) < o.w / 2 + CALL_HALF
                && c.y + CALL_HALF > o.y - o.h / 2 && from - CALL_HALF < o.y + o.h / 2)
            .sort((a, b) => a.y - b.y)[0];
        if (hearer) tell(hearer);
        if (hearer || c.y - distance > CALL_RANGE) calls.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// A step
// ---------------------------------------------------------------------------

function updateThings(dt) {
    for (let i = things.length - 1; i >= 0; i--) {
        const o = things[i];
        if (o.y < distance - RUNNER_FOOT - 60) {
            things.splice(i, 1);
            continue;
        }
        if (o.roll && o.y - distance < ROLL_AT) {
            o.vx = o.roll;
            o.roll = 0;
        }
        if (!o.vx) continue;
        o.x += o.vx * dt;
        const b = pathAt(o.y);
        const x = clamp(o.x, b.left + o.w / 2, b.right - o.w / 2);
        if (x === o.x) continue;
        // At a wall the living turn round, and a stone comes to rest.
        o.vx = o.type === 'stone' ? 0 : Math.abs(o.vx) * Math.sign(x - o.x);
        o.x = x;
    }
}

const touching = (o) => !o.open
    && Math.abs(o.y - distance) < (o.h + runner.h) / 2
    && Math.abs(o.x - runner.x) < (o.w + runner.w) / 2;

/** Whether the messenger is against a wall at the feet, the middle or the head. */
const atWall = () => [-runner.h / 2, 0, runner.h / 2].some((dy) => {
    const b = pathAt(distance + dy);
    return runner.x - runner.w / 2 < b.left || runner.x + runner.w / 2 > b.right;
});

/** What the messenger has run into. True if it cost a life. */
function meetThings() {
    const met = things.filter(touching);
    drinking = met.some((o) => o.type === 'well');
    met.filter((o) => o.type === 'gate').forEach(openGate); // pushed through, unpaid
    const fall = met.some((o) => o.type !== 'well') || atWall();
    if (!fall || runner.safe > 0) return false;
    crash();
    return true;
}

function updateEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
        effects[i].age += dt;
        if (effects[i].age >= effects[i].life) effects.splice(i, 1);
    }
}

function step(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, 0.05); // a long gap must not carry the messenger through anything
    clock += dt;

    const { speed } = valley();
    const push = (keys.up ? QUICKEN : 0) - (keys.down ? QUICKEN : 0);
    pace = clamp(pace + push * dt, speed * SLOW, speed * FAST);
    distance += pace * dt;
    const steer = (keys.right ? STEER : 0) - (keys.left ? STEER : 0);
    runner.x = clamp(runner.x + steer * dt, runner.w / 2, VIEW_W - runner.w / 2);
    runner.safe = Math.max(0, runner.safe - dt);

    makeAhead();
    updateEffects(dt);
    updateThings(dt);
    updateCalls(dt);

    if (!meetThings()) {
        strength -= BURN * (pace / speed) * dt; // before drinking, so that a full one stays full
        if (drinking) strength = Math.min(FULL, strength + DRINK * dt);
        if (strength <= 0) {
            strength = 0;
            crash();
        }
    }
    if (state === 'playing' && distance >= lastGateY() + PAST_GATE) clearValley();
    updateHud();
}
