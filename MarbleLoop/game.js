// Prepare the Way: the rules.
//
// Stones roll down a road toward the gate at its end. The player throws stones
// in among them; three or more alike that touch are cleared, the ones behind
// close the gap, and if the ends that meet are alike they are cleared as well.
//
// These are classic scripts sharing globals, so the tests can set up a position
// and call `step(dt)`. Nothing here draws or touches the page, except through
// updateHud(), showScreen(), hideOverlay() and announce() in ui.js.

// --- Stones (the code keeps the genre's word, marbles) ---
const MARBLE_R = 13;
const MARBLE_D = MARBLE_R * 2;
const TOUCH_GAP = MARBLE_D + 1;  // stones this close count as touching
const COLORS = ['#e2474c', '#3b8eea', '#2f9e5f', '#f2cc2e', '#9355cf', '#f3efe6'];

// --- Launcher ---
const LAUNCH_R = 22;
const PROJ_SPEED = 620;       // units a second
const FIRE_COOLDOWN = 0.25;   // s between throws
const AIM_SPEED = 2.6;        // rad/s while an arrow key is held

// --- Motion along the road ---
const CATCH_UP = 220;         // speed at which stones close a gap
const FEED_SPEED = 90;        // speed of the line while stones are still coming on
const REST_TIME = 4;          // s the line stands still after a rest stone
const BACK_TIME = 1.2;        // s it rolls back after a turn-back stone
const BACK_SPEED = 110;
const MIN_RUN = 3;            // alike and touching, to be cleared

// --- Scoring ---
const LIVES = 3;
const POINTS_PER_MARBLE = 10;
const COMBO_WINDOW = 1.4;     // s in which the next clearing counts as a combo
const COMBO_MAX = 5;
const LEVEL_BONUS = 100;      // times the number of the road
const LIFE_BONUS = 500;       // for each life left at the end of the last road

// --- State ---
// 'idle' | 'running' | 'paused' | 'lost' (a life) | 'cleared' (a road) | 'over' | 'won'
let state = 'idle';
let autoStep = true;          // tests turn the clock off
let level = 1;                // the road, from 1
let score = 0;
let roadScore = 0;            // the score brought to this road
let best = loadBest();
let reached = loadReached();
let lives = LIVES;
let spawnQueue = 0;           // stones still to come
let restTimer = 0;
let backTimer = 0;
let comboMult = 1;
let comboTimer = 0;
let fireTimer = 0;
let aimDir = 0;
let shotsFired = 0;
const chain = [];             // nearest the gate first: { color, dist, mark? }
const projectiles = [];       // { x, y, vx, vy, color }
const particles = [];         // for show only
const popups = [];            // points floating up, for show only
const launcher = { x: 0, y: 0, angle: 0, current: 0, next: 1 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const roadAt = (n) => ROADS[clamp(n, 1, ROADS.length) - 1];

// ---------------------------------------------------------------------------
// Randomness, seeded so that tests can repeat a run
// ---------------------------------------------------------------------------

let rngState = 0;

function setSeed(seed) { rngState = seed >>> 0; }

function rand() { // mulberry32
    rngState = (rngState + 0x6d2b79f5) >>> 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const randInt = (n) => Math.floor(rand() * n);

// ---------------------------------------------------------------------------
// The road, measured by the distance travelled along it
// ---------------------------------------------------------------------------

let pathPoints = [];          // { x, y }
let pathDists = [];           // distance from the start to each point
let pathLength = 0;

/** Lays out road `n` with nothing on it. */
function loadRoad(n) {
    level = n;
    const road = roadAt(n);
    pathPoints = road.points;
    pathDists = [0];
    for (let i = 1; i < pathPoints.length; i++) {
        const a = pathPoints[i - 1];
        const b = pathPoints[i];
        pathDists.push(pathDists[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
    }
    pathLength = pathDists[pathDists.length - 1];
    [launcher.x, launcher.y] = road.stand;
    chain.length = 0;
    projectiles.length = 0;
    popups.length = 0;
}

/** The last point at or before `d`, never the very last of all. */
function sampleIndex(d) {
    let lo = 0;
    let hi = pathDists.length - 2;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (pathDists[mid] <= d) lo = mid; else hi = mid - 1;
    }
    return lo;
}

function pointAt(d) {
    const at = clamp(d, 0, pathLength);
    const i = sampleIndex(at);
    const a = pathPoints[i];
    const b = pathPoints[i + 1];
    const t = (at - pathDists[i]) / (pathDists[i + 1] - pathDists[i]);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Unit vector the way the stones travel. */
function tangentAt(d) {
    const i = sampleIndex(clamp(d, 0, pathLength));
    const a = pathPoints[i];
    const b = pathPoints[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
}

const chainSpeed = (n = level) => roadAt(n).speed;
const levelMarbles = (n = level) => roadAt(n).stones;
const paletteSize = (n = level) => roadAt(n).colors;

/** How near the leading stone is to the gate, from 0 to 1. */
const danger = () => (chain.length ? clamp(chain[0].dist / pathLength, 0, 1) : 0);

// ---------------------------------------------------------------------------
// The line of stones
// ---------------------------------------------------------------------------

/** A colour that cannot make three in a row by itself. */
function nextFeedColor() {
    const n = paletteSize();
    const a = chain.length >= 1 ? chain[chain.length - 1].color : -1;
    const b = chain.length >= 2 ? chain[chain.length - 2].color : -2;
    if (a !== b) return randInt(n);
    return (a + 1 + randInt(n - 1)) % n;
}

function nextMark() {
    const chance = roadAt(level).marked;
    if (!chance || rand() >= chance) return undefined;
    return rand() < 0.5 ? 'rest' : 'back';
}

function feedChain() {
    while (spawnQueue > 0) {
        const tail = chain[chain.length - 1];
        if (tail && tail.dist < MARBLE_D) break;
        chain.push({ color: nextFeedColor(), dist: 0, mark: nextMark() });
        spawnQueue--;
    }
}

function leadSpeed() {
    if (backTimer > 0) return -BACK_SPEED;
    if (restTimer > 0) return 0;
    return spawnQueue > 0 ? Math.max(FEED_SPEED, chainSpeed()) : chainSpeed();
}

function advanceChain(dt) {
    if (!chain.length) return;
    chain[0].dist = Math.max(0, chain[0].dist + leadSpeed() * dt);
    for (let i = 1; i < chain.length; i++) {
        chain[i].dist = Math.min(chain[i].dist + CATCH_UP * dt, chain[i - 1].dist - MARBLE_D);
    }
}

/**
 * Puts a stone into the line. It pushes the ones behind it back, never the ones
 * in front forward, so a throw always buys a little ground.
 */
function insertMarble(index, color, dist) {
    chain.splice(index, 0, { color, dist });
    for (let i = index + 1; i < chain.length; i++) {
        chain[i].dist = Math.min(chain[i].dist, chain[i - 1].dist - MARBLE_D);
    }
}

function burst(index, count) {
    const removed = chain.splice(index, count);
    if (comboTimer <= 0) comboMult = 1;
    const points = POINTS_PER_MARBLE * count * comboMult;
    score += points;
    for (const m of removed) {
        spawnParticles(pointAt(m.dist), m.color);
        if (m.mark === 'rest') restTimer = REST_TIME;
        if (m.mark === 'back') backTimer = BACK_TIME;
    }
    const middle = pointAt(removed[count >> 1].dist);
    popups.push({ ...middle, text: comboMult > 1 ? `+${points} ×${comboMult}` : `+${points}`, age: 0 });
    comboMult = Math.min(comboMult + 1, COMBO_MAX);
    comboTimer = COMBO_WINDOW;
}

/** Where the first run to be cleared starts and how long it is, or null. */
function findRun() {
    let start = 0;
    for (let i = 1; i <= chain.length; i++) {
        const joined = i < chain.length && chain[i].color === chain[start].color
            && chain[i - 1].dist - chain[i].dist <= TOUCH_GAP;
        if (joined) continue;
        if (i - start >= MIN_RUN) return { start, count: i - start };
        start = i;
    }
    return null;
}

function resolveMatches() {
    for (let run = findRun(); run; run = findRun()) burst(run.start, run.count);
}

// ---------------------------------------------------------------------------
// Launcher
// ---------------------------------------------------------------------------

/** Only colours still on the road, so that a throw is never useless. */
function randomShotColor() {
    const present = [...new Set(chain.map((m) => m.color))];
    return present.length ? present[randInt(present.length)] : randInt(paletteSize());
}

function reloadLauncher() {
    launcher.current = launcher.next;
    launcher.next = randomShotColor();
}

/** Once no more stones are coming, a colour that has gone can never be used. */
function dropStaleColors() {
    if (spawnQueue > 0 || !chain.length) return;
    for (const slot of ['current', 'next']) {
        if (!chain.some((m) => m.color === launcher[slot])) launcher[slot] = randomShotColor();
    }
}

function aimAt(x, y) {
    launcher.angle = Math.atan2(y - launcher.y, x - launcher.x);
}

function swapMarble() {
    [launcher.current, launcher.next] = [launcher.next, launcher.current];
}

function shoot() {
    if (state !== 'running' || fireTimer > 0) return;
    const dx = Math.cos(launcher.angle);
    const dy = Math.sin(launcher.angle);
    projectiles.push({
        x: launcher.x + dx * LAUNCH_R, y: launcher.y + dy * LAUNCH_R,
        vx: dx * PROJ_SPEED, vy: dy * PROJ_SPEED,
        color: launcher.current,
    });
    fireTimer = FIRE_COOLDOWN;
    shotsFired++;
    reloadLauncher();
}

/** The stone touched at a place, or -1. `places` is where each stone is. */
function stoneAt(x, y, places) {
    // Stones pushed back off the start of the road are not on the board yet.
    return places.findIndex((c, i) => chain[i].dist >= 0 && Math.hypot(x - c.x, y - c.y) <= MARBLE_D);
}

const chainPlaces = () => chain.map((m) => pointAt(m.dist));
const offBoard = (x, y) => x < -MARBLE_D || x > BOARD_W + MARBLE_D || y < -MARBLE_D || y > BOARD_H + MARBLE_D;

/** What a stone thrown at `angle` would touch first: { x, y, index }, or null. */
function castRay(angle) {
    const places = chainPlaces();
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    for (let d = LAUNCH_R; ; d += 4) {
        const x = launcher.x + dx * d;
        const y = launcher.y + dy * d;
        if (offBoard(x, y)) return null;
        const index = stoneAt(x, y, places);
        if (index >= 0) return { x, y, index };
    }
}

/** Where in the line a stone that touches stone `hit` from (x, y) will go. */
function slotFor(x, y, hit) {
    const at = chain[hit].dist;
    const pos = pointAt(at);
    const tan = tangentAt(at);
    const ahead = (x - pos.x) * tan.x + (y - pos.y) * tan.y > 0;
    if (!ahead) return { index: hit + 1, dist: at - MARBLE_D };
    if (hit === 0) return { index: 0, dist: at + MARBLE_D };
    return { index: hit, dist: Math.min(chain[hit - 1].dist - MARBLE_D, at + MARBLE_D) };
}

function updateProjectiles(dt) {
    if (!projectiles.length) return;
    let places = chainPlaces();
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.x += p.vx * dt; // under 3 units at the step below, so nothing is jumped over
        p.y += p.vy * dt;
        const hit = stoneAt(p.x, p.y, places);
        if (hit >= 0) {
            const { index, dist } = slotFor(p.x, p.y, hit);
            insertMarble(index, p.color, dist);
            places = chainPlaces();
        }
        if (hit >= 0 || offBoard(p.x, p.y)) projectiles.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Dust and points, for show only: they must not use up the seeded numbers
// ---------------------------------------------------------------------------

function spawnParticles(pos, color) {
    for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 130;
        particles.push({
            ...pos, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            life: 0.5 + Math.random() * 0.3, age: 0, color,
        });
    }
}

function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.age >= p.life) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].age += dt;
        if (popups[i].age > 1) popups.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// The clock
// ---------------------------------------------------------------------------

function substep(dt) {
    fireTimer = Math.max(0, fireTimer - dt);
    comboTimer = Math.max(0, comboTimer - dt);
    if (comboTimer === 0) comboMult = 1;
    // Rolling back comes first; a rest won with it is not used up meanwhile.
    if (backTimer > 0) backTimer = Math.max(0, backTimer - dt);
    else restTimer = Math.max(0, restTimer - dt);
    launcher.angle += aimDir * AIM_SPEED * dt;

    feedChain();
    advanceChain(dt);
    updateProjectiles(dt);
    resolveMatches();
    dropStaleColors();

    if (!chain.length && spawnQueue === 0) clearRoad();
    else if (chain.length && chain[0].dist >= pathLength) loseLife();
}

function step(dt) {
    const SUB = 1 / 240;
    for (let left = dt; left > 1e-6 && state === 'running'; left -= SUB) substep(Math.min(SUB, left));
    updateHud();
}

// ---------------------------------------------------------------------------
// The course of a run
// ---------------------------------------------------------------------------

function beginRoad(n) {
    loadRoad(n);
    score = roadScore;
    spawnQueue = levelMarbles();
    restTimer = 0;
    backTimer = 0;
    comboMult = 1;
    comboTimer = 0;
    fireTimer = 0;
    shotsFired = 0;
    launcher.angle = Math.atan2(BOARD_H / 2 - launcher.y, BOARD_W / 2 - launcher.x) || -Math.PI / 2;
    launcher.current = randInt(paletteSize());
    launcher.next = randInt(paletteSize());
    state = 'running';
    hideOverlay();
    showBanner();
    updateHud();
}

function startGame(from = 1) {
    lives = LIVES;
    roadScore = 0;
    beginRoad(from);
}

/** The same road again, after losing a life on it. */
function retryRoad() { beginRoad(level); }

function nextRoad() {
    roadScore = score;
    beginRoad(level + 1);
}

function saveBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, String(best));
}

function clearRoad() {
    score += LEVEL_BONUS * level;
    const last = level === ROADS.length;
    if (last) score += LIFE_BONUS * lives;
    else if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, String(reached));
    }
    projectiles.length = 0;
    saveBest();
    state = last ? 'won' : 'cleared';
    showScreen(state);
}

/** The stones have reached the gate. */
function loseLife() {
    lives--;
    if (lives > 0) {
        score = roadScore; // the road starts again, and so do its points
        state = 'lost';
    } else {
        saveBest();
        state = 'over';
    }
    showScreen(state);
    updateHud();
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showScreen('paused');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
    updateHud();
}

// ---------------------------------------------------------------------------
// For tests: set the line of stones directly
// ---------------------------------------------------------------------------

function setChain(colors, frontDist) {
    chain.length = 0;
    colors.forEach((color, i) => chain.push({ color, dist: frontDist - i * MARBLE_D }));
    updateHud();
}

function setSpawnQueue(n) {
    spawnQueue = n;
    updateHud();
}

function shootAt(x, y, color) {
    aimAt(x, y);
    launcher.current = color;
    fireTimer = 0;
    shoot();
}
