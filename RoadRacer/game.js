// Abundance of Rain (1 Kings 18:41-46): the rules. Everything is in units of a board 400
// wide and 600 high, and in milliseconds. Only step() moves the run on. The picture is made
// in draw.js, and the menus, the input and the frame loop are in ui.js.

const WIDTH = 400;
const HEIGHT = 600;
const ROAD_LEFT = 56;
const ROAD_RIGHT = WIDTH - ROAD_LEFT;
const LANE_COUNT = 3;
const LANE_WIDTH = (ROAD_RIGHT - ROAD_LEFT) / LANE_COUNT;

const CAR_W = 46;             // the runner, and everyone on the road
const CAR_H = 76;
const HIT_INSET = 6;          // corners that only just touch are let off
const PLAYER_SPEED = 0.34;

const BASE_SCROLL = 0.22;     // how fast the road goes by at Carmel
const MAX_SCROLL = 0.55;      // and at Jezreel

const SPAWN_Y = -CAR_H - 20;
const SPAWN_GAP_MIN = 140;    // units of road between two travellers
const SPAWN_GAP_MAX = 230;
const TRAFFIC_GAP = 100;      // how near one comes to the next in front, in any lane
const WANDER = 24;            // how far off the middle of its lane one may keep
const PACE_MIN = 0.45;        // how fast one is overtaken, as a part of the speed of the road
const PACE_MAX = 0.8;
const KINDS = ['oxcart', 'camel', 'donkey', 'shepherd'];

const NOTE_MS = 2200;

// --- state -------------------------------------------------------------------

let state = 'idle';           // idle, running, paused or over
let runId = '';
let startedAt = 1;            // the place this run began at, from 1
let level = 1;                // the place it is at now
let distance = 0;             // units of road since it began
let score = 0;
let scroll = BASE_SCROLL;
let carts = [];               // the travellers, the one furthest down the board first
let sinceSpawn = 0;           // units of road since the last one came
let spawnGap = SPAWN_GAP_MIN; // and how many there are to be before the next
let note = null;              // { text, t }: words on the board

const player = { x: 0, y: HEIGHT - CAR_H - 24, w: CAR_W, h: CAR_H };
const keys = { left: false, right: false };
let steer = null;             // where on the board a finger or the mouse is held, if it is

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const laneCenter = (lane) => ROAD_LEFT + LANE_WIDTH * (lane + 0.5);

/** How far along the road from Carmel the runner is. */
const roadNow = () => PLACES[startedAt - 1].at + distance;

/** The speed of the road at a point of it: it rises evenly all the way to Jezreel. */
function speedAt(road) {
    return BASE_SCROLL + (MAX_SCROLL - BASE_SCROLL) * Math.min(1, road / PLACES.at(-1).at);
}

// --- chance: mulberry32, seeded so that the tests can have the same road twice ---

let rngState = 1;
function seedRng(seed) { rngState = seed >>> 0; }
function rand() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const between = (lo, hi) => lo + rand() * (hi - lo);
const oneOf = (n) => Math.floor(rand() * n);

// --- the run -----------------------------------------------------------------

/** Puts the runner at the start of place n, on an empty road. */
function layRoad(n) {
    startedAt = n;
    level = n;
    distance = 0;
    score = 0;
    scroll = speedAt(roadNow());
    carts = [];
    sinceSpawn = 0;
    spawnGap = SPAWN_GAP_MIN;
    note = null;
    player.x = laneCenter(1) - CAR_W / 2;
}

function startGame(n = 1) {
    seedRng(Date.now());
    runId = `${Date.now()}-${Math.random()}`;
    layRoad(n);
    state = 'running';
    arrive();
    hideOverlay();
}

/** Writes this run down as far as it has come. Returns its row in the top five, or -1. */
function record(name = lastName()) {
    return recordScore({ id: runId, name, score, place: level });
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    record(); // a phone may throw a hidden page away without another word
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}

function endGame() {
    state = 'over';
    showScreen('over', record());
}

function arrive() {
    note = { text: `${level}. ${PLACES[level - 1].name}`, t: NOTE_MS };
    say(note.text);
}

function spawn() {
    const lane = oneOf(LANE_COUNT);
    carts.push({
        // Off the middle a little: if all kept to it, nothing would ever come down the
        // line between two lanes, and a runner there could not be touched.
        x: laneCenter(lane) + between(-WANDER, WANDER) - CAR_W / 2,
        y: SPAWN_Y,
        w: CAR_W,
        h: CAR_H,
        lane,
        pace: between(PACE_MIN, PACE_MAX),
        kind: KINDS[oneOf(KINDS.length)],
    });
}

/**
 * Moves everyone down the board. They go in single file, each at least TRAFFIC_GAP behind
 * the one in front, so that no two are ever side by side and the road is never shut.
 */
function moveTraffic(dt) {
    carts.forEach((c, i) => {
        const room = i ? carts[i - 1].y - TRAFFIC_GAP : Infinity;
        c.y = Math.min(c.y + scroll * c.pace * dt, room);
    });
    sinceSpawn += scroll * dt;
    const room = carts.length ? carts.at(-1).y - TRAFFIC_GAP : Infinity;
    if (sinceSpawn >= spawnGap && room >= SPAWN_Y) {
        spawn();
        sinceSpawn = 0;
        spawnGap = between(SPAWN_GAP_MIN, SPAWN_GAP_MAX);
    }
    carts = carts.filter((c) => c.y <= HEIGHT);
}

function moveRunner(dt) {
    const reach = PLAYER_SPEED * dt;
    const by = steer === null
        ? (keys.right - keys.left) * reach
        : clamp(steer - CAR_W / 2 - player.x, -reach, reach);
    player.x = clamp(player.x + by, ROAD_LEFT, ROAD_RIGHT - CAR_W);
}

function overlaps(a, b) {
    const spare = 2 * HIT_INSET;
    return a.x + spare < b.x + b.w && b.x + spare < a.x + a.w
        && a.y + spare < b.y + b.h && b.y + spare < a.y + a.h;
}

/** One moment of the run: dt milliseconds. */
function step(dt) {
    if (state !== 'running') return;
    moveRunner(dt);
    scroll = speedAt(roadNow());
    moveTraffic(dt);
    distance += scroll * dt;
    score = Math.floor(distance / SCORE_UNIT);

    if (note && (note.t -= dt) <= 0) note = null;
    const now = placeAt(roadNow());
    if (now > level) {
        level = now;
        saveReached(level);
        arrive();
    }
    if (carts.some((c) => overlaps(player, c))) endGame();
    else updateHud();
}
