// Cedars to Joppa: the rules. step(ms) moves everything on; the tests call it too.

const W = 400;
const H = 520;
const ROW_Y = [128, 196, 262, 328, 394, 466]; // the middle of each row
const NEAR = 5;                               // the near shore; row 0 is the far one
const LANE_PACE = [1.15, 1, 1.3, 1.05];       // rows 1 to 4, times the work's speed
const LANE_START = [-14, 18, -8, 6];          // how far each row's first float is off the middle

const START_LIVES = 3;
const MOST_LIVES = 5;
const TICK_MS = 10;
const WALK = 0.17;           // units a ms
const SIDE = 12;             // as near as the player gets to the side of the board
const EASE = 6;              // how far past the end of a float a foot still finds it
const FOOT = 2;
const SUNK_MS = 1100;        // in the water, before starting again from the near shore

const BASKET_MS = 8000;
const BASKET_FIRST = 3000;
const BASKET_REACH = 16;
const SWELL_WARN = 1300;
const SWELL_PACE = 0.24;     // units a ms
const SWELL_REACH = 14;
const TIDE_WARN = 1500;

const TIMBER_POINTS = 10;    // times the work's number
const WORK_POINTS = 100;     // times the work's number
const DAY_POINTS = 2;        // times the work's number, for each second left
const BASKET_POINTS = 50;
const LIFE_POINTS = 500;     // when the house is finished

let state = 'idle'; // idle | running | paused | cleared | over
let won = false;
let level = 1;      // the work, from 1
let work;           // WORKS[level - 1]
let lanes;          // rows 1 to 4: { dir, speed, offset, fresh }
let player;         // { row, x, k, from, hoppedAt }: k is the float underfoot; the last two are for the picture
let walking = 0;    // -1 | 0 | 1, set by the keys, the pad or a finger
let clock = 0;      // ms played of this work
let daylight = 0;   // ms left
let timber = 0;
let basket = null;  // { lane, k }: on float k of that row
let baskets = 0;    // how many have come
let nextBasket = 0;
let swell = null;   // { lane, dir, x, wait }
let swells = 0;
let nextSwell = 0;
let tideIn = 0;     // ms until it turns
let sunk = 0;       // ms left in the water after a fall
let sunkBy = '';    // water | swell | night
let pops = [];      // points to show: { x, row, text, at }
let score = 0;
let lives = START_LIVES;
let gained = false; // whether the last work brought a life
let reached = loadReached();
let best = loadBest();

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const isLane = (row) => row > 0 && row < NEAR;
const period = () => work.width + work.gap;
const floatLeft = (lane, k) => lane.offset + k * period();
/** The number of the float that x is on, or whose water behind it x is in. */
const floatNear = (lane, x) => Math.floor((x - lane.offset + EASE) / period());

/** The number of the float under x, or null for water. */
function floatAt(lane, x) {
    const k = floatNear(lane, x);
    return x - floatLeft(lane, k) <= work.width + EASE ? k : null;
}

function startDay() {
    player = { row: NEAR, x: W / 2, k: null, from: NEAR, hoppedAt: -Infinity };
    daylight = work.day * 1000;
    sunk = 0;
    swell = null;
    nextSwell = work.swell;
}

function loadWork(n) {
    level = n;
    work = WORKS[n - 1];
    lanes = LANE_PACE.map((pace, i) => ({
        dir: i % 2 ? -1 : 1,
        speed: work.speed * pace,
        offset: W / 2 - work.width / 2 + LANE_START[i],
        fresh: true,
    }));
    clock = timber = baskets = swells = 0;
    basket = null;
    nextBasket = BASKET_FIRST;
    tideIn = work.tide;
    pops = [];
    startDay();
}

function begin() {
    state = 'running';
    walking = 0;
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    loadWork(n);
    begin();
}

function nextWork() {
    loadWork(level + 1);
    begin();
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state === 'paused') begin();
}

function endGame() {
    state = 'over';
    best = Math.max(best, score);
    updateHud();
    showScreen(won ? 'won' : 'over');
}

const dayPoints = () => Math.floor(daylight / 1000) * DAY_POINTS * level;

function finishWork() {
    score += WORK_POINTS * level + dayPoints();
    if (level === WORKS.length) {
        score += LIFE_POINTS * lives;
        won = true;
        endGame();
        return;
    }
    gained = level % STAGE === 0 && lives < MOST_LIVES;
    if (gained) lives++;
    state = 'cleared';
    reached = Math.max(reached, loadReached(), level + 1); // another tab may be further on
    store.set(REACHED_KEY, reached);
    updateHud();
    showScreen('cleared');
}

function earn(points) {
    score += points;
    pops = [...pops.slice(-3), { x: player.x, row: player.row, text: `+${points}`, at: clock }];
}

function fall(by) {
    lives--;
    sunk = SUNK_MS;
    sunkBy = by;
}

/** One row up (-1) or down (1), whatever is there. */
function hop(by) {
    const row = player.row + by;
    if (state !== 'running' || sunk || row < 0 || row > NEAR) return;
    player.from = player.row;
    player.hoppedAt = clock;
    player.row = row;
    if (isLane(row)) land(lanes[row - 1]);
    else if (row === 0 && timber >= work.need) finishWork();
}

function land(lane) {
    const k = floatAt(lane, player.x);
    if (k === null) {
        fall('water');
        return;
    }
    player.k = k;
    keepOn(lane, k);
    if (!lane.fresh || timber >= work.need) return;
    lane.fresh = false;
    timber++;
    earn(TIMBER_POINTS * level);
    if (lanes.every((l) => !l.fresh)) for (const l of lanes) l.fresh = true;
}

function keepOn(lane, k) {
    const left = floatLeft(lane, k);
    player.x = clamp(player.x, left + FOOT, left + work.width - FOOT);
}

function newSwell(i) {
    const dir = -lanes[i].dir;
    return { lane: i, dir, x: dir > 0 ? -20 : W + 20, wait: SWELL_WARN };
}

/** Puts a basket on the next float to come in at the side. */
function newBasket(i) {
    const lane = lanes[i];
    const k = lane.dir > 0
        ? Math.ceil((-work.width - lane.offset) / period()) - 1
        : Math.floor((W - lane.offset) / period()) + 1;
    return { lane: i, k };
}

const drift = (lane, ms) => (lane.dir * lane.speed * ms) / 1000;

function moveSea(ms) {
    if (work.tide && (tideIn -= ms) <= 0) {
        tideIn += work.tide;
        for (const lane of lanes) lane.dir = -lane.dir;
    }
    for (const lane of lanes) lane.offset += drift(lane, ms);

    if (basket) {
        const left = floatLeft(lanes[basket.lane], basket.k);
        if (left < -2 * period() || left > W + 2 * period()) basket = null;
    }
    if ((nextBasket -= ms) <= 0) {
        nextBasket += BASKET_MS;
        if (!basket) basket = newBasket((level + 3 * baskets++) % lanes.length);
    }

    if (swell && swell.wait > 0) {
        swell.wait -= ms;
    } else if (swell) {
        swell.x += swell.dir * SWELL_PACE * ms;
        if (swell.x < -20 || swell.x > W + 20) swell = null;
    }
    if (work.swell && (nextSwell -= ms) <= 0) {
        nextSwell += work.swell;
        swell = newSwell(isLane(player.row) ? player.row - 1 : swells % lanes.length);
        swells++;
    }
}

function movePlayer(ms) {
    const lane = isLane(player.row) && lanes[player.row - 1];
    player.x += walking * WALK * ms;
    if (lane) {
        player.x += drift(lane, ms);
        keepOn(lane, player.k);
    }
    player.x = clamp(player.x, SIDE, W - SIDE);
    if (lane && floatAt(lane, player.x) !== player.k) fall('water'); // carried off the side
}

/** What the player has run into, or picked up. */
function meetThings() {
    const i = player.row - 1;
    if (swell && !(swell.wait > 0) && swell.lane === i && Math.abs(swell.x - player.x) < SWELL_REACH) {
        fall('swell');
    } else if (basket && basket.lane === i && basket.k === player.k
        && Math.abs(floatLeft(lanes[i], basket.k) + work.width / 2 - player.x) < BASKET_REACH) {
        basket = null;
        earn(BASKET_POINTS);
    }
}

function tick(ms) {
    clock += ms;
    moveSea(ms);
    if (sunk) {
        sunk = Math.max(0, sunk - ms);
        if (sunk) return;
        if (lives <= 0) endGame();
        else startDay();
        return;
    }
    movePlayer(ms);
    if (!sunk) meetThings();
    daylight = Math.max(0, daylight - ms);
    if (!sunk && !daylight) fall('night');
}

/** Moves the game on by this many ms, in ticks small enough that nothing is skipped. */
function step(ms) {
    for (let left = ms; left > 0 && state === 'running'; left -= TICK_MS) tick(Math.min(TICK_MS, left));
    updateHud();
}
