// A Hair's Breadth: the rules. Everything that moves is advanced by step(dt), in
// seconds; nothing here draws or reads the page.
//
// Cast-off clay goes up from the corners of the field and comes down again. A stone
// put on it breaks it. Five misses end the game.

// --- The sky, in units; draw.js scales them to the screen ---
const WIDTH = 700;
const HEIGHT = 500;                 // the top of the grass; below it a clay is lost

// --- Clay ---
const CLAYS = {
    // r: size; hits: stones it takes
    plate: { r: 16, hits: 1, points: 10 },
    cup: { r: 11, hits: 1, points: 20 },
    jar: { r: 21, hits: 2, points: 30 },
};
const GRAVITY = 380;                // units/s², before the range's pace
const LAUNCH_VY = [430, 520];       // units/s, likewise
const LAUNCH_VX = [120, 220];
const LAUNCH_X = 40;                // from either side
const JAR_KICK = 150;               // how fast a first stone sends a jar up again
const FIRST_LAUNCH = 0.8;           // seconds
const PAIR_REST = 1.3;              // a pair is followed by a longer wait

// --- Throwing ---
const HIT_SLOP = 8;                 // how far outside its edge a clay is still hit
const CENTRE = 0.3;                 // this part of the reach is a hair's breadth
const AIM_START = 160;              // units/s when an arrow key goes down...
const AIM_SPEED = 620;              // ...and at full speed
const AIM_GAIN = 1100;              // units/s² between the two

// --- Sparrows ---
const SPARROW_R = 15;
const SPARROW_SPEED = 120;
const SPARROW_COST = 30;

// --- The game ---
const MAX_MISSES = 5;
const CLEAN_POINTS = 300;           // for a range with nothing missed
const SPARE_POINTS = 200;           // for each miss unused at the very end
const STREAK_STEP = 5;              // hits in a row that raise the multiplier
const MAX_MULTIPLIER = 4;
const MAX_SLICE = 0.02;             // seconds

let state = 'idle';                 // idle, playing, paused, cleared or over
let won = false;
let level = 1;                      // the range, from 1
let reached = loadReached();
let best = loadBest();
let score = 0;
let misses = 0;
let missedHere = 0;                 // in this range
let forgiven = false;               // a miss was taken away when the last range ended
let streak = 0;
let clock = 0;                      // seconds in this range, for the picture

let clays = [];
let sparrows = [];
let launches = [];                  // what is still to go up, last one first; a pair is two kinds
let nextLaunch = 0;                 // seconds until it does
let wind = 0;
const aim = { x: WIDTH / 2, y: HEIGHT / 2, dx: 0, dy: 0, speed: AIM_START }; // dx, dy: the arrow keys

let shards = [];                    // broken clay; only a picture
let stones = [];                    // where stones have just gone; only a picture
let notes = [];                     // points, written in the sky; only a picture

const range = () => RANGES[level - 1];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Everything random goes through here (mulberry32), so a test can replay a range.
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
const anySide = () => (random() < 0.5 ? 'left' : 'right');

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

/** A range's clays and sparrows in a random order, some of the clays in pairs. */
function planLaunches({ clays: counts, sparrows: birds, pairs }) {
    const kinds = shuffle(Object.entries(counts).flatMap(([kind, n]) => Array(n).fill(kind)));
    const plan = Array.from({ length: pairs }, () => kinds.splice(0, 2));
    for (const kind of kinds) plan.push([kind]);
    for (let i = 0; i < birds; i++) plan.push(['sparrow']);
    return shuffle(plan);
}

/** Lays out a range with nothing in the sky yet. */
function layRange(n) {
    level = n;
    clays = [];
    sparrows = [];
    shards = [];
    stones = [];
    notes = [];
    launches = planLaunches(range());
    nextLaunch = FIRST_LAUNCH;
    wind = range().wind;
    missedHere = 0;
    streak = 0;
    clock = 0;
}

function play() {
    state = 'playing';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    misses = 0;
    won = false;
    layRange(n);
    play();
}

function nextRange() {
    layRange(level + 1);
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

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function clearRange() {
    if (missedHere === 0) score += CLEAN_POINTS;
    won = level === RANGES.length;
    forgiven = !won && misses > 0;
    if (won) score += (MAX_MISSES - misses) * SPARE_POINTS;
    else if (forgiven) misses--;
    reached = Math.max(reached, Math.min(level + 1, RANGES.length));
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

/** Clays still to go up or in the air. */
const clayCount = () => clays.length + launches.flat().filter((kind) => kind !== 'sparrow').length;

function launch(kind, side = anySide()) {
    const { pace } = range();
    const inward = side === 'left' ? 1 : -1;
    clays.push({
        kind,
        x: side === 'left' ? LAUNCH_X : WIDTH - LAUNCH_X,
        y: HEIGHT - 8,
        vx: inward * between(...LAUNCH_VX) * pace,
        vy: -between(...LAUNCH_VY) * pace,
        hits: CLAYS[kind].hits,
        turn: 0,
        spin: inward * between(1, 5),
    });
}

function addSparrow(side = anySide()) {
    sparrows.push({
        x: side === 'left' ? -SPARROW_R : WIDTH + SPARROW_R,
        y: between(80, 260),
        vx: side === 'left' ? SPARROW_SPEED : -SPARROW_SPEED,
        vy: 0,
        flap: random() * 6,
        startled: false,
    });
}

const multiplier = () => Math.min(MAX_MULTIPLIER, 1 + Math.floor(streak / STREAK_STEP));

/** Pays for a hit at the multiplier it was made with, then lengthens the streak. */
function payHit(points) {
    const pay = points * multiplier();
    score += pay;
    streak++;
    return pay;
}

/**
 * Throws a stone at a point; it is there at once. Says whether it hit clay. `least`
 * is the shortest reach any clay is given, for a finger, which cannot point finely.
 */
function fireAt(x, y, least = 0) {
    if (state !== 'playing') return false;
    let clay = null;
    let near = Infinity;
    let reach = 0;
    for (const c of clays) {
        const far = Math.hypot(x - c.x, y - c.y);
        const allowed = Math.max(CLAYS[c.kind].r + HIT_SLOP, least);
        if (far <= allowed && far < near) [clay, near, reach] = [c, far, allowed];
    }
    stones.push({ x, y, hit: !!clay, age: 0 });
    if (clay) {
        hitClay(clay, near <= reach * CENTRE);
    } else {
        streak = 0;
        const bird = sparrows.find((b) => !b.startled && Math.hypot(x - b.x, y - b.y) <= SPARROW_R);
        if (bird) startle(bird);
    }
    updateHud();
    return !!clay;
}

function hitClay(c, centred) {
    const { r, points } = CLAYS[c.kind];
    c.hits--;
    if (c.hits > 0) { // a jar's first stone: no points yet, but no miss either
        streak++;
        c.vy = Math.min(c.vy, -JAR_KICK * range().pace);
        breakUp(c, 4);
        return;
    }
    clays.splice(clays.indexOf(c), 1);
    breakUp(c, 6 + Math.round(r / 2));
    const pay = payHit(centred ? points * 2 : points);
    notes.push({ x: c.x, y: c.y - r, text: centred ? `Hair’s breadth! +${pay}` : `+${pay}`, good: centred, age: 0 });
}

function startle(b) {
    b.startled = true;
    b.vx *= 2;
    b.vy = -170;
    const cost = Math.min(score, SPARROW_COST);
    score -= cost;
    notes.push({ x: b.x, y: b.y - SPARROW_R, text: `Sparrow! −${cost}`, good: false, age: 0 });
}

function breakUp({ kind, x, y, vx, vy }, n) {
    for (let i = 0; i < n; i++) {
        const a = random() * Math.PI * 2;
        const v = between(40, 200);
        shards.push({
            kind, x, y, vx: vx * 0.4 + Math.cos(a) * v, vy: vy * 0.4 + Math.sin(a) * v,
            size: between(3, 7), turn: a, spin: between(-9, 9), age: 0,
        });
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
    clock += dt;
    stepAim(dt);
    stepLaunches(dt);
    stepClays(dt);
    stepSparrows(dt);
    stepPicture(dt);
    if (misses >= MAX_MISSES) endGame();
    else if (!launches.length && !clays.length) clearRange();
}

function stepAim(dt) {
    if (!aim.dx && !aim.dy) {
        aim.speed = AIM_START;
        return;
    }
    const far = (aim.speed * dt) / Math.hypot(aim.dx, aim.dy); // no quicker on the slant
    aim.x = clamp(aim.x + aim.dx * far, 0, WIDTH);
    aim.y = clamp(aim.y + aim.dy * far, 0, HEIGHT);
    aim.speed = Math.min(AIM_SPEED, aim.speed + AIM_GAIN * dt);
}

function stepLaunches(dt) {
    nextLaunch -= dt;
    if (nextLaunch > 0 || !launches.length) return;
    const kinds = launches.pop();
    if (kinds[0] === 'sparrow') addSparrow();
    else if (kinds.length === 1) launch(kinds[0]);
    else kinds.forEach((kind, i) => launch(kind, i ? 'right' : 'left'));
    nextLaunch = range().every * between(0.85, 1.15) * (kinds.length > 1 ? PAIR_REST : 1);
}

function stepClays(dt) {
    const pull = GRAVITY * range().pace ** 2;
    clays = clays.filter((c) => {
        c.vx += wind * dt;
        c.vy += pull * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.turn += c.spin * dt;
        const { r } = CLAYS[c.kind];
        if (c.y - r <= HEIGHT && c.x + r >= 0 && c.x - r <= WIDTH) return true;
        if (misses < MAX_MISSES) misses++;
        missedHere++;
        streak = 0;
        notes.push({ x: clamp(c.x, 40, WIDTH - 40), y: Math.min(c.y, HEIGHT) - 24, text: 'Missed', good: false, age: 0 });
        return false;
    });
}

function stepSparrows(dt) {
    for (const b of sparrows) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.flap += dt * (b.startled ? 2 : 1);
    }
    sparrows = sparrows.filter((b) => b.y > -40 && (b.vx > 0 ? b.x < WIDTH + 40 : b.x > -40));
}

const SHARD_LIFE = 0.8;
const STONE_LIFE = 0.25;
const NOTE_LIFE = 0.9;

function stepPicture(dt) {
    for (const s of shards) {
        s.vy += GRAVITY * 1.5 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.turn += s.spin * dt;
    }
    for (const list of [shards, stones, notes]) for (const p of list) p.age += dt;
    shards = shards.filter((s) => s.age < SHARD_LIFE);
    stones = stones.filter((s) => s.age < STONE_LIFE);
    notes = notes.filter((n) => n.age < NOTE_LIFE);
}
