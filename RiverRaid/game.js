// Bread upon the Waters: the rules. rivers.js holds the rivers, scores.js what the
// browser remembers, draw.js the picture, and ui.js the menus and input.
//
// These are classic scripts, so the Playwright tests can reach every name here.
// All motion is per second and goes through step(dt), so a test can play the
// game without waiting for the clock.
//
// y grows up the river. The boat's own y is `distance`, and things are placed by
// their middle.

const VIEW_W = 480;
const MIN_VIEW_H = 480;
const MAX_VIEW_H = 760;
const BOAT_FOOT = 80;        // the boat's middle, above the bottom of the board

const ROW_H = 20;
const START_ROWS = 10;       // straight water to begin on
const GATE_ROWS = 45;        // rows from one gate to the next
const CLEAR_ROWS = 2;        // rows either side of a gate with nothing on them
const BANK_MARGIN = 24;
const PAST_GATE = 90;        // past the last gate by this much, the river is done
const ROCK_ROOM = 56;        // water left on one side of every rock

const FULL = 100;
const BURN = 6.5;            // strength a second
const REST = 70;             // and what a resting place gives back a second
const LOW = 25;

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;
const FAST = 1.65;
const SLOW = 0.55;
const STEER = 210;
const LOAF_SPEED = 360;      // as seen from the boat, so a fast boat gains nothing
const LOAF_RANGE = 420;
const SAFE_TIME = 1.6;
const SAFE_WATER = 160;      // cleared around the boat after a mishap

const GATE_POINTS = 500;
const RIVER_POINTS = 1000;
const STRENGTH_POINTS = 5;

// speed: the slowest and the quickest they cross the river.
const KINDS = {
    raft: { w: 44, h: 18, points: 30, speed: [18, 34] },
    reed: { w: 32, h: 20, points: 60, speed: [34, 62] },
    swift: { w: 34, h: 20, points: 100, speed: [95, 135] },
    rest: { w: 28, h: 34, points: 80, speed: [0, 0] },
    rock: { w: 36, h: 26, points: 0, speed: [0, 0] },
    gate: { w: 0, h: 24, points: GATE_POINTS, speed: [0, 0] }, // as wide as the river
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
let strength = FULL;
let gatesPassed = 0;
let restBonus = 0;           // what the last river paid for strength left
let resting = false;
let clock = 0;               // seconds of play, for the picture
let viewH = 600;             // how much of the river the board shows; see fitBoard()

const rows = [];             // { left, right }, one for each ROW_H of river
const things = [];           // { type, x, y, w, h, vx, open }
const effects = [];          // things only to look at: { kind, x, y, age, ... }
let loaf = null;             // { x, y }, y being its middle
const boat = { x: VIEW_W / 2, w: 22, h: 32, safe: 0 }; // a little less than is drawn, to be fair
const keys = { left: false, right: false, up: false, down: false, throw: false };

const river = () => RIVERS[level - 1];
const lastGateY = () => (river().gates * GATE_ROWS + 0.5) * ROW_H;
const boatSpeed = () => river().speed * (keys.up === keys.down ? 1 : keys.up ? FAST : SLOW);

// ---------------------------------------------------------------------------
// The river
// ---------------------------------------------------------------------------

// Where the river maker is, and what it is making for.
const maker = { left: 0, width: 0, toLeft: 0, toWidth: 0, hold: 0, quiet: 0, restIn: 0 };

const restSoon = () => Math.round(between(0.6, 1) * river().rest);

function addThing(type, x, y) {
    const { w, h, speed } = KINDS[type];
    const vx = speed[1] ? between(...speed) * (random() < 0.5 ? -1 : 1) : 0;
    const thing = { type, x, y, w, h, vx, open: false };
    if (type === 'gate') {
        const b = riverAt(y);
        thing.w = b.right - b.left + 8;
        thing.x = (b.left + b.right) / 2;
    }
    things.push(thing);
    return thing;
}

function pickKind() {
    const { swift, rocks } = river();
    const roll = random();
    if (roll < rocks) return 'rock';
    if (roll < rocks + swift) return 'swift';
    return random() < 0.5 ? 'raft' : 'reed';
}

/** A random place for something this wide, touching neither bank. */
function placeFor(type, { left, right }) {
    const half = KINDS[type].w / 2;
    const x = between(left + half + 4, right - half - 4);
    if (type !== 'rock') return x;
    // Enough water to row through on the wider side.
    return x < (left + right) / 2
        ? Math.min(x, right - ROCK_ROOM - half)
        : Math.max(x, left + ROCK_ROOM + half);
}

function makeRow() {
    const { width, traffic, gates } = river();
    const n = rows.length;
    if (n >= START_ROWS) {
        if (maker.hold <= 0) {
            maker.toWidth = between(...width);
            maker.toLeft = between(BANK_MARGIN, VIEW_W - BANK_MARGIN - maker.toWidth);
            maker.hold = Math.round(between(6, 16));
        }
        maker.hold -= 1;
        maker.width = toward(maker.width, maker.toWidth, 5);
        maker.left = clamp(toward(maker.left, maker.toLeft, 6), BANK_MARGIN, VIEW_W - BANK_MARGIN - maker.width);
    }
    const row = { left: maker.left, right: maker.left + maker.width };
    rows.push(row);

    const y = (n + 0.5) * ROW_H;
    const gate = Math.round(n / GATE_ROWS); // the nearest one
    const off = Math.abs(n - gate * GATE_ROWS);
    maker.quiet -= 1;
    maker.restIn -= 1;
    if (gate > gates || n < START_ROWS + 4) return;
    if (gate > 0 && off === 0) addThing('gate', 0, y);
    if ((gate > 0 && off <= CLEAR_ROWS) || n > gates * GATE_ROWS || maker.quiet > 0) return;

    let type = null;
    if (maker.restIn <= 0) {
        type = 'rest';
        maker.restIn = restSoon();
    } else if (random() < traffic) {
        type = pickKind();
    }
    if (!type) return;
    addThing(type, placeFor(type, row), y);
    maker.quiet = type === 'rock' ? 4 : 2; // rows until the next, so nothing overlaps
}

function makeRiver(y) {
    while (rows.length * ROW_H < y) makeRow();
}

/** Both banks at a height, blended between the middles of two rows. */
function riverAt(y) {
    const at = Math.max(0, y / ROW_H - 0.5);
    const i = Math.min(Math.floor(at), rows.length - 1);
    const a = rows[i];
    const b = rows[i + 1] || a;
    const t = at - i;
    return { left: a.left + (b.left - a.left) * t, right: a.right + (b.right - a.right) * t };
}

/** Enough river for the tallest board, whatever the board is now. */
const makeAhead = () => makeRiver(distance + MAX_VIEW_H + 100);

function midRiver() {
    const b = riverAt(distance);
    return (b.left + b.right) / 2;
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

/** Points gained, floating up from where they were. */
function award(points, x, y) {
    score += points;
    effects.push({ kind: 'text', text: `+${points}`, x, y, age: 0, life: 1 });
}

function loadRiver(n) {
    level = clamp(n, 1, RIVERS.length);
    rows.length = things.length = effects.length = 0;
    const width = river().width[1] * 0.9;
    const left = (VIEW_W - width) / 2;
    Object.assign(maker, { left, width, toLeft: left, toWidth: width, hold: 0, quiet: 0, restIn: restSoon() });
    distance = 0;
    strength = FULL;
    gatesPassed = 0;
    resting = false;
    loaf = null;
    makeAhead();
    boat.x = midRiver();
    boat.safe = 0;
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    enterRiver(n);
}

function enterRiver(n) {
    loadRiver(n);
    state = 'playing';
    updateHud();
    hideOverlay();
}

function nextRiver() {
    if (state === 'cleared') enterRiver(level + 1);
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

function clearRiver() {
    restBonus = Math.floor(strength) * STRENGTH_POINTS;
    score += RIVER_POINTS + restBonus;
    if (level === RIVERS.length) {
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

/** A mishap: a life gone, and the boat back in the middle with the way clear. */
function crash() {
    effects.push({ kind: 'splash', x: boat.x, y: distance, age: 0, life: 0.7 });
    loaf = null;
    lives -= 1;
    if (lives <= 0) {
        endGame();
        return;
    }
    strength = FULL;
    boat.x = midRiver();
    boat.safe = SAFE_TIME;
    for (let i = things.length - 1; i >= 0; i--) {
        if (things[i].type !== 'gate' && Math.abs(things[i].y - distance) < SAFE_WATER) things.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Bread
// ---------------------------------------------------------------------------

function throwLoaf() {
    if (state !== 'playing' || loaf) return false;
    loaf = { x: boat.x, y: distance + boat.h / 2 };
    return true;
}

function openGate(gate) {
    gate.open = true;
    gatesPassed += 1;
}

function feed(thing) {
    award(KINDS[thing.type].points, thing.x, thing.y);
    if (thing.type === 'gate') {
        openGate(thing);
        return;
    }
    things.splice(things.indexOf(thing), 1);
    const b = riverAt(thing.y);
    const side = thing.x < (b.left + b.right) / 2 ? -1 : 1;
    effects.push({ kind: 'fed', type: thing.type, x: thing.x, y: thing.y, side, age: 0, life: 1.1 });
}

const LOAF_HALF = 7;

function updateLoaf(dt) {
    if (!loaf) return;
    const from = loaf.y;
    loaf.y += (boatSpeed() + LOAF_SPEED) * dt;
    // Everything it passed over in this step, of which it lands on the nearest.
    const hit = things
        .filter((o) => !o.open && Math.abs(o.x - loaf.x) < o.w / 2 + LOAF_HALF
            && loaf.y + LOAF_HALF > o.y - o.h / 2 && from - LOAF_HALF < o.y + o.h / 2)
        .sort((a, b) => a.y - b.y)[0];
    if (hit) {
        if (KINDS[hit.type].points) feed(hit);
        else effects.push({ kind: 'plop', x: loaf.x, y: hit.y - hit.h / 2, age: 0, life: 0.5 });
        loaf = null;
        return;
    }
    const b = riverAt(loaf.y);
    if (loaf.y - distance >= LOAF_RANGE || loaf.x < b.left || loaf.x > b.right) {
        effects.push({ kind: 'plop', x: loaf.x, y: loaf.y, age: 0, life: 0.5 });
        loaf = null;
    }
}

// ---------------------------------------------------------------------------
// A step
// ---------------------------------------------------------------------------

function updateThings(dt) {
    for (let i = things.length - 1; i >= 0; i--) {
        const o = things[i];
        if (o.y < distance - BOAT_FOOT - 60) {
            things.splice(i, 1);
        } else if (o.vx) {
            const b = riverAt(o.y);
            o.x += o.vx * dt;
            if (o.x - o.w / 2 < b.left) {
                o.x = b.left + o.w / 2;
                o.vx = Math.abs(o.vx);
            } else if (o.x + o.w / 2 > b.right) {
                o.x = b.right - o.w / 2;
                o.vx = -Math.abs(o.vx);
            }
        }
    }
}

const touching = (o) => !o.open
    && Math.abs(o.y - distance) < (o.h + boat.h) / 2
    && Math.abs(o.x - boat.x) < (o.w + boat.w) / 2;

/** What the boat has run into. True if it cost a life. */
function meetThings() {
    const met = things.filter(touching);
    resting = met.some((o) => o.type === 'rest');
    let mishap = met.some((o) => o.type !== 'rest');
    met.filter((o) => o.type === 'gate').forEach(openGate); // broken through, unpaid
    const b = riverAt(distance);
    if (boat.x - boat.w / 2 < b.left || boat.x + boat.w / 2 > b.right) mishap = true;
    if (!mishap || boat.safe > 0) return false;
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
    dt = Math.min(dt, 0.05); // a long gap must not carry the boat through anything
    clock += dt;

    distance += boatSpeed() * dt;
    const steer = (keys.right ? STEER : 0) - (keys.left ? STEER : 0);
    boat.x = clamp(boat.x + (steer + river().current) * dt, boat.w / 2, VIEW_W - boat.w / 2);
    boat.safe = Math.max(0, boat.safe - dt);

    makeAhead();
    updateEffects(dt);
    updateThings(dt);
    if (keys.throw) throwLoaf();
    updateLoaf(dt);

    if (!meetThings()) {
        strength -= BURN * dt; // before resting, so that a full boat stays full
        if (resting) strength = Math.min(FULL, strength + REST * dt);
        if (strength <= 0) {
            strength = 0;
            crash();
        }
    }
    if (state === 'playing' && distance >= lastGateY() + PAST_GATE) clearRiver();
    updateHud();
}
