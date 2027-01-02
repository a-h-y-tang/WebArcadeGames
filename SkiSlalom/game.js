// Ski Slalom: the rules. Everything that can change is in this file, and step(dt) moves
// it all on. Distances are in units; the hill is 600 across on any screen.

// --- the hill ---------------------------------------------------------------

const COURSE_W = 600;
const GATE_SPACING = 260;
const RUN_OUT = 220;          // from the last gate to the finish
const START_CLEAR = 160;      // no trees before this
const TREE_GAP = 30;          // trees do not stand on top of each other
const TREE_EDGE = 12;
const WANDER = 25;            // how far the middle of the line drifts from gate to gate
const MAX_WANDER = 90;
const LINE_STEP = 1 / 60;
const LATEST_TURN = 0.2;      // seconds: trees leave room for someone this slow to turn

// --- skiing, all per second ---------------------------------------------------

const SKIER_R = 9;
const TREE_HIT_R = 11;        // the trunk, not the branches
const BASE_MAX = 260;
const TUCK_MAX = 380;
const ACCEL = 220;
const BRAKE = 420;
const STEER_SPEED = 230;
const STEER_DRAG = 70;        // top speed given up in a turn
const AIM = 3;                // near enough to where the pointer is

// --- rules ------------------------------------------------------------------

const CRASH_TIME = 1.1;       // seconds down in the snow
const GRACE_TIME = 1;         // then seconds in which trees do no harm
const MISS_PENALTY = 2;       // seconds
const START_LIVES = 3;
const MAX_LIVES = 5;
const GATE_POINTS = 100;
const GATE_HILL_BONUS = 25;   // more a gate on each later hill
const FINISH_BONUS = 500;
const CLEAN_BONUS = 300;      // for no gate missed
const TIME_BONUS_RATE = 25;   // for each second under par

const NOTE_TIME = 1.2;
const BANNER_TIME = 2;

// --- state ------------------------------------------------------------------

let state = 'idle';           // idle | running | paused | cleared | over
let won = false;
let score = 0;
let best = loadBest();
let level = 1;                // the hill, from 1
let reached = loadReached();
let lives = START_LIVES;
let course = null;            // { gates, trees, length, par }
let tally = { passed: 0, missed: 0, time: 0 }; // on this hill
let bonus = { time: 0, clean: 0, life: false }; // what the last hill paid at its finish
let note = null;              // { text, t }: a word on what just happened
let banner = 0;               // seconds left of the hill's name
let tracks = [];              // where the skis have been: { x, y }
let spray = [];               // flying snow: { x, y, vx, vy, t }, only for show

const skier = { x: COURSE_W / 2, y: 0, speed: 0, lean: 0, down: 0, grace: 0 };
const keys = { left: false, right: false, tuck: false };
const pointer = { x: null, tuck: false }; // where a mouse or finger points on the hill, if one does

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hill = () => HILLS[level - 1];
const tucking = () => keys.tuck || pointer.tuck;

// --- laying out a hill --------------------------------------------------------

/** Numbers from 0 to 1 that are the same every time for the same seed (mulberry32). */
function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Gates to the left and right by turns, never further across than a skier can carve. */
function layGates({ gates, half, swing: [least, most] }, random) {
    let middle = COURSE_W / 2;
    return Array.from({ length: gates }, (_, i) => {
        middle = clamp(middle + (random() * 2 - 1) * WANDER, COURSE_W / 2 - MAX_WANDER, COURSE_W / 2 + MAX_WANDER);
        const out = (least + random() * (most - least)) / 2;
        return {
            x: Math.round(middle + (i % 2 ? out : -out)),
            y: GATE_SPACING * (i + 1),
            half,
            color: i % 2 ? 'blue' : 'red',
            state: 'ahead',
        };
    });
}

/**
 * The way down the gates of someone who turns for the next one this many seconds after
 * passing the last, as { x, y } every LINE_STEP seconds.
 */
function lineThrough(gates, length, late) {
    const s = { x: COURSE_W / 2, y: 0, speed: 0 };
    const line = [];
    let next = 0;
    let wait = 0;
    while (s.y < length) {
        const dx = next < gates.length && wait <= 0 ? gates[next].x - s.x : 0;
        glide(s, Math.abs(dx) > AIM ? Math.sign(dx) : 0, false, LINE_STEP);
        wait -= LINE_STEP;
        if (next < gates.length && s.y >= gates[next].y) {
            next += 1;
            wait = late;
        }
        line.push({ x: s.x, y: s.y });
    }
    return line;
}

function plantTrees({ trees: wanted, half, room }, gates, length, way, random) {
    const reach = SKIER_R + TREE_HIT_R;
    const blocksWay = (t) => {
        const near = way.filter((p) => Math.abs(p.y - t.y) < reach).map((p) => p.x);
        return t.x > Math.min(...near) - reach - room && t.x < Math.max(...near) + reach + room;
    };
    const inGate = (t) => gates.some((g) => Math.abs(t.y - g.y) < 44 && Math.abs(t.x - g.x) < half + 12);
    const crowded = (t) => trees.some((o) => Math.abs(t.x - o.x) < TREE_GAP && Math.abs(t.y - o.y) < TREE_GAP);

    const trees = [];
    const lowest = length - 70;
    for (let tries = 0; trees.length < wanted && tries < 20000; tries++) {
        const t = {
            x: Math.round(TREE_EDGE + random() * (COURSE_W - 2 * TREE_EDGE)),
            y: Math.round(START_CLEAR + random() * (lowest - START_CLEAR)),
            size: 0.8 + random() * 0.5,
            hit: false,
        };
        if (!inGate(t) && !crowded(t) && !blocksWay(t)) trees.push(t);
    }
    return trees.sort((a, b) => a.y - b.y); // the nearer is drawn over the further
}

function buildCourse(n) {
    const plan = HILLS[n - 1];
    const random = randomFrom(Math.imul(n, 0x9e3779b1) ^ 0x5f356495);
    const length = plan.gates * GATE_SPACING + RUN_OUT;
    const gates = layGates(plan, random);
    const prompt = lineThrough(gates, length, 0);
    const way = [...prompt, ...lineThrough(gates, length, LATEST_TURN)];
    // Par is a clean run without a tuck, so every tuck is time gained.
    return { gates, trees: plantTrees(plan, gates, length, way, random), length, par: prompt.length * LINE_STEP };
}

const gatePoints = () => GATE_POINTS + (level - 1) * GATE_HILL_BONUS;

// --- the game -----------------------------------------------------------------

function loadHill(n) {
    level = n;
    course = buildCourse(n);
    tally = { passed: 0, missed: 0, time: 0 };
    note = null;
    banner = BANNER_TIME;
    tracks = [];
    spray = [];
    Object.assign(skier, { x: COURSE_W / 2, y: 0, speed: 0, lean: 0, down: 0, grace: 0 });
}

function dropIn(n) {
    loadHill(n);
    state = 'running';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    dropIn(n);
}

const nextHill = () => dropIn(level + 1);

function keepBest() {
    best = Math.max(best, loadBest(), score); // another tab may have done better
    if (best > 0) store.set(BEST_KEY, String(best));
}

function finishHill() {
    bonus = {
        time: Math.max(0, Math.round((course.par - tally.time) * TIME_BONUS_RATE)),
        clean: tally.missed ? 0 : CLEAN_BONUS,
        life: level < HILLS.length && lives < MAX_LIVES,
    };
    score += FINISH_BONUS + bonus.time + bonus.clean;
    if (level === HILLS.length) {
        won = true;
        endGame();
        return;
    }
    if (bonus.life) lives += 1;
    reached = Math.max(reached, loadReached(), level + 1);
    store.set(REACHED_KEY, String(reached));
    keepBest();
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}

// --- time ---------------------------------------------------------------------

/** Moves something on skis: dir is -1, 0 or 1. */
function glide(s, dir, tuck, dt) {
    const top = (tuck ? TUCK_MAX : BASE_MAX) - (dir ? STEER_DRAG : 0);
    s.speed = s.speed < top ? Math.min(top, s.speed + ACCEL * dt) : Math.max(top, s.speed - BRAKE * dt);
    s.x = clamp(s.x + dir * STEER_SPEED * dt, SKIER_R, COURSE_W - SKIER_R);
    s.y += s.speed * dt;
}

/** Which way the skier is being steered. A key has the last word over the pointer. */
function steering() {
    if (keys.left || keys.right) return keys.right - keys.left;
    if (pointer.x === null || Math.abs(pointer.x - skier.x) <= AIM) return 0;
    return Math.sign(pointer.x - skier.x);
}

function throwSnow(count) {
    for (let i = 0; i < count; i++) {
        spray.push({
            x: skier.x, y: skier.y, vx: (Math.random() - 0.5) * 220, vy: -Math.random() * 120, t: 0.4 + Math.random() * 0.5,
        });
    }
}

function moveSnow(dt) {
    for (const p of spray) {
        p.t -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
    }
    spray = spray.filter((p) => p.t > 0);
}

function passGates(from) {
    for (const g of course.gates) {
        if (g.state !== 'ahead' || g.y <= from || g.y > skier.y) continue;
        if (Math.abs(skier.x - g.x) <= g.half) {
            g.state = 'passed';
            tally.passed += 1;
            score += gatePoints();
            throwSnow(12);
        } else {
            g.state = 'missed';
            tally.missed += 1;
            tally.time += MISS_PENALTY;
            note = { text: `Missed a gate: +${MISS_PENALTY} s`, t: NOTE_TIME };
        }
    }
}

function hitTree() {
    const reach = SKIER_R + TREE_HIT_R;
    const tree = course.trees.find((t) => Math.abs(skier.x - t.x) < reach && Math.abs(skier.y - t.y) < reach);
    if (!tree) return;
    tree.hit = true;
    lives -= 1;
    Object.assign(skier, { down: CRASH_TIME, grace: GRACE_TIME, speed: 0, lean: 0 });
    throwSnow(26);
    if (lives <= 0) endGame();
}

function ski(dt) {
    const dir = steering();
    const from = skier.y;
    glide(skier, dir, tucking(), dt);
    skier.lean += (dir - skier.lean) * Math.min(1, dt * 10);
    if (!tracks.length || skier.y - tracks.at(-1).y > 8) tracks.push({ x: skier.x, y: skier.y });
    while (skier.y - tracks[0].y > 200) tracks.shift();
    passGates(from);
    if (skier.grace > 0) skier.grace -= dt;
    else hitTree();
}

function step(dt) {
    if (state !== 'running') return;
    tally.time += dt;
    banner = Math.max(0, banner - dt);
    if (note && (note.t -= dt) <= 0) note = null;
    moveSnow(dt);
    if (skier.down > 0) skier.down = Math.max(0, skier.down - dt);
    else ski(dt);
    if (state === 'running' && skier.y >= course.length) finishHill();
    updateHud();
}
