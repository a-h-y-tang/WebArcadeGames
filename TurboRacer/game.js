// On His Way Rejoicing (Acts 8:39): the rules. Everything is in units of a board 400 wide
// and 600 high, and in milliseconds. Only step() moves the game on. The picture is made in
// draw.js, and the menus, the input and the frame loop are in ui.js.

const W = 400;
const H = 600;

const ROAD_LEFT = 40;
const ROAD_RIGHT = W - 40;
const LANES = 4;
const LANE_W = (ROAD_RIGHT - ROAD_LEFT) / LANES;

const CAR_W = 48;            // the chariot, and everyone it meets
const CAR_H = 78;
const HIT_INSET = 6;         // corners that only just touch are let off
const PLAYER_SPEED = 0.34;

const EXTRA_SPEED = 0.09;    // the most a traveller adds to the speed of the road
const WANDER = 14;           // how far off the middle of its lane one may keep
const QUEUE_GAP = CAR_H + 14; // between two in one lane
const PAIR_GAP = 170;        // between one and the next but one, whatever their lanes
const FIRST_MS = 800;        // the empty road at the start of a stretch
const EVERY_MIN = 360;

const ROAD_POINT = 20;       // units of road for a point
const PLACE_BONUS = 25;      // times the number of the stretch
const WHEEL_BONUS = 250;     // for each whole wheel at the end of the road

const START_LIVES = 3;
const INVULN_MS = 1600;
const CLEAR_RADIUS = 170;    // those this near turn aside after a knock
const ASIDE_MS = 450;
const NOTE_MS = 2000;

const KINDS = ['oxcart', 'camel', 'donkey'];

// --- state -------------------------------------------------------------------

let state = 'idle';          // idle, playing, paused or over
let won = false;
let score = 0;
addPending();
let best = loadBest();
let reached = loadReached(); // how many stretches are open
let level = 1;               // the stretch, from 1
let startedAt = 1;           // the stretch this drive began at
let lives = START_LIVES;     // wheels, to the player
let carts = [];              // the travellers, in the order they came
let aside = [];              // { ...cart, t }: turning off the road, only for show
let scroll = PLACES[0].from; // how fast the road goes by
let distance = 0;            // road covered in this drive
let gone = 0;                // road covered in this stretch
let paidRoad = 0;            // points already given for distance
let spawnTimer = FIRST_MS;
let invuln = 0;
let note = null;             // { text, t }: words on the board

const player = { x: (W - CAR_W) / 2, y: H - CAR_H - 24, w: CAR_W, h: CAR_H };
const keys = { left: false, right: false };
let steer = null;            // where on the board a finger or the mouse is held, if it is

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const place = () => PLACES[level - 1];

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

// --- the travellers ----------------------------------------------------------

/** The left side of one in the middle of this lane, from 0. */
const laneX = (lane) => ROAD_LEFT + LANE_W * (lane + 0.5) - CAR_W / 2;

function spawn() {
    const lane = Math.floor(rand() * LANES);
    carts.push({
        // Off the middle a little: if all kept to it, nothing would ever come down
        // the line between two lanes, and a chariot there could not be hit.
        x: laneX(lane) + (rand() * 2 - 1) * WANDER,
        y: -CAR_H,
        w: CAR_W,
        h: CAR_H,
        speed: rand() * EXTRA_SPEED,
        lane,
        kind: KINDS[Math.floor(rand() * KINDS.length)],
    });
}

/** The time until the next one: shorter as the road gets faster, and never quite even. */
function nextSpawn() {
    const { every, from } = place();
    return Math.max(EVERY_MIN, (every * from) / scroll) * (0.7 + rand() * 0.6);
}

/**
 * Moves everyone down the board. Nobody drives through the one ahead in the same lane, or
 * comes up with the one two ahead, so at most two lanes are ever shut at one height.
 */
function moveCarts(dt) {
    carts.forEach((c, i) => {
        let furthest = Infinity;
        if (i >= 2) furthest = carts[i - 2].y - PAIR_GAP;
        for (let j = 0; j < i; j++) {
            if (carts[j].lane === c.lane) furthest = Math.min(furthest, carts[j].y - QUEUE_GAP);
        }
        const standing = c.y + scroll * dt; // one that stops still goes by with the road
        c.y = Math.max(standing, Math.min(furthest, standing + c.speed * dt));
    });
    carts = carts.filter((c) => c.y <= H);
}

/** Sends everyone for whom `test` holds off the road. */
function turnAside(test) {
    aside.push(...carts.filter(test).map((c) => ({ ...c, t: ASIDE_MS })));
    carts = carts.filter((c) => !test(c));
}

function overlaps(a, b) {
    const spare = 2 * HIT_INSET;
    return a.x + spare < b.x + b.w && b.x + spare < a.x + a.w
        && a.y + spare < b.y + b.h && b.y + spare < a.y + a.h;
}

// --- the drive ---------------------------------------------------------------

function toMiddle() { player.x = (W - CAR_W) / 2; }

/** Puts stretch n under the chariot, with an empty road. */
function enterPlace(n) {
    level = n;
    gone = 0;
    spawnTimer = FIRST_MS;
    scroll = place().from;
    note = { text: `${n}. ${place().name}`, t: NOTE_MS };
}

/** A new road from stretch n, not yet moving: the menu shows it behind its card. */
function layRoad(n) {
    startedAt = n;
    score = 0;
    lives = START_LIVES;
    won = false;
    carts = [];
    aside = [];
    distance = 0;
    paidRoad = 0;
    invuln = 0;
    steer = null;
    toMiddle();
    enterPlace(n);
}

function startGame(n = 1) {
    seedRng(Date.now());
    layRoad(n);
    state = 'playing';
    hideOverlay();
    updateHud();
}

function keepBest() {
    best = Math.max(best, loadBest(), score); // another tab may have done better
    if (best > 0) store.set(BEST_KEY, String(best));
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

function knock() {
    lives -= 1;
    if (lives <= 0) {
        endGame();
        return;
    }
    turnAside((c) => Math.abs(c.y - player.y) < CLEAR_RADIUS);
    toMiddle();
    // A finger still down keeps hold, but the chariot waits in the middle until it moves.
    if (steer !== null) steer = W / 2;
    invuln = INVULN_MS;
    note = { text: lives === 1 ? 'The last wheel!' : `${lives} wheels left`, t: NOTE_MS };
}

function finishPlace() {
    score += PLACE_BONUS * level;
    if (level === PLACES.length) {
        score += WHEEL_BONUS * lives;
        won = true;
        endGame();
        return;
    }
    turnAside(() => true);
    enterPlace(level + 1);
    invuln = Math.max(invuln, 600);
    reached = Math.max(reached, loadReached(), level);
    store.set(REACHED_KEY, String(reached));
}

function steerChariot(dt) {
    const reach = PLAYER_SPEED * dt;
    const by = steer === null
        ? (keys.right - keys.left) * reach
        : clamp(steer - CAR_W / 2 - player.x, -reach, reach);
    player.x = clamp(player.x + by, ROAD_LEFT, ROAD_RIGHT - CAR_W);
}

/** One moment of the drive: dt milliseconds. */
function step(dt) {
    if (state !== 'playing') return;
    const { dist, from, to } = place();
    scroll = from + (to - from) * Math.min(1, gone / dist);
    invuln = Math.max(0, invuln - dt);
    if (note && (note.t -= dt) <= 0) note = null;
    aside = aside.filter((c) => (c.t -= dt) > 0);
    for (const c of aside) c.y += scroll * dt;

    steerChariot(dt);

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        spawn();
        spawnTimer = nextSpawn();
    }
    moveCarts(dt);

    distance += scroll * dt;
    gone += scroll * dt;
    const points = Math.floor(distance / ROAD_POINT);
    score += points - paidRoad;
    paidRoad = points;

    if (!invuln && carts.some((c) => overlaps(player, c))) knock();
    else if (gone >= dist) finishPlace();
    updateHud();
}
