// Vineyard Keeper: the rules. Everything here is state and arithmetic, in cells
// and milliseconds; draw.js shows it and ui.js drives it.

const COLS = 25;
const ROWS = 30;
const BAND_TOP = 24;       // the keeper stays in the rows from here down

const RIPE = 4;            // pebbles it takes to bring a cluster down
const PEBBLE_SPEED = 0.05; // cells a ms
const FLICK_GAP = 200;     // ms between pebbles, however near they land
const STEP_MS = 50;        // the keeper, for one cell
const FIRST_STEP_MS = 110; // the first of a press takes longer, so a tap is one cell

const HOP_TOP = BAND_TOP - 4; // as high as a grasshopper goes
const HOPPER_VX = 0.0045;
const HOPPER_VY = 0.007;
const SNAIL_SPEED = 0.003;
const SNAIL_ROWS = [4, 18];
const MAX_HOPPERS = 4;     // in one vineyard, so that waiting for them does not pay
const MAX_SNAILS = 2;

const REACH = 0.6;         // how near, in cells, a pebble has to come
const TOUCH = 0.7;         // and a pest to the keeper

const SEGMENT_POINTS = 10;
const HOPPER_POINTS = 50;
const SNAIL_POINTS = 100;
const JAR_POINTS = 50;
const FIELD_POINTS = 100;  // times the vineyard's number
const GRAPE_POINTS = 5;    // a good cluster still on the vine
const LIFE_POINTS = 500;   // a life left after the last vineyard

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;
const SAFE_MS = 1500;      // after losing a life
const EFFECT_MS = 900;

const TICK = 10; // the longest single step: a pebble goes half a cell in one

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const near = (a, b, reach) => Math.abs(a.x - b.x) < reach && Math.abs(a.y - b.y) < reach;
const inside = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;

let state = 'idle'; // idle, running, paused, cleared, over
let won = false;
let level = 1;
let score = 0;
let lives = START_LIVES;
let best = loadBest();
let reached = loadReached();

let grapes, spoiled;               // [row][column]: pebbles left to bring it down; whether a snail has been
let trains, crawl;                 // the caterpillars, and ms since they last moved
let total, sent;                   // segments at the start, and sent off since
let keeper, pebble, hopper, snail, jar, effects;
let hopperTimer, snailTimer, hoppersLeft, snailsLeft, safe, asked, flickWait;

const keys = { left: false, right: false, up: false, down: false, fire: false };
let tap = null; // a direction pressed since the keeper last moved, however briefly
let aim = null; // the cell a finger or the mouse wants the keeper in, or null

const field = () => FIELDS[level - 1];
const goodGrapes = () => grapes.reduce((n, row, y) => n + row.filter((g, x) => g && !spoiled[y][x]).length, 0);

// ---------------------------------------------------------------------------
// Setting up
// ---------------------------------------------------------------------------

const grid = (at) => Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (__, x) => at(x, y)));

/** A caterpillar waiting outside the top row, head first. dir is 1 from the left, -1 from the right. */
function newTrain(length, dir) {
    const segs = Array.from({ length }, (_, i) => {
        const x = dir > 0 ? -1 - i : COLS + i;
        return { x, y: 0, px: x, py: 0, dir };
    });
    return { segs, vdir: 1, rush: false };
}

function placeKeeper() {
    const x = (COLS - 1) / 2;
    keeper = { x, y: ROWS - 2, px: x, py: ROWS - 2, wait: 0, stepMs: STEP_MS, moving: false };
}

function loadField(n) {
    level = n;
    const { planted, caterpillars, hopperEvery, snailEvery } = field();
    grapes = grid((x, y) => (y >= PLANT_TOP && y <= PLANT_END && planted(x, y) ? RIPE : 0));
    spoiled = grid(() => false);
    trains = caterpillars.map((length, i) => newTrain(length, i % 2 ? -1 : 1));
    total = caterpillars.reduce((a, b) => a + b);
    sent = crawl = safe = flickWait = 0;
    placeKeeper();
    pebble = hopper = snail = jar = tap = null;
    effects = [];
    hopperTimer = hopperEvery;
    snailTimer = snailEvery;
    hoppersLeft = hopperEvery ? MAX_HOPPERS : 0;
    snailsLeft = snailEvery ? MAX_SNAILS : 0;
    asked = false;
}

function run() {
    state = 'running';
    updateHud();
    hideOverlay();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    loadField(n);
    run();
}

function nextField() {
    if (state !== 'cleared') return;
    loadField(level + 1);
    run();
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state === 'paused') run();
}

function keepBest() {
    best = Math.max(best, loadBest()); // another tab may have done better
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function clearField() {
    score += FIELD_POINTS * level + GRAPE_POINTS * goodGrapes();
    if (level === FIELDS.length) {
        won = true;
        score += LIFE_POINTS * lives;
        endGame();
        return;
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives = Math.min(MAX_LIVES, lives + 1);
    reached = Math.max(reached, loadReached());
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    state = 'cleared';
    keepBest();
    updateHud();
    showScreen('cleared');
}

/** The keeper starts again from the middle, and what is left of the caterpillars, as one, from the top. */
function loseLife() {
    lives--;
    if (lives <= 0) {
        endGame();
        return;
    }
    safe = SAFE_MS;
    pebble = hopper = null;
    asked = false;
    placeKeeper();
    trains = [newTrain(trains.reduce((n, t) => n + t.segs.length, 0), 1)];
    crawl = 0;
}

// ---------------------------------------------------------------------------
// The keeper and the pebble
// ---------------------------------------------------------------------------

/** Where something that goes from cell to cell is just now, part way between two. */
function between(o, part) {
    return { x: o.px + (o.x - o.px) * part, y: o.py + (o.y - o.py) * part };
}
const glide = (seg) => between(seg, clamp(crawl / field().pace, 0, 1));
const keeperAt = () => between(keeper, clamp(1 - keeper.wait / keeper.stepMs, 0, 1));

/** Presses or lets go of a direction: 'left', 'right', 'up' or 'down'. */
function holdWay(way, on) {
    if (on && !keys[way] && state === 'running') tap = { ...tap, [way]: true };
    keys[way] = on;
}

function wantedStep() {
    const on = (way) => Number(keys[way] || !!(tap && tap[way]));
    const dx = on('right') - on('left');
    const dy = on('down') - on('up');
    if (dx || dy || !aim) return [dx, dy];
    return [Math.sign(aim.x - keeper.x), Math.sign(aim.y - keeper.y)];
}

function tickKeeper(dt) {
    keeper.wait -= dt;
    if (keeper.wait > 0) return;
    const [dx, dy] = wantedStep();
    tap = null;
    const x = clamp(keeper.x + dx, 0, COLS - 1);
    const y = clamp(keeper.y + dy, BAND_TOP, ROWS - 1);
    const moves = x !== keeper.x || y !== keeper.y;
    Object.assign(keeper, { px: keeper.x, py: keeper.y, x, y });
    keeper.stepMs = keeper.moving || aim ? STEP_MS : FIRST_STEP_MS;
    keeper.wait = moves ? keeper.stepMs : 0;
    keeper.moving = moves;
}

/**
 * Holds or lets go of the flick. A tap while a pebble is in the air is
 * remembered until it has gone, so tapping fast is as good as holding.
 */
function holdFire(on) {
    if (on && !keys.fire) asked = true;
    keys.fire = on;
    flickIfReady();
}

function flickIfReady() {
    if (state !== 'running' || pebble || flickWait > 0 || !(asked || keys.fire)) return;
    pebble = { x: keeper.x, y: keeper.y, from: keeper.y };
    asked = false;
    flickWait = FLICK_GAP;
}

/** Whatever the pebble has reached: a caterpillar, a visitor, then a cluster. */
function checkPebble() {
    if (!pebble) return;
    for (const train of trains) {
        const i = train.segs.findIndex((s) => near(glide(s), pebble, REACH));
        if (i < 0) continue;
        pebble = null;
        score += SEGMENT_POINTS;
        sendOff(train, i);
        return;
    }
    if (hopper && near(hopper, pebble, REACH + 0.2)) {
        score += HOPPER_POINTS;
        addEffect(hopper, `+${HOPPER_POINTS}`);
        pebble = hopper = null;
        return;
    }
    if (snail && near(snail, pebble, REACH + 0.1)) {
        score += SNAIL_POINTS;
        addEffect(snail, `+${SNAIL_POINTS}`);
        pebble = snail = null;
        return;
    }
    const row = Math.round(pebble.y);
    if (row >= pebble.from || row < 0 || !grapes[row][pebble.x]) return; // not the cluster the keeper stands in
    grapes[row][pebble.x]--;
    if (!grapes[row][pebble.x]) {
        spoiled[row][pebble.x] = false;
        score++;
    }
    pebble = null;
}

function tickPebble(dt) {
    flickWait -= dt;
    if (pebble) {
        pebble.y -= PEBBLE_SPEED * dt;
        if (pebble.y < -0.5) pebble = null;
        checkPebble();
    }
    flickIfReady();
}

const addEffect = ({ x, y }, text = '') => effects.push({ x, y, text, age: 0 });

// ---------------------------------------------------------------------------
// The caterpillars
// ---------------------------------------------------------------------------

/** Sends one segment off. A cluster grows where it was, and what was behind it goes its own way. */
function sendOff(train, i) {
    const [seg] = train.segs.splice(i, 1);
    const behind = train.segs.splice(i);
    if (behind.length) trains.push({ segs: behind, vdir: train.vdir, rush: false });
    trains = trains.filter((t) => t.segs.length);
    addEffect(glide(seg));
    if (inside(seg.x, seg.y) && seg.y > 0) {
        grapes[seg.y][seg.x] = RIPE;
        spoiled[seg.y][seg.x] = false;
    }
    sent++;
    if (sent === Math.ceil(total / 2)) jar = { x: keeper.x < COLS / 2 ? COLS - 5 : 4, y: ROWS - 2 };
}

function eat(x, y) {
    if (!inside(x, y)) return;
    grapes[y][x] = 0;
    spoiled[y][x] = false;
}

/** One cell on for a caterpillar: along its row, or up or down one if something is in the way. */
function crawlTrain(train) {
    const { segs } = train;
    const head = segs[0];
    let { x, y, dir } = head;
    if (train.rush && y >= BAND_TOP) train.rush = false;
    if (train.rush) {
        y++;
        eat(x, y);
    } else {
        const nx = x + dir;
        const wall = dir > 0 ? nx >= COLS : nx < 0;
        const cluster = inside(nx, y) && grapes[y][nx] > 0;
        if (!wall && !cluster) {
            x = nx;
        } else {
            train.rush = cluster && spoiled[y][nx] && y < BAND_TOP;
            if (y === ROWS - 1) train.vdir = -1;
            else if (y <= BAND_TOP) train.vdir = 1; // it goes back up no further than the band
            y += train.vdir;
            dir = -dir;
            eat(x, y);
        }
    }
    for (let i = segs.length - 1; i > 0; i--) {
        const to = segs[i - 1];
        Object.assign(segs[i], { px: segs[i].x, py: segs[i].y, x: to.x, y: to.y, dir: to.dir });
    }
    Object.assign(head, { px: head.x, py: head.y, x, y, dir });
}

function tickTrains(dt) {
    crawl += dt;
    if (crawl < field().pace) return;
    crawl -= field().pace;
    trains.forEach(crawlTrain);
}

// ---------------------------------------------------------------------------
// Visitors, and the water jar
// ---------------------------------------------------------------------------

function tickHopper(dt) {
    if (!hopper) {
        if (!hoppersLeft) return;
        hopperTimer -= dt;
        if (hopperTimer > 0) return;
        hopperTimer = field().hopperEvery;
        hoppersLeft--;
        const side = keeper.x < COLS / 2 ? 1 : -1; // from the side the keeper is not on
        hopper = { x: side > 0 ? COLS : -1, y: HOP_TOP, vx: -side * HOPPER_VX, vy: HOPPER_VY };
        return;
    }
    hopper.x += hopper.vx * dt;
    hopper.y += hopper.vy * dt;
    if (hopper.y > ROWS - 1 || hopper.y < HOP_TOP) {
        hopper.y = clamp(hopper.y, HOP_TOP, ROWS - 1);
        hopper.vy = -hopper.vy;
    }
    eat(Math.round(hopper.x), Math.round(hopper.y));
    if (hopper.x < -1.5 || hopper.x > COLS + 0.5) hopper = null;
}

/** The row with the most good clusters, of those a snail goes along. */
function snailRow() {
    const good = (y) => grapes[y].filter((g, x) => g && !spoiled[y][x]).length;
    let row = SNAIL_ROWS[0];
    for (let y = row + 1; y <= SNAIL_ROWS[1]; y++) if (good(y) > good(row)) row = y;
    return row;
}

function tickSnail(dt) {
    if (!snail) {
        if (!snailsLeft) return;
        snailTimer -= dt;
        if (snailTimer > 0) return;
        snailTimer = field().snailEvery;
        const fromLeft = snailsLeft % 2 === 0;
        snailsLeft--;
        snail = { x: fromLeft ? -1 : COLS, y: snailRow(), vx: fromLeft ? SNAIL_SPEED : -SNAIL_SPEED };
        return;
    }
    snail.x += snail.vx * dt;
    const x = Math.round(snail.x);
    if (inside(x, snail.y) && grapes[snail.y][x]) spoiled[snail.y][x] = true;
    if (snail.x < -1.5 || snail.x > COLS + 0.5) snail = null;
}

/** Watering: every cluster still on the vine is good and whole again. */
function takeJar() {
    addEffect(jar, `+${JAR_POINTS}`);
    jar = null;
    score += JAR_POINTS;
    grapes = grid((x, y) => (grapes[y][x] ? RIPE : 0));
    spoiled = grid(() => false);
}

// ---------------------------------------------------------------------------
// A step
// ---------------------------------------------------------------------------

function checkKeeper() {
    const at = keeperAt();
    if (jar && near(jar, at, TOUCH)) takeJar();
    if (safe > 0) return;
    const caught = trains.some((t) => t.segs.some((s) => near(glide(s), at, TOUCH)));
    if (caught || (hopper && near(hopper, at, TOUCH))) loseLife();
}

function tick(dt) {
    safe = Math.max(0, safe - dt);
    for (const e of effects) e.age += dt;
    effects = effects.filter((e) => e.age < EFFECT_MS);
    tickKeeper(dt);
    tickPebble(dt);
    tickTrains(dt);
    tickHopper(dt);
    tickSnail(dt);
    checkPebble(); // what moved may have moved onto it
    if (trains.length) checkKeeper();
    else clearField(); // first: nothing can be lost once the last segment has gone
}

/** Moves play on by so many ms, in ticks short enough that nothing passes through anything. */
function step(ms) {
    for (let left = ms; left > 0 && state === 'running'; left -= TICK) tick(Math.min(left, TICK));
    updateHud();
}

loadField(1);
