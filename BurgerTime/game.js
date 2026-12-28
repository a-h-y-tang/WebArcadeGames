// ---------------------------------------------------------------------------
// Joseph's Storehouse: a ladder-and-loft arcade game on an HTML5 canvas.
//
// "And he gathered up all the food of the seven years ... and laid up the food
// in the cities" (Genesis 41:48). A steward walks the full width of a load to
// knock it loose; it drops to the loft below, knocking on anything it lands on,
// until every load is on its cart. Pests chase the steward across the lofts;
// a handful of chaff sets them sneezing and a falling load shoos them off.
//
// All logic is in a fixed 560 x 460 world. `fitBoard()` picks the size on
// screen and `draw()` applies it as one transform.
//
// Written as a single classic (non-module) script so the state and helpers are
// reachable from the Playwright tests as plain globals. All motion is expressed
// per second and advanced through `step(dt)`, so the tests can simulate frames
// without depending on requestAnimationFrame timing.
// ---------------------------------------------------------------------------

// --- Grid / layout -------------------------------------------------------
const TILE_W = 28;
const COLS = 20;
const CANVAS_W = COLS * TILE_W;   // 560
const CANVAS_H = 460;

const FLOOR_COUNT = 5;
const FLOOR_TOP = 66;
const FLOOR_SPACING = 80;
const FLOOR_Y = Array.from({ length: FLOOR_COUNT }, (_, f) => FLOOR_TOP + f * FLOOR_SPACING);
const CART_FLOOR = FLOOR_COUNT - 1;
const BEAM_H = 6;

const LOAD_TILES = 4;
const LOAD_W = LOAD_TILES * TILE_W; // 112
const LOAD_THICK = 12;
const KINDS = ['sheaf', 'basket', 'sack', 'jar']; // top loft to bottom loft

// --- The fourteen years --------------------------------------------------
// stacks   left column of each stack of loads (each is four columns wide)
// ladders  [column, top floor, bottom floor]. From every floor there must be a
//          ladder up and a ladder down, or the pests could be stranded: a test
//          checks this for every year.
// start    column (of a ladder) the steward sets out from, on the middle floor
// pests    the kinds that turn up, in order, over and over
const S1 = [2, 8, 14], S2 = [1, 8, 15], S3 = [3, 8, 13], S4 = [1, 6, 10, 15];
const YEARS = [
    { name: 'By Handfuls', verse: 'Genesis 41:47', lean: false, stacks: S1, start: 6, pests: ['mouse', 'weevil'],
      ladders: [[0, 0, 4], [6, 0, 2], [7, 2, 4], [12, 0, 2], [13, 2, 4], [19, 0, 4]] },
    { name: 'The Fifth Part', verse: 'Genesis 41:34', lean: false, stacks: S2, start: 6, pests: ['mouse', 'weevil', 'crow'],
      ladders: [[0, 0, 4], [6, 0, 3], [13, 1, 4], [19, 0, 4]] },
    { name: 'Cities of Store', verse: 'Genesis 41:48', lean: false, stacks: S1, start: 6, pests: ['mouse', 'goat', 'weevil'],
      ladders: [[0, 0, 2], [6, 1, 4], [12, 0, 3], [19, 0, 4]] },
    { name: 'Fields Round About', verse: 'Genesis 41:48', lean: false, stacks: S3, start: 7, pests: ['mouse', 'crow', 'goat', 'weevil'],
      ladders: [[0, 0, 4], [7, 0, 1], [7, 2, 3], [12, 1, 2], [12, 3, 4], [19, 0, 4]] },
    { name: 'Manasseh', verse: 'Genesis 41:51', lean: false, stacks: S1, start: 6, pests: ['weevil', 'mouse', 'crow'],
      ladders: [[1, 0, 4], [6, 0, 1], [6, 2, 3], [13, 1, 2], [13, 3, 4], [18, 0, 4]] },
    { name: 'Ephraim', verse: 'Genesis 41:52', lean: false, stacks: S2, start: 7, pests: ['goat', 'mouse', 'crow'],
      ladders: [[0, 1, 4], [5, 0, 1], [7, 1, 3], [12, 2, 4], [14, 0, 1], [19, 0, 3]] },
    { name: 'As the Sand of the Sea', verse: 'Genesis 41:49', lean: false, stacks: S4, start: 5, pests: ['mouse', 'crow', 'goat', 'weevil'],
      ladders: [[0, 0, 4], [5, 0, 2], [14, 2, 4], [19, 0, 4]] },
    { name: 'The Dearth Begins', verse: 'Genesis 41:54', lean: true, stacks: S1, start: 7, pests: ['mouse', 'mouse', 'weevil'],
      ladders: [[0, 0, 4], [7, 0, 2], [12, 2, 4], [19, 0, 4]] },
    { name: 'Wagons to Canaan', verse: 'Genesis 45:21', lean: true, stacks: S3, start: 7, pests: ['goat', 'mouse', 'goat', 'crow'],
      ladders: [[1, 0, 2], [7, 1, 4], [12, 0, 3], [18, 2, 4]] },
    { name: 'Bread for Every Family', verse: 'Genesis 47:12', lean: true, stacks: S2, start: 6, pests: ['mouse', 'crow', 'weevil'],
      ladders: [[0, 0, 1], [0, 2, 4], [6, 0, 3], [13, 1, 4], [19, 0, 2], [19, 3, 4]] },
    { name: 'Flocks and Herds', verse: 'Genesis 47:17', lean: true, stacks: S4, start: 5, pests: ['goat', 'goat', 'mouse'],
      ladders: [[0, 0, 4], [5, 2, 4], [14, 0, 3], [19, 1, 4]] },
    { name: 'The Fields of Egypt', verse: 'Genesis 47:20', lean: true, stacks: S3, start: 7, pests: ['crow', 'mouse', 'crow', 'goat'],
      ladders: [[0, 0, 4], [7, 0, 1], [7, 2, 3], [12, 1, 2], [12, 3, 4], [18, 0, 4]] },
    { name: 'Seed for the Land', verse: 'Genesis 47:23', lean: true, stacks: S1, start: 6, pests: ['crow', 'weevil', 'mouse', 'goat'],
      ladders: [[0, 0, 4], [6, 1, 4], [12, 0, 1], [13, 2, 4], [19, 0, 4]] },
    { name: 'Thou Hast Saved Our Lives', verse: 'Genesis 47:25', lean: true, stacks: S4, start: 5, pests: ['mouse', 'goat', 'crow', 'weevil'],
      ladders: [[0, 0, 4], [5, 1, 3], [14, 1, 3], [19, 0, 4]] },
];

// Set by loadYear().
let LADDERS = [];
let STACK_LEFT = [];
let STACK_COUNT = 0;

// --- Steward -------------------------------------------------------------
const STEWARD_SPEED = 120;   // px/s walking
const CLIMB_SPEED = 96;      // px/s climbing
const STEWARD_HW = 11;       // half-width
const STEWARD_H = 26;
const SNAP = 10;             // how close to a ladder you must be to grab it
const STEP_OFF = 10;         // how close to a floor you may step off a ladder
const SNAP_EPS = 5;          // letting go this close to a floor counts as arriving
const START_FLOOR = 2;

// --- Loads ---------------------------------------------------------------
const FALL_SPEED = 170;
const DROP_POINTS = 50;
const SHOO_POINTS = 500;

// --- Pests ---------------------------------------------------------------
// walk and climb multiply the year's pace.
const PEST_KINDS = {
    mouse:  { walk: 1.0,  climb: 1.0 },   // steady
    weevil: { walk: 0.8,  climb: 0.8 },   // slow
    goat:   { walk: 1.12, climb: 0.6 },   // quick on the flat, poor on ladders
    crow:   { walk: 0.9,  climb: 1.35 },  // flutters up a ladder
};
const PEST_SPEED = 44, PEST_SPEED_STEP = 3;
const PEST_WALK_CAP = STEWARD_SPEED - 12;
const PEST_CLIMB_CAP = CLIMB_SPEED - 6;
const PEST_HW = 11;
const PEST_H = 22;
const SPAWN_BASE = 4.6, SPAWN_STEP = 0.15, SPAWN_MIN = 2;
const FIRST_SPAWN = 2.5;
const SPAWN_CLEAR = 150;     // px; no pest turns up nearer the steward than this
const ARRIVE_TIME = 0.8;     // a new pest is still, and harmless, this long
const SHOO_LINGER = 0.6;

// --- Chaff ---------------------------------------------------------------
const CHAFF_START = 5;
const CHAFF_MAX = 9;
const STUN_TIME = 4;
const CLOUD_LIFE = 0.35;
const CLOUD_OFFSET = 22;
const CLOUD_HW = 22;

// --- Gift basket ---------------------------------------------------------
const GIFT_EVERY = 4;        // one for every fourth load stored
const GIFT_LIFE = 12;
const GIFT_POINTS = 300;

// --- Run structure -------------------------------------------------------
const START_LIVES = 3;
const MAX_LIVES = 5;           // a year cleared gives one back, up to this many
const SPILL_PAUSE = 1.4;
const CLEAR_PAUSE = 1.8;
const RESULT_GRACE_MS = 500; // keys are ignored this long after a run ends

const BEST_KEY = 'burgertime-best';          // the game's first name; kept so scores survive
const YEAR_KEY = 'josephs-storehouse-unlocked';

// --- DOM -----------------------------------------------------------------
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const gameEl = document.querySelector('.game');
const boardWrap = document.querySelector('.board-wrap');
const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const livesEl = document.getElementById('lives');
const chaffEl = document.getElementById('chaff');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const picker = document.getElementById('picker');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const pickName = document.getElementById('pick-name');
const pickNote = document.getElementById('pick-note');

// --- State ---------------------------------------------------------------
// state: 'idle' | 'running' | 'paused' | 'dying' | 'levelclear' | 'over' | 'won'
let state = 'idle', score = 0, best = 0, lives = START_LIVES, level = 1, chaff = CHAFF_START;
let unlocked = 1, picked = 1;
let pausedFrom = 'running';
let resultAt = -Infinity;
let spawnTimer = FIRST_SPAWN, spawnIndex = 0, kindIndex = 0, spillTimer = 0, clearTimer = 0;
let storedCount = 0, gift = null, giftIndex = 0;

// `spawnEnabled` is a test seam: the specs that measure movement or drops turn
// the pests off so long simulations stay deterministic.
let spawnEnabled = true;

const steward = {
    x: 0, y: 0, floor: START_FLOOR, mode: 'floor', facing: 1,
    dir: { x: 0, y: 0 }, lastAxis: 'x', ladder: null, ride: null,
};
const pests = [];
const loads = [];
const clouds = [];
const carts = [];
const popups = [];

// ---------------------------------------------------------------------------
// Layout helpers
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function year() { return YEARS[clamp(level, 1, YEARS.length) - 1]; }

function loadYear(n) {
    level = n;
    const y = year();
    LADDERS = y.ladders.map(([col, from, to]) => ({ col, from, to }));
    STACK_LEFT = y.stacks.map((c) => c * TILE_W);
    STACK_COUNT = STACK_LEFT.length;
    pests.length = 0;
    clouds.length = 0;
    popups.length = 0;
    gift = null;
    storedCount = 0;
    kindIndex = 0;
    resetLoads();
    resetSteward();
}

function ladderX(col) { return col * TILE_W + TILE_W / 2; }

// Does ladder `l` let you leave `floor` travelling in `dir` (-1 up, +1 down)?
function ladderSpans(l, floor, dir) {
    if (!l) return false;
    return dir < 0 ? floor > l.from && floor <= l.to : floor >= l.from && floor < l.to;
}

// The stack index whose columns contain `x`, or -1.
function stackOfX(x) {
    return STACK_LEFT.findIndex((left) => x >= left && x < left + LOAD_W);
}

// Nearest ladder that leaves `floor` in direction `dir`.
function nearestLadder(x, floor, dir) {
    let near = null, nearD = Infinity;
    for (const l of LADDERS) {
        if (!ladderSpans(l, floor, dir)) continue;
        const d = Math.abs(ladderX(l.col) - x);
        if (d < nearD) { near = l; nearD = d; }
    }
    return near;
}

// The same, but only within the steward's reach.
function findLadderNear(x, floor, dir) {
    const l = nearestLadder(x, floor, dir);
    return l && Math.abs(ladderX(l.col) - x) <= SNAP ? l : null;
}

function nearestFloorIndex(y) {
    return clamp(Math.round((y - FLOOR_TOP) / FLOOR_SPACING), 0, FLOOR_COUNT - 1);
}

// First floor line strictly beyond `y` in direction `dir`, or -1.
function nextFloorIndex(y, dir) {
    const at = (y - FLOOR_TOP) / FLOOR_SPACING;
    const f = dir < 0 ? Math.ceil(at - 1e-6) - 1 : Math.floor(at + 1e-6) + 1;
    return f >= 0 && f < FLOOR_COUNT ? f : -1;
}

function pestSpeed() {
    return PEST_SPEED + (Math.min(level, YEARS.length) - 1) * PEST_SPEED_STEP;
}

// How fast one kind of pest goes this year. None outruns the steward.
function pestPace(kind, climbing) {
    const k = PEST_KINDS[kind];
    return climbing
        ? Math.min(PEST_CLIMB_CAP, pestSpeed() * k.climb)
        : Math.min(PEST_WALK_CAP, pestSpeed() * k.walk);
}

function spawnInterval() {
    return Math.max(SPAWN_MIN, SPAWN_BASE - (level - 1) * SPAWN_STEP);
}

function maxPests() {
    return 2 + Math.floor((level + 2) / 4);
}

function spawnPoints() {
    const pts = [
        { x: TILE_W / 2, floor: CART_FLOOR },
        { x: CANVAS_W - TILE_W / 2, floor: CART_FLOOR },
    ];
    if (level >= 3) {
        pts.push({ x: TILE_W / 2, floor: 0 }, { x: CANVAS_W - TILE_W / 2, floor: 0 });
    }
    return pts;
}

// ---------------------------------------------------------------------------
// Setup / flow
// ---------------------------------------------------------------------------

function loadRestY(floor, count) {
    return FLOOR_Y[floor] - LOAD_THICK / 2 - (floor === CART_FLOOR ? count * LOAD_THICK : 0);
}

function resetLoads() {
    loads.length = 0;
    carts.length = 0;
    for (let s = 0; s < STACK_COUNT; s++) {
        carts.push({ count: 0 });
        KINDS.forEach((kind, f) => {
            loads.push({
                stack: s,
                kind,
                floor: f,
                left: STACK_LEFT[s],
                right: STACK_LEFT[s] + LOAD_W,
                y: loadRestY(f, 0),
                steps: [false, false, false, false],
                falling: false,
                stored: false,
                chain: 1,
                targetFloor: f,
            });
        });
    }
}

function resetSteward() {
    placeSteward(ladderX(year().start), START_FLOOR);
    steward.facing = 1;
    refreshDir();
}

// Also a test seam: put the steward somewhere without having to walk there.
function placeSteward(x, floor) {
    steward.x = clamp(x, STEWARD_HW, CANVAS_W - STEWARD_HW);
    steward.floor = floor;
    steward.y = FLOOR_Y[floor];
    steward.mode = 'floor';
    steward.ladder = null;
    steward.ride = null;
    steward.dir.x = 0;
    steward.dir.y = 0;
}

function startGame(from = picked) {
    bankBest();
    score = 0;
    lives = START_LIVES;
    picked = from;
    spawnIndex = 0;
    beginYear(from);
    hideOverlay();
}

function beginYear(n) {
    loadYear(n);
    chaff = CHAFF_START;
    spawnTimer = FIRST_SPAWN;
    state = 'running';
    updateHud();
}

function nextLevel() {
    bankBest();
    if (level >= YEARS.length) {
        winGame();
        return;
    }
    unlock(level + 1);
    lives = Math.max(lives, Math.min(MAX_LIVES, lives + 1));
    beginYear(level + 1);
}

function respawn() {
    pests.length = 0;
    clouds.length = 0;
    for (const load of loads) {
        if (!load.stored && !load.falling) load.steps.fill(false);
    }
    resetSteward();
    spawnTimer = spawnInterval();
    state = 'running';
    updateHud();
}

function gameOver() {
    endRun('over');
    showOverlay('GAME OVER', `Score ${score} · Year ${level}`, 'Press Space to play again');
}

function winGame() {
    endRun('won');
    showOverlay('THE LAND IS FED', `Score ${score} · all fourteen years`, '“Thou hast saved our lives.” Genesis 47:25');
}

function endRun(how) {
    bankBest();
    state = how;
    resultAt = performance.now();
    picked = clamp(level, 1, unlocked);
    updateHud();
}

function togglePause() {
    if (state === 'paused') {
        state = pausedFrom;
        hideOverlay();
    } else if (state === 'running' || state === 'dying' || state === 'levelclear') {
        pausedFrom = state;
        state = 'paused';
        showOverlay('PAUSED', `Score ${score} · Year ${level}`, 'Press P to resume');
    }
}

function readNumber(key) {
    try { return parseInt(localStorage.getItem(key) || '0', 10) || 0; } catch (e) { return 0; }
}

function writeNumber(key, n) {
    try { localStorage.setItem(key, String(n)); } catch (e) { /* storage may be blocked */ }
}

function bankBest() {
    if (score <= best) return;
    best = score;
    writeNumber(BEST_KEY, best);
}

function unlock(n) {
    if (n <= unlocked) return;
    unlocked = n;
    writeNumber(YEAR_KEY, n);
}

// ---------------------------------------------------------------------------
// Steward
// ---------------------------------------------------------------------------

function updateSteward(dt) {
    if (steward.mode === 'riding') return; // carried by a load
    const { x: dx, y: dy } = steward.dir;
    // With a side key and an up/down key both held, the later one wins as soon
    // as it can be obeyed, so a turn can be asked for ahead of time.
    const wantsLadder = dy !== 0 && (dx === 0 || steward.lastAxis === 'y');

    if (steward.mode === 'floor') {
        const l = wantsLadder ? findLadderNear(steward.x, steward.floor, dy) : null;
        if (!l) {
            steward.x = clamp(steward.x + dx * STEWARD_SPEED * dt, STEWARD_HW, CANVAS_W - STEWARD_HW);
            steward.y = FLOOR_Y[steward.floor];
            return;
        }
        steward.mode = 'ladder';
        steward.ladder = l;
        steward.x = ladderX(l.col);
    }
    climb(dx, dy, wantsLadder, dt);
}

function stepOff(f) {
    steward.y = FLOOR_Y[f];
    steward.floor = f;
    steward.mode = 'floor';
}

function climb(dx, dy, wantsLadder, dt) {
    let dir = dy;
    if (dy === 0) {
        const f = nearestFloorIndex(steward.y);
        const gap = FLOOR_Y[f] - steward.y;
        if (Math.abs(gap) <= (dx !== 0 ? STEP_OFF : SNAP_EPS)) { stepOff(f); return; }
        if (dx === 0) return;       // hang on
        dir = Math.sign(gap);       // a side key alone: carry on to the nearest floor
    } else if (dx !== 0 && !wantsLadder) {
        const f = nextFloorIndex(steward.y, dy);
        if (f !== -1 && Math.abs(FLOOR_Y[f] - steward.y) <= STEP_OFF) { stepOff(f); return; }
    }

    let remaining = CLIMB_SPEED * dt;
    while (remaining > 0) {
        const f = nextFloorIndex(steward.y, dir);
        if (f === -1) { stepOff(nearestFloorIndex(steward.y)); return; }
        const dist = Math.abs(FLOOR_Y[f] - steward.y);
        if (remaining < dist - 1e-9) {
            steward.y += dir * remaining;
            return;
        }
        steward.y = FLOOR_Y[f];
        steward.floor = f;
        remaining -= dist;
        if (!ladderSpans(steward.ladder, f, dir)) { steward.mode = 'floor'; return; }
    }
}

// ---------------------------------------------------------------------------
// Loads
// ---------------------------------------------------------------------------

function startFall(load, chain, allowRide) {
    load.falling = true;
    load.chain = chain;
    load.steps.fill(false);
    load.targetFloor = load.floor + 1;
    if (allowRide) {
        steward.mode = 'riding';
        steward.ride = load;
        steward.dir.x = 0;
        steward.dir.y = 0;
    }
}

function releaseRider(load) {
    if (steward.ride !== load) return;
    placeSteward(steward.x, load.floor);
    refreshDir();
}

function shooPestsUnder(load) {
    for (const e of pests) {
        if (e.state === 'shooed') continue;
        if (e.x < load.left - PEST_HW || e.x > load.right + PEST_HW) continue;
        if (Math.abs(e.y - load.y) > 20) continue;
        e.state = 'shooed';
        e.shooTimer = SHOO_LINGER;
        award(SHOO_POINTS * load.chain, e.x, e.y - PEST_H);
    }
}

function award(points, x, y) {
    score += points;
    popups.push({ text: '+' + points, x: clamp(x, 24, CANVAS_W - 24), y, life: 0.9 });
}

function tripLoads() {
    if (steward.mode !== 'floor') return;
    for (const load of loads) {
        if (load.stored || load.falling || load.floor !== steward.floor) continue;
        const idx = Math.floor((steward.x - load.left) / TILE_W);
        if (idx < 0 || idx >= LOAD_TILES || load.steps[idx]) continue;
        load.steps[idx] = true;
        if (load.steps.every(Boolean)) startFall(load, 1, true);
    }
}

function land(load) {
    load.falling = false;
    award(DROP_POINTS * load.chain, (load.left + load.right) / 2, load.y - 12);
    shooPestsUnder(load);
    releaseRider(load);
}

function advanceFall(load, dt) {
    load.y += FALL_SPEED * dt;
    shooPestsUnder(load);

    while (load.falling && load.y >= loadRestY(load.targetFloor, carts[load.stack].count)) {
        load.y = loadRestY(load.targetFloor, carts[load.stack].count);
        load.floor = load.targetFloor;

        if (load.floor === CART_FLOOR) {
            load.stored = true;
            carts[load.stack].count++;
            land(load);
            countStored();
            break;
        }
        const below = loads.find((o) =>
            o !== load && o.stack === load.stack && !o.stored && !o.falling && o.floor === load.floor);
        if (!below) { land(load); break; }
        // Knock the resting load on, and follow it down one floor more.
        load.chain++;
        startFall(below, load.chain, false);
        load.targetFloor = load.floor + 1;
    }

    if (steward.ride === load) steward.y = load.y - LOAD_THICK / 2;
}

function updateLoads(dt) {
    tripLoads();
    for (const load of loads) {
        if (load.falling) advanceFall(load, dt);
    }
}

function loadsStored() {
    return loads.filter((i) => i.stored).length;
}

// Test seam: put every load straight onto its cart without scoring, so the
// year-flow specs do not have to play a whole year.
function storeEverythingForTest() {
    carts.forEach((c) => { c.count = 0; });
    for (const load of loads) {
        load.falling = false;
        load.stored = true;
        load.floor = CART_FLOOR;
        load.steps.fill(false);
    }
    for (const load of [...loads].reverse()) load.y = loadRestY(CART_FLOOR, carts[load.stack].count++);
    if (steward.mode === 'riding') placeSteward(steward.x, steward.floor);
}

// ---------------------------------------------------------------------------
// Gift basket
// ---------------------------------------------------------------------------

function countStored() {
    storedCount++;
    if (storedCount % GIFT_EVERY || storedCount >= loads.length) return;
    // Beside a ladder on one of the middle floors, a short walk away.
    const spots = [];
    for (let f = 1; f < CART_FLOOR; f++) {
        for (const l of LADDERS) {
            if (f < l.from || f > l.to) continue;
            const x = ladderX(l.col);
            if (Math.hypot(x - steward.x, FLOOR_Y[f] - steward.y) > 120) spots.push({ x, floor: f });
        }
    }
    gift = { ...spots[(giftIndex++ * 5) % spots.length], life: GIFT_LIFE };
}

function updateGift(dt) {
    if (!gift) return;
    gift.life -= dt;
    if (steward.mode !== 'riding' && Math.abs(steward.x - gift.x) < 18 && Math.abs(steward.y - FLOOR_Y[gift.floor]) < 18) {
        award(GIFT_POINTS, gift.x, FLOOR_Y[gift.floor] - 30);
        chaff = Math.min(CHAFF_MAX, chaff + 1);
        gift = null;
    } else if (gift.life <= 0) {
        gift = null;
    }
}

// ---------------------------------------------------------------------------
// Pests
// ---------------------------------------------------------------------------

function spawnPest(type, x, floor) {
    const e = {
        type,
        x,
        y: FLOOR_Y[floor],
        floor,
        mode: 'floor',
        dir: { x: 0, y: 0 },
        face: x < CANVAS_W / 2 ? 1 : -1,
        state: 'active',        // 'active' | 'stunned' | 'shooed'
        arriving: 0,
        stunTimer: 0,
        shooTimer: 0,
        targetFloor: floor,
        wobble: pests.length * 0.7,
        frozen: false,          // test seam: hold a pest still
    };
    pests.push(e);
    return e;
}

function updateSpawning(dt) {
    if (!spawnEnabled) return;
    spawnTimer -= dt;
    if (spawnTimer > 0) return;
    spawnTimer = spawnInterval();
    if (pests.filter((e) => e.state !== 'shooed').length >= maxPests()) return;
    // The next corner in turn, passing over any the steward is standing near.
    const pts = spawnPoints();
    for (let i = 0; i < pts.length; i++) {
        const p = pts[spawnIndex++ % pts.length];
        if (Math.hypot(p.x - steward.x, FLOOR_Y[p.floor] - steward.y) < SPAWN_CLEAR) continue;
        const kinds = year().pests;
        spawnPest(kinds[kindIndex++ % kinds.length], p.x, p.floor).arriving = ARRIVE_TIME;
        return;
    }
}

function updatePest(e, dt) {
    if (e.state === 'shooed') { e.shooTimer -= dt; return; }
    if (e.state === 'stunned') {
        e.stunTimer -= dt;
        e.wobble += dt * 6;
        if (e.stunTimer <= 0) e.state = 'active';
        return;
    }
    if (e.frozen) return;
    e.wobble += dt * 6;
    if (e.arriving > 0) { e.arriving -= dt; return; }

    if (e.mode === 'ladder') {
        e.y += e.dir.y * pestPace(e.type, true) * dt;
        if ((FLOOR_Y[e.targetFloor] - e.y) * e.dir.y <= 0) {
            e.y = FLOOR_Y[e.targetFloor];
            e.floor = e.targetFloor;
            e.mode = 'floor';
            e.dir.y = 0;
        }
        return;
    }

    // On a floor: straight for the steward if level with them, otherwise for a
    // ladder that leads their way. Going by height, not by the last floor they
    // stood on, means a steward hanging on a ladder is still pursued.
    const dy = steward.y - e.y;
    const need = Math.abs(dy) < 12 ? 0 : Math.sign(dy);
    let goal = steward.x;
    if (need !== 0) {
        const theirs = steward.mode === 'ladder' && ladderSpans(steward.ladder, e.floor, need) &&
            (FLOOR_Y[e.floor + need] - steward.y) * need >= 0;
        const l = theirs ? steward.ladder : nearestLadder(e.x, e.floor, need);
        goal = ladderX(l.col);
    }
    const reach = pestPace(e.type, false) * dt;
    const gap = goal - e.x;
    if (Math.abs(gap) > 1) e.face = Math.sign(gap);
    if (Math.abs(gap) > reach) {
        e.x += Math.sign(gap) * reach;
        return;
    }
    e.x = goal;
    if (need !== 0) {
        e.mode = 'ladder';
        e.dir.y = need;
        e.targetFloor = e.floor + need;
    }
}

function updatePests(dt) {
    for (const e of pests) updatePest(e, dt);
    for (let i = pests.length - 1; i >= 0; i--) {
        if (pests[i].state === 'shooed' && pests[i].shooTimer <= 0) pests.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Chaff
// ---------------------------------------------------------------------------

function tossChaff() {
    if (state !== 'running' || steward.mode === 'riding' || chaff <= 0) return;
    chaff--;
    const onLadder = steward.mode === 'ladder';
    // On a ladder the chaff scatters above and below; on a floor, straight ahead.
    const cx = steward.x + (onLadder ? 0 : steward.facing * CLOUD_OFFSET);
    clouds.push({ x: cx, y: steward.y - STEWARD_H / 2, tall: onLadder, life: CLOUD_LIFE });
    for (const e of pests) {
        if (e.state !== 'active') continue;
        if (Math.abs(e.x - cx) > CLOUD_HW + PEST_HW) continue;
        if (Math.abs(e.y - steward.y) > (onLadder ? 52 : 24)) continue;
        e.state = 'stunned';
        e.stunTimer = STUN_TIME;
    }
    updateHud();
}

function fade(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
        list[i].life -= dt;
        if (list[i].life <= 0) list.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function detectHit() {
    if (steward.mode === 'riding') return;
    const hit = pests.some((e) => e.state === 'active' && e.arriving <= 0 &&
        Math.abs(e.x - steward.x) < 15 && Math.abs(e.y - steward.y) < 18);
    if (!hit) return;
    lives--;
    state = 'dying';
    spillTimer = SPILL_PAUSE;
    bankBest();
}

function checkLevelClear() {
    if (loads.some((l) => !l.stored)) return;
    state = 'levelclear';
    clearTimer = CLEAR_PAUSE;
}

function step(dt) {
    if (state === 'dying') {
        fade(popups, dt);
        spillTimer -= dt;
        if (spillTimer <= 0) {
            if (lives <= 0) gameOver();
            else respawn();
        }
        return;
    }
    if (state === 'levelclear') {
        fade(popups, dt);
        clearTimer -= dt;
        if (clearTimer <= 0) nextLevel();
        return;
    }
    if (state !== 'running') return;

    updateSteward(dt);
    updateLoads(dt);
    updatePests(dt);
    fade(clouds, dt);
    fade(popups, dt);
    updateGift(dt);
    updateSpawning(dt);
    detectHit();
    if (state === 'running') checkLevelClear();
    updateHud();
}

// ---------------------------------------------------------------------------
// Rendering (world coordinates; draw() sets the transform)
// ---------------------------------------------------------------------------

const PLENTY = { sky: ['#3d6d8f', '#d9b777'], wall: '#5a3f2a', brick: '#64472f', beam: '#b98548', beamDark: '#7d5429', ladder: '#d8a865', ground: '#7a5a34' };
const FAMINE = { sky: ['#6b4a3a', '#b0754a'], wall: '#463a34', brick: '#4f423a', beam: '#98805f', beamDark: '#62513b', ladder: '#b59d78', ground: '#6b5a48' };

function box(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
}

function oval(color, x, y, rx, ry, rot = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
}

function drawHouse(look) {
    const sky = ctx.createLinearGradient(0, 0, 0, 70);
    sky.addColorStop(0, look.sky[0]);
    sky.addColorStop(1, look.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // The mud-brick storehouse, open at the front, with a stepped parapet.
    box(look.wall, 0, 28, CANVAS_W, FLOOR_Y[CART_FLOOR] - 28);
    for (let x = 6; x < CANVAS_W; x += 56) box(look.wall, x, 21, 32, 8);
    ctx.fillStyle = look.brick;
    for (let row = 0, y = 32; y < FLOOR_Y[CART_FLOOR] - 6; row++, y += 13) {
        for (let x = (row % 2) * 17 - 17; x < CANVAS_W; x += 34) ctx.fillRect(x + 1, y, 31, 11);
    }
    box(look.ground, 0, FLOOR_Y[CART_FLOOR], CANVAS_W, CANVAS_H - FLOOR_Y[CART_FLOOR]);
    for (let f = 0; f < FLOOR_COUNT; f++) {
        box(look.beam, 0, FLOOR_Y[f], CANVAS_W, BEAM_H);
        box(look.beamDark, 0, FLOOR_Y[f] + BEAM_H - 2, CANVAS_W, 2);
        for (let x = 13; x < CANVAS_W; x += 56) box(look.beamDark, x, FLOOR_Y[f], 1, BEAM_H);
    }
}

function drawLadders(look) {
    for (const l of LADDERS) {
        const cx = ladderX(l.col), top = FLOOR_Y[l.from], bottom = FLOOR_Y[l.to];
        box('rgba(0,0,0,0.25)', cx - 8, top, 16, bottom - top);
        for (let y = top + 7; y < bottom; y += 11) box(look.beam, cx - 8, y, 16, 3);
        box(look.ladder, cx - 10, top - 3, 3, bottom - top + 3);
        box(look.ladder, cx + 7, top - 3, 3, bottom - top + 3);
    }
}

function drawCarts() {
    const y = FLOOR_Y[CART_FLOOR] + BEAM_H;
    for (const left of STACK_LEFT) {
        box('#8a5a2c', left - 5, y, LOAD_W + 10, 9);
        box('#a9743c', left - 5, y, LOAD_W + 10, 3);
        for (const wx of [left + 22, left + LOAD_W - 22]) {
            oval('#4a2f17', wx, y + 17, 13, 13);
            oval('#8a5a2c', wx, y + 17, 9.5, 9.5);
            box('#4a2f17', wx - 1, y + 7, 2, 20);
            box('#4a2f17', wx - 10, y + 16, 20, 2);
        }
    }
}

function drawLoad(load) {
    const T = LOAD_THICK;
    for (let i = 0; i < LOAD_TILES; i++) {
        const x = load.left + i * TILE_W;
        const y = load.y - T / 2 + (load.steps[i] ? 5 : 0);
        if (load.kind === 'sheaf') {
            box('#e3b341', x, y, TILE_W, T);
            for (let k = 0; k < 7; k++) box(k % 2 ? '#c08f27' : '#f3d376', x + 1 + k * 4, y - 2 + (k % 3), 2, T + 1 - (k % 3));
            box('#8a5f1c', x + 11, y, 5, T);
        } else if (load.kind === 'basket') {
            box('#a5662f', x + 1, y, TILE_W - 2, T);
            for (let k = 0; k < 6; k++) box(k % 2 ? '#c98a4b' : '#87501f', x + 2 + k * 4, y + 4 + (k % 2) * 3, 4, 3);
            box('#d7a066', x, y, TILE_W, 3);
            for (let k = 0; k < 4; k++) oval('#7fae46', x + 5 + k * 6, y - 0.5, 3, 2.4);
        } else if (load.kind === 'sack') {
            ctx.fillStyle = '#d9c9a3';
            ctx.beginPath();
            ctx.roundRect(x + 0.5, y, TILE_W - 1, T, 5);
            ctx.fill();
            box('#b7a47a', x + 4, y + T - 4, TILE_W - 8, 2);
            box('#8d5b3a', x + 12, y + 2, 4, 5);
        } else {
            ctx.fillStyle = '#b5563a';
            ctx.beginPath();
            ctx.roundRect(x + 2, y + 1, TILE_W - 4, T - 1, 5);
            ctx.fill();
            box('#d98a63', x + 8, y - 1, TILE_W - 16, 3);
            box('#f0c79a', x + 4, y + 6, TILE_W - 8, 2);
        }
    }
}

// Feet stand on top of a load, not in the middle of it.
function footing(x, floor, mode) {
    if (mode !== 'floor') return 0;
    const load = loads.find((l) => !l.stored && !l.falling && l.floor === floor && x >= l.left && x < l.right);
    if (!load) return 0;
    return load.steps[Math.floor((x - load.left) / TILE_W)] ? LOAD_THICK - 5 : LOAD_THICK;
}

function drawSteward() {
    const { x, mode, facing: f } = steward;
    const y = steward.y - footing(x, steward.floor, mode);
    const moving = state === 'running' && (steward.dir.x !== 0 || (mode === 'ladder' && steward.dir.y !== 0));
    const swing = moving && mode !== 'riding' ? Math.sin((x + steward.y) / 5) * 3 : 0;
    ctx.save();
    ctx.translate(x, y);
    if (state === 'dying') ctx.rotate(-f * 0.35);
    box('#a8703f', -6 + swing, -6, 4, 6);
    box('#a8703f', 2 - swing, -6, 4, 6);
    // linen robe and a blue sash
    ctx.fillStyle = '#f6efdc';
    ctx.beginPath();
    ctx.moveTo(-7, -21); ctx.lineTo(7, -21); ctx.lineTo(10, -4); ctx.lineTo(-10, -4);
    ctx.fill();
    box('#2f6fb0', -8, -14, 16, 3);
    box('#2f6fb0', f * 4 - 1.5, -14, 3, 8);
    // head, striped head-cloth
    oval('#b97f4c', 0, -25, 6, 6);
    ctx.fillStyle = '#2f6fb0';
    ctx.beginPath();
    ctx.arc(0, -26, 7.5, Math.PI, 0);
    ctx.fill();
    box('#2f6fb0', f > 0 ? -7.5 : 3.5, -27, 4, 9);
    box('#f2c94c', -7.5, -28, 15, 2);
    if (mode !== 'ladder') box('#2b1a10', f * 3 - 1, -25, 2, 2.5);
    ctx.restore();
}

function drawPest(e) {
    ctx.save();
    if (e.state === 'shooed') {
        // Off it scampers: a hop up and away, fading.
        const t = 1 - e.shooTimer / SHOO_LINGER;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.translate(e.x - e.face * t * 40, e.y - Math.sin(t * Math.PI) * 26);
        ctx.scale(-e.face, 1);
    } else {
        const bob = e.state === 'stunned' ? Math.sin(e.wobble * 4) * 0.8 : Math.abs(Math.sin(e.wobble)) * 2;
        if (e.arriving > 0) ctx.globalAlpha = 0.35 + 0.35 * Math.sin(e.arriving * 20);
        ctx.translate(e.x, e.y - footing(e.x, e.floor, e.mode) - bob);
        ctx.scale(e.face, 1);
    }
    let headX = 7, headY = -11;
    if (e.type === 'mouse') {
        ctx.strokeStyle = '#d99aa0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-9, -5); ctx.quadraticCurveTo(-17, -4, -15, -13);
        ctx.stroke();
        oval('#9a9aa6', -1, -8, 10, 7.5);
        oval('#9a9aa6', 7, -10, 6, 5);
        oval('#c9a3ab', 3, -16, 4, 4);
        oval('#e08d98', 13, -9, 1.6, 1.6);
        headX = 9;
    } else if (e.type === 'weevil') {
        for (let i = -1; i <= 1; i++) box('#2b1f18', i * 6 - 1, -4, 2, 4);
        oval('#7d4b2a', -1, -10, 11, 8.5);
        box('#5a331a', -2, -18, 2, 16);
        oval('#4d2c17', 9, -9, 5, 5);
        box('#4d2c17', 12, -7, 5, 2);
        headX = 10;
    } else if (e.type === 'goat') {
        for (const lx of [-9, -4, 3, 7]) box('#cfc6b4', lx, -7, 3, 7);
        oval('#ece4d3', -1, -12, 11, 7);
        oval('#ece4d3', 9, -17, 5, 5);
        box('#8f7f68', 6, -26, 2, 6);
        box('#8f7f68', 10, -26, 2, 6);
        box('#b8ab95', 10, -13, 2, 5);
        headX = 10; headY = -18;
    } else {
        const flap = e.state === 'stunned' ? 0 : Math.sin(e.wobble * 2.5) * 5;
        oval('#26283a', 0, -10, 10, 7);
        oval('#3c4060', -3, -12 - flap / 2, 8, 4.5, 0.3 - flap / 14);
        oval('#26283a', 8, -16, 5.5, 5);
        ctx.fillStyle = '#e6a532';
        ctx.beginPath();
        ctx.moveTo(12, -18); ctx.lineTo(18, -15); ctx.lineTo(12, -13);
        ctx.fill();
        box('#e6a532', -2, -4, 2, 4);
        box('#e6a532', 3, -4, 2, 4);
        headX = 9; headY = -17;
    }
    oval('#fff', headX, headY, 2.4, 2.4);
    if (e.state === 'stunned') box('#222', headX - 2, headY - 0.5, 4, 1.2);
    else oval('#222', headX + 0.8, headY, 1.2, 1.2);
    ctx.restore();
    if (e.state === 'stunned') {
        // The stars go out one by one as the sneezing passes.
        const n = Math.ceil((e.stunTimer / STUN_TIME) * 4);
        for (let i = 0; i < n; i++) {
            const a = e.wobble + (i * Math.PI) / 2;
            box('#ffe08a', e.x + Math.cos(a) * 14 - 1.5, e.y - PEST_H - 14 + Math.sin(a) * 4, 3, 3);
        }
    }
}

function drawClouds() {
    for (const c of clouds) {
        ctx.fillStyle = `rgba(250, 226, 150, ${0.9 * Math.max(0, c.life / CLOUD_LIFE)})`;
        for (let i = 0; i < 18; i++) {
            const a = i * 2.4 + c.life * 6;
            const r = 5 + (i % 5) * 5;
            ctx.fillRect(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * (c.tall ? 1.7 : 0.7), 4, 2);
        }
    }
}

function drawGift() {
    if (!gift || (gift.life < 3 && Math.floor(gift.life * 6) % 2)) return;
    const x = gift.x, y = FLOOR_Y[gift.floor];
    ctx.strokeStyle = '#e0b070';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 10, 8, Math.PI, 0);
    ctx.stroke();
    for (let i = -1; i <= 1; i++) oval(i ? '#7a3f78' : '#d9583f', x + i * 5, y - 11, 4, 4);
    box('#b06f35', x - 10, y - 10, 20, 10);
    box('#d7a066', x - 11, y - 10, 22, 3);
}

function text(str, x, y, size, color, align = 'center') {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
}

function drawBanner(title, sub) {
    box('rgba(20, 12, 6, 0.78)', 0, CANVAS_H / 2 - 44, CANVAS_W, 84);
    text(title, CANVAS_W / 2, CANVAS_H / 2, 30, '#f5c451');
    text(sub, CANVAS_W / 2, CANVAS_H / 2 + 26, 17, '#f6ecd9');
}

function draw() {
    ctx.setTransform(canvas.width / CANVAS_W, 0, 0, canvas.height / CANVAS_H, 0, 0);
    const y = year();
    const look = y.lean ? FAMINE : PLENTY;

    drawHouse(look);
    drawLadders(look);
    drawCarts();
    for (const load of loads) drawLoad(load);
    drawGift();
    for (const e of pests) drawPest(e);
    drawSteward();
    drawClouds();
    for (const p of popups) {
        ctx.globalAlpha = Math.min(1, p.life * 2);
        text(p.text, p.x, p.y - (0.9 - p.life) * 24, 15, '#fff3c4');
        ctx.globalAlpha = 1;
    }
    text(`${y.lean ? 'Famine' : 'Plenty'} · ${y.name}`, 12, CANVAS_H - 12, 15, '#f6ecd9', 'left');
    text(`${loadsStored()} of ${loads.length} ${y.lean ? 'sent out' : 'stored'}`, CANVAS_W - 12, CANVAS_H - 12, 15, '#f6ecd9', 'right');

    if (state === 'dying') drawBanner('OH, WHAT A SPILL!', lives === 1 ? '1 life left' : `${lives} lives left`);
    if (state === 'levelclear') drawBanner(y.lean ? 'THE HUNGRY ARE FED' : 'SAFELY STORED', `Year ${level} is done`);
}

// ---------------------------------------------------------------------------
// HUD / overlay
// ---------------------------------------------------------------------------

function setText(el, value) {
    if (el.textContent !== value) el.textContent = value;
}

function updateHud() {
    setText(scoreEl, String(score));
    setText(levelEl, String(level));
    setText(livesEl, String(Math.max(0, lives)));
    setText(chaffEl, String(chaff));
    setText(bestEl, String(best));
}

function showOverlay(title, scoreText, sub) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    overlay.classList.add('visible');
    const choosing = state !== 'paused';
    btnStart.textContent = choosing ? 'Start' : 'Resume';
    picker.hidden = !choosing;
    if (choosing) showPick();
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

function showPick() {
    const y = YEARS[picked - 1];
    pickName.textContent = `Year ${picked} · ${y.name}`;
    pickNote.textContent = `${y.lean ? 'Famine' : 'Plenty'} · ${y.verse}`;
    btnPrev.disabled = picked <= 1;
    btnNext.disabled = picked >= unlocked;
}

function choosing() { return state === 'idle' || state === 'over' || state === 'won'; }

function pick(delta) {
    if (!choosing()) return;
    picked = clamp(picked + delta, 1, unlocked);
    showPick();
    if (state === 'idle') { loadYear(picked); updateHud(); } // show its lofts behind the title
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const heldKeys = new Set();
const MOVES = {
    arrowleft: [-1, 0], a: [-1, 0],
    arrowright: [1, 0], d: [1, 0],
    arrowup: [0, -1], w: [0, -1],
    arrowdown: [0, 1], s: [0, 1],
};

function refreshDir() {
    let dx = 0, dy = 0;
    for (const k of heldKeys) { dx += MOVES[k][0]; dy += MOVES[k][1]; }
    steward.dir.x = Math.sign(dx);
    steward.dir.y = Math.sign(dy);
    if (dx !== 0) steward.facing = Math.sign(dx);
}

function resultSettled() { return performance.now() - resultAt > RESULT_GRACE_MS; }

window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
    // Lower case, so that Shift or Caps Lock cannot leave a letter stuck.
    const key = e.key.toLowerCase();

    if (key === 'p' || key === 'escape') {
        if (!e.repeat) togglePause();
        return;
    }
    if (key === ' ' || key === 'enter') {
        if (e.target.tagName === 'BUTTON') return; // the button's own click does the work
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'paused') togglePause();
        else if (choosing()) { if (resultSettled()) startGame(); }
        else if (key === ' ') tossChaff();
        return;
    }
    const move = MOVES[key];
    if (!move) return;
    e.preventDefault();
    if (choosing() && !e.repeat && move[0] && resultSettled()) pick(move[0]);
    if (heldKeys.has(key)) return;
    heldKeys.add(key);
    steward.lastAxis = move[0] ? 'x' : 'y';
    if (steward.mode !== 'riding') refreshDir();
});

window.addEventListener('keyup', (e) => {
    if (heldKeys.delete(e.key.toLowerCase()) && steward.mode !== 'riding') refreshDir();
});

function letGo() {
    heldKeys.clear();
    refreshDir();
    if (state !== 'paused') togglePause();
}
window.addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
window.addEventListener('pagehide', bankBest);

// After a mouse click the button gives up the focus, so Space starts the game
// rather than pressing the same button again.
function onClick(btn, fn) {
    btn.addEventListener('click', (e) => {
        fn();
        if (e.detail > 0) btn.blur();
    });
}
onClick(btnStart, () => { if (state === 'paused') togglePause(); else startGame(); });
onClick(btnPrev, () => pick(-1));
onClick(btnNext, () => pick(1));

// ---------------------------------------------------------------------------
// Fit the board to the window
// ---------------------------------------------------------------------------

const MAX_VIEW_W = 1120;
const MIN_VIEW_W = 200;

function fitBoard() {
    const bar = document.getElementById('tc-bar');
    const wide = window.innerWidth > window.innerHeight;
    let sideW = 0, below = 0;
    if (bar) {
        if (wide) {
            const l = bar.querySelector('.tc-left').getBoundingClientRect();
            const r = bar.querySelector('.tc-right').getBoundingClientRect();
            sideW = Math.max(l.right, window.innerWidth - r.left) + 6;
        } else {
            below = bar.getBoundingClientRect().height;
        }
    }
    document.body.style.paddingBottom = below ? Math.ceil(below) + 'px' : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    // The heading wraps differently at different widths, so its height depends
    // on the answer: settle in a few passes, only ever shrinking.
    let w = MAX_VIEW_W;
    for (let pass = 0; pass < 4; pass++) {
        const chromeW = gameEl.offsetWidth - boardWrap.offsetWidth;
        const chromeH = gameEl.offsetHeight - boardWrap.offsetHeight;
        const fits = Math.min(w, roomW - chromeW, window.innerWidth - 2 * sideW, (roomH - chromeH) * CANVAS_W / CANVAS_H);
        w = Math.max(MIN_VIEW_W, Math.floor(fits));
        boardWrap.style.width = w + 'px';
        boardWrap.style.height = Math.floor(w * CANVAS_H / CANVAS_W) + 'px';
    }
    boardWrap.style.setProperty('--view-w', w + 'px');

    // Back the canvas with real device pixels so it stays sharp.
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * dpr * CANVAS_H / CANVAS_W);
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and refit when it changes.
let fitKey = '';
function maybeFit() {
    const bar = document.getElementById('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

let lastTime = 0;

function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    step(dt);
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

best = Math.max(0, readNumber(BEST_KEY));
unlocked = clamp(readNumber(YEAR_KEY), 1, YEARS.length);
picked = unlocked;
loadYear(picked);
updateHud();
showOverlay("JOSEPH'S STOREHOUSE", 'Walk across the loads to drop them to the carts', 'Press Space or click Start to play');
requestAnimationFrame(frame);
