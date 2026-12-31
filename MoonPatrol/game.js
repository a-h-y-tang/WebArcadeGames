// Wagons to Goshen: the rules. Everything that moves is advanced by step(dt), in
// seconds; nothing here draws or reads the page.
//
// The wagon keeps its place and the road runs under it. Leap the pits, break the
// rocks, drive off the kites. Three broken wheels end the journey.

// --- The road, in units; draw.js scales them to the screen ---
const WIDTH = 600;
const HEIGHT = 260;
const GROUND_Y = 210;               // the top of the road
const OFFSTAGE = WIDTH + 10;        // where hazards come in

// --- The wagon ---
const WAGON_X = 90;
const WAGON_W = 54;
const WAGON_H = 30;
const WHEEL_IN = 10;                // the wheels are this far in from either end
const GRAVITY = 2600;               // units/s²
const JUMP_V = -820;                // units/s
const JUMP_BUFFER = 0.12;           // seconds before landing that a press still counts

// --- Stones ---
const STONE_AHEAD = 560;            // units/s
const STONE_UP = 520;
const STONE_R = 3;
const SLING_X = WAGON_X + WAGON_W - 8; // where the upward one leaves

// --- Hazards ---
const ROCK = { w: 26, h: 26, hits: 1, points: 50 };
const BOULDER = { w: 42, h: 38, hits: 2, points: 150 };
const AHEAD_Y = GROUND_Y - ROCK.h / 2; // the height of a stone thrown ahead
const BIRD_W = 34;
const BIRD_H = 16;
const BIRD_POINTS = 100;
const BIRD_SPEED = 330;
const BIRD_DIVE = 900;              // units/s²
const BIRD_SWAY = 22;               // how far to either side a hovering kite drifts
const SKY_TOP = -300;               // above the tallest sky draw.js shows

// --- The game ---
const MAX_LIVES = 3;
const INVULN_TIME = 1.4;            // seconds of grace after a crash
const SPEED_RAMP = 0.015;           // units/s gained for each unit of road
const CLEAN_POINTS = 200;           // for a road with no crash
const WHEEL_POINTS = 300;           // for each wheel left at the very end
const FIRST_HAZARD = 260;           // units
const LAST_STRETCH = 900;           // from the last hazard to the end of the road
const MAX_SLICE = 1 / 240;          // seconds; small enough that nothing passes through anything

let state = 'idle';                 // idle, playing, paused, cleared or over
let won = false;
let level = 1;                      // the road, from 1
let reached = loadReached();
let best = loadBest();
let score = 0;
let bonus = 0;                      // points for anything but distance
let travelled = 0;                  // units, over the whole journey
let lives = MAX_LIVES;
let crashedHere = 0;                // on this road
let mended = false;                 // a wheel was mended when the last road ended
let lastCrash = '';                 // rock, pit or bird

let distance = 0;                   // units, on this road
let roadLength = 0;
let speed = 0;
let ahead = [];                     // hazards still out of sight, nearest first: { kind, at, w }

const wagon = { y: GROUND_Y, vy: 0, onGround: true, invuln: 0, wish: 0 }; // wish: a press waiting for the landing
let rocks = [];
let pits = [];
let birds = [];                     // phase: in, hover, dive or off
let stones = [];                    // dir: fwd or up

let shards = [];                    // broken rock; only a picture
let notes = [];                     // points, written in the air; only a picture

const road = () => ROADS[level - 1];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Everything random goes through here (mulberry32), so a test can replay a road.
let seed = Date.now() >>> 0;
function seedRng(n) { seed = n >>> 0; }
function random() {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (lo, hi) => lo + random() * (hi - lo);

function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

// ---------------------------------------------------------------------------
// Beginning and ending
// ---------------------------------------------------------------------------

/** How fast the wagon goes this far along the road. */
function roadSpeed(at) {
    const [slowest, fastest] = road().speed;
    return Math.min(fastest, slowest + at * SPEED_RAMP);
}

/** A road's hazards in a random order, each far enough from the one before. */
function planRoad({ hazards, gap, pitWidth }) {
    const kinds = shuffle(Object.entries(hazards).flatMap(([kind, n]) => Array(n).fill(kind)));
    // A kite needs time to come over and dive, so the road does not end with one.
    const last = kinds.length - 1;
    const other = kinds.findLastIndex((kind) => kind !== 'bird');
    [kinds[last], kinds[other]] = [kinds[other], kinds[last]];

    let at = FIRST_HAZARD;
    return kinds.map((kind) => {
        const hazard = { kind, at, w: kind === 'pit' ? between(...pitWidth) : 0 };
        at += hazard.w;
        at += between(...gap) * roadSpeed(at + 100); // a little faster by then
        return hazard;
    });
}

/** Lays out a road with nothing in sight yet. */
function layRoad(n) {
    level = n;
    distance = 0;
    speed = roadSpeed(0);
    ahead = planRoad(road());
    roadLength = ahead[ahead.length - 1].at + LAST_STRETCH;
    crashedHere = 0;
    rocks = [];
    pits = [];
    birds = [];
    stones = [];
    shards = [];
    notes = [];
    Object.assign(wagon, { y: GROUND_Y, vy: 0, onGround: true, invuln: 0, wish: 0 });
}

function play() {
    state = 'playing';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    bonus = 0;
    travelled = 0;
    lives = MAX_LIVES;
    won = false;
    layRoad(n);
    play();
}

function nextRoad() {
    layRoad(level + 1);
    play();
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

const tally = () => { score = Math.floor(travelled / 10) + bonus; };

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function clearRoad() {
    won = level === ROADS.length;
    if (!crashedHere) bonus += CLEAN_POINTS;
    if (won) bonus += lives * WHEEL_POINTS;
    mended = !won && lives < MAX_LIVES;
    if (mended) lives++;
    tally();
    reached = Math.max(reached, Math.min(level + 1, ROADS.length));
    store.set(REACHED_KEY, reached);
    keepBest();
    state = won ? 'over' : 'cleared';
    showScreen(won ? 'won' : 'cleared');
    updateHud();
}

function endGame() {
    state = 'over';
    keepBest();
    showScreen('over');
    updateHud();
}

// ---------------------------------------------------------------------------
// Things that happen
// ---------------------------------------------------------------------------

function addRock({ x = OFFSTAGE, big = false } = {}) {
    rocks.push({ ...(big ? BOULDER : ROCK), x, big });
}

function addPit({ x = OFFSTAGE, w = 50 } = {}) {
    pits.push({ x, w });
}

function addBird() {
    birds.push({ x: OFFSTAGE, y: between(40, 72), vx: -BIRD_SPEED, vy: 0, phase: 'in', t: 0 });
}

function bringIn({ kind, w }) {
    if (kind === 'pit') addPit({ w });
    else if (kind === 'bird') addBird();
    else addRock({ big: kind === 'boulder' });
}

function leap() {
    wagon.vy = JUMP_V;
    wagon.onGround = false;
    wagon.wish = 0;
}

function jump() {
    if (state !== 'playing') return;
    if (wagon.onGround) leap();
    else wagon.wish = JUMP_BUFFER;
}

/** Two stones at one throw: one ahead at the height of a rock, one straight up. */
function sling() {
    if (state !== 'playing') return;
    const top = wagon.y - WAGON_H;
    stones.push({ dir: 'fwd', x: WAGON_X + WAGON_W, y: AHEAD_Y, vx: STONE_AHEAD, vy: 0 });
    stones.push({ dir: 'up', x: SLING_X, y: top, vx: 0, vy: -STONE_UP });
}

function sendOff(bird) {
    Object.assign(bird, { phase: 'off', vx: 110, vy: -260 });
}

function crash(kind) {
    if (wagon.invuln > 0) return;
    lives--;
    crashedHere++;
    lastCrash = kind;
    breakUp(WAGON_X + WAGON_W / 2, GROUND_Y - 10, 12, 'wood');
    // Nothing in sight may hurt while the wheel is mended.
    rocks = [];
    pits = [];
    birds.forEach(sendOff);
    Object.assign(wagon, { y: GROUND_Y, vy: 0, onGround: true, invuln: INVULN_TIME, wish: 0 });
    if (lives <= 0) endGame();
}

function pay(points, x, y) {
    bonus += points;
    notes.push({ x, y, text: `+${points}`, age: 0 });
}

function breakUp(x, y, n, stuff = 'rock') {
    for (let i = 0; i < n; i++) {
        const a = random() * Math.PI * 2;
        const v = between(40, 180);
        shards.push({ stuff, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, size: between(3, 7), age: 0 });
    }
}

// ---------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------

function step(dt) {
    let left = dt;
    while (left > 1e-9 && state === 'playing') {
        const slice = Math.min(MAX_SLICE, left);
        left -= slice;
        stepSlice(slice);
    }
    if (dt > 0) updateHud();
}

function stepSlice(dt) {
    stepRoad(dt);
    stepWagon(dt);
    birds.forEach((b) => stepBird(b, dt));
    birds = birds.filter((b) => b.y > SKY_TOP);
    stepStones(dt);
    stepPicture(dt);
    tally();
    collide();
    if (state === 'playing' && distance >= roadLength) clearRoad();
}

function stepRoad(dt) {
    speed = roadSpeed(distance);
    const by = speed * dt;
    distance += by;
    travelled += by;
    for (const list of [rocks, pits]) for (const h of list) h.x -= by;
    rocks = rocks.filter((r) => r.x + r.w > 0);
    pits = pits.filter((p) => p.x + p.w > 0);
    while (ahead.length && distance >= ahead[0].at) bringIn(ahead.shift());
}

function stepWagon(dt) {
    wagon.invuln = Math.max(0, wagon.invuln - dt);
    wagon.wish = Math.max(0, wagon.wish - dt);
    if (wagon.onGround) return;
    wagon.vy += GRAVITY * dt;
    wagon.y += wagon.vy * dt;
    if (wagon.y < GROUND_Y) return;
    const again = wagon.wish > 0;
    Object.assign(wagon, { y: GROUND_Y, vy: 0, onGround: true });
    if (again) leap();
}

function stepBird(b, dt) {
    b.t += dt;
    if (b.phase === 'hover') {
        b.x = SLING_X - BIRD_W / 2 - Math.sin(b.t * 4) * BIRD_SWAY;
        if (b.t >= road().hover) Object.assign(b, { phase: 'dive', vx: 0, vy: 0 });
        return;
    }
    if (b.phase === 'dive') b.vy += BIRD_DIVE * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.phase === 'in' && b.x + BIRD_W / 2 <= SLING_X) Object.assign(b, { phase: 'hover', t: 0 });
    if (b.phase === 'dive' && b.y + BIRD_H >= GROUND_Y) sendOff(b); // it missed
}

const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const wagonBox = () => ({ x: WAGON_X, y: wagon.y - WAGON_H, w: WAGON_W, h: WAGON_H });
const rockBox = ({ x, w, h }) => ({ x, y: GROUND_Y - h, w, h });
const birdBox = ({ x, y }) => ({ x, y, w: BIRD_W, h: BIRD_H });
const stoneBox = ({ x, y }) => ({ x: x - STONE_R, y: y - STONE_R, w: 2 * STONE_R, h: 2 * STONE_R });

function stepStones(dt) {
    stones = stones.filter((s) => {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.x > WIDTH || s.y < SKY_TOP) return false;
        return s.dir === 'fwd' ? !strikeRock(s) : !strikeBird(s);
    });
}

function strikeRock(stone) {
    const rock = rocks.find((r) => overlaps(stoneBox(stone), rockBox(r)));
    if (!rock) return false;
    rock.hits--;
    breakUp(rock.x + 4, stone.y, rock.hits ? 4 : 9);
    if (!rock.hits) {
        rocks.splice(rocks.indexOf(rock), 1);
        pay(rock.points, rock.x + rock.w / 2, GROUND_Y - rock.h - 8);
    }
    return true;
}

function strikeBird(stone) {
    const bird = birds.find((b) => b.phase !== 'off' && overlaps(stoneBox(stone), birdBox(b)));
    if (!bird) return false;
    sendOff(bird);
    pay(BIRD_POINTS, bird.x + BIRD_W + 14, bird.y);
    return true;
}

/** Whatever the wagon has run into. */
function collide() {
    if (wagon.invuln > 0) return;
    const box = wagonBox();
    const wheels = [box.x + WHEEL_IN, box.x + box.w - WHEEL_IN];
    if (wagon.onGround && pits.some((p) => wheels[1] > p.x && wheels[0] < p.x + p.w)) crash('pit');
    else if (rocks.some((r) => overlaps(box, rockBox(r)))) crash('rock');
    else if (birds.some((b) => b.phase !== 'off' && overlaps(box, birdBox(b)))) crash('bird');
}

const SHARD_LIFE = 0.7;
const NOTE_LIFE = 0.9;

function stepPicture(dt) {
    for (const s of shards) {
        s.vy += 700 * dt;
        s.x += (s.vx - speed * 0.5) * dt;
        s.y += s.vy * dt;
    }
    for (const list of [shards, notes]) for (const p of list) p.age += dt;
    shards = shards.filter((s) => s.age < SHARD_LIFE);
    notes = notes.filter((n) => n.age < NOTE_LIFE);
}
