// Good Ground: the rules. Everything that moves is advanced by step(dt), in
// seconds; nothing here draws or reads the page.
//
// Birds cross the sky and let go of thistledown. What reaches the ground rolls to
// the watchtower and takes root there, and four on one side choke the field. The
// watchman's sling cannot reach the ground, so the sky has to be kept.

// --- The field, in units; draw.js scales them to the screen ---
const W = 600;
const GROUND_Y = 430;
const TOWER_X = W / 2;
const TOWER_HALF_W = 18;
const TOWER_TOP = 345;
const PIVOT_Y = TOWER_TOP - 12;     // the watchman's hand

// --- The sling ---
const SLING_LEN = 26;
const MAX_ANGLE = 1.3;              // radians from straight up
const TURN_START = 0.8;             // rad/s when a key goes down...
const TURN_SPEED = 3;               // ...and at full speed
const TURN_GAIN = 9;                // rad/s² between the two
const AIM_SPEED = 4;                // rad/s towards a click or a finger
const STONE_SPEED = 440;
const STONE_R = 4;
const MAX_STONES = 5;               // in the air at once
const THROW_WAIT = 0.16;            // seconds between stones

// --- Birds ---
const BIRDS = {
    // load: thistles carried; hits: stones it takes; pace: times the field's speed
    crow: { load: 2, hits: 1, pace: 1, points: 20, w: 40, h: 18, low: 60, high: 180 },
    swift: { load: 1, hits: 1, pace: 1.6, points: 30, w: 32, h: 14, low: 150, high: 220 },
    raven: { load: 3, hits: 2, pace: 0.8, points: 50, w: 56, h: 24, low: 50, high: 130 },
    dove: { load: 0, hits: 1, pace: 0.9, points: -50, w: 36, h: 18, low: 70, high: 200 },
};
const DROP_EVERY = 1.1;             // seconds between one bird's thistles
const EDGE_SAFE = 70;               // none dropped this near an edge...
const TOWER_SAFE = 45;              // ...or the middle of the tower
const FIRST_BIRD = 1;

// --- Thistles ---
const THISTLE_R = 11;
const THISTLE_FALL = 50;
const ROLL_SPEED = 34;
const ROOT_GAP = 12;                // from the tower to the first
const ROOT_STEP = 16;               // from one to the next
const ROOT_LIMIT = 4;               // this many on one side choke the field

// --- The game ---
const START_LIVES = 3;              // sowings
const EXTRA_LIFE_EVERY = 4;         // fields
const THISTLE_POINTS = 5;
const FOLD_POINTS = 5;              // for each "fold" of the harvest
const SOWING_POINTS = 500;          // for each sowing left at the very end
const STREAK_STEP = 5;              // hits in a row that raise the multiplier
const MAX_MULTIPLIER = 4;
const MAX_SLICE = 0.02;             // seconds; keeps fast things from skipping past each other

let state = 'idle';                 // idle, playing, paused, choked, cleared or over
let won = false;
let level = 1;                      // the field, from 1
let reached = loadReached();
let best = loadBest();
let score = 0;
let fieldScore = 0;                 // the score this field began with
let lives = START_LIVES;
let streak = 0;
let lastRooted = 0;                 // thistles rooted when the last field ended
let clock = 0;                      // seconds in this field, for the picture too

let sling = newSling();
let stones = [];
let birds = [];
let thistles = [];
let flock = [];                     // the birds still to come, last one first
let flockSize = 0;
let nextBird = 0;                   // seconds until it does
let wind = 0;
let leaving = [];                   // birds sent off; only a picture
let puffs = [];                     // bits of down and feather; only a picture

const field = () => FIELDS[level - 1];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Everything random goes through here (mulberry32), so a test can replay a field.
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

// ---------------------------------------------------------------------------
// Beginning and ending
// ---------------------------------------------------------------------------

function newSling() {
    return {
        angle: 0,         // from straight up, to the right if above zero
        dir: 0,           // the arrow keys: -1, 0 or 1
        speed: TURN_START,
        aim: null,        // the angle a click or a finger asked for
        throwing: false,  // held down
        owed: false,      // a click whose stone is not thrown yet
        wait: 0,
    };
}

/** All of a field's birds in a random order. */
function gatherFlock({ flock: counts }) {
    const all = Object.entries(counts).flatMap(([kind, n]) => Array(n).fill(kind));
    for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [all[i], all[j]] = [all[j], all[i]];
    }
    return all;
}

/** Lays out a field with nothing in the sky yet. */
function sowField(n) {
    level = n;
    // Keys held through a card between fields still count.
    sling = { ...newSling(), dir: sling.dir };
    stones = [];
    birds = [];
    thistles = [];
    leaving = [];
    puffs = [];
    flock = gatherFlock(field());
    flockSize = flock.length;
    nextBird = FIRST_BIRD;
    wind = field().wind;
    streak = 0;
    clock = 0;
}

function play() {
    state = 'playing';
    fieldScore = score;
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    sowField(n);
    play();
}

function nextField() {
    sowField(level + 1);
    play();
}

/** The same field again, without what was scored in it. */
function sowAgain() {
    score = fieldScore;
    sowField(level);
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

function countRooted(side) {
    return thistles.filter((t) => t.phase === 'root' && t.side === side).length;
}

/** What a field with this many thistles in it bears (Matthew 13:8). */
function foldFor(rooted) {
    if (rooted === 0) return 100;
    return rooted <= 2 ? 60 : 30;
}

function keepField() {
    lastRooted = countRooted('left') + countRooted('right');
    score += foldFor(lastRooted) * FOLD_POINTS;
    won = level === FIELDS.length;
    if (won) score += lives * SOWING_POINTS;
    else if (level % EXTRA_LIFE_EVERY === 0) lives++;
    reached = Math.max(reached, Math.min(level + 1, FIELDS.length));
    store.set(REACHED_KEY, reached);
    keepBest();
    state = won ? 'over' : 'cleared';
    showScreen(won ? 'won' : 'cleared');
    updateHud();
}

function loseField() {
    lastRooted = countRooted('left') + countRooted('right');
    lives--;
    streak = 0;
    state = lives > 0 ? 'choked' : 'over';
    if (state === 'over') keepBest();
    showScreen(state);
    updateHud();
}

// ---------------------------------------------------------------------------
// Things that happen
// ---------------------------------------------------------------------------

/** Throws a stone if one can be thrown, and says whether it was. */
function throwStone() {
    if (state !== 'playing' || sling.wait > 0 || stones.length >= MAX_STONES) return false;
    const sin = Math.sin(sling.angle);
    const cos = Math.cos(sling.angle);
    stones.push({
        x: TOWER_X + sin * SLING_LEN, y: PIVOT_Y - cos * SLING_LEN, vx: sin * STONE_SPEED, vy: -cos * STONE_SPEED,
    });
    sling.wait = THROW_WAIT;
    return true;
}

/** Turns the sling towards a point in the field. */
function aimAt(x, y) {
    sling.aim = clamp(Math.atan2(x - TOWER_X, PIVOT_Y - y), -MAX_ANGLE, MAX_ANGLE);
}

function addBird(kind, side = random() < 0.5 ? 'left' : 'right', y = between(BIRDS[kind].low, BIRDS[kind].high)) {
    const { load, hits, pace, w } = BIRDS[kind];
    const speed = field().speed * pace;
    birds.push({
        kind,
        x: side === 'left' ? -w : W + w,
        y,
        vx: side === 'left' ? speed : -speed,
        load,
        hits,
        drop: between(0.3, DROP_EVERY),
        flap: random() * 6,
    });
}

function addThistle(x, y) {
    thistles.push({ x, y, phase: 'float', side: null, sway: random() * 6, turn: 0 });
}

function puff(x, y, colour, n) {
    for (let i = 0; i < n; i++) {
        const a = random() * Math.PI * 2;
        const v = between(20, 90);
        puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: between(0.4, 0.9), colour });
    }
}

const multiplier = () => Math.min(MAX_MULTIPLIER, 1 + Math.floor(streak / STREAK_STEP));

/** Pays for a hit at the multiplier it was made with, then lengthens the streak. */
function payHit(points) {
    score += points * multiplier();
    streak++;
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
    stepSling(dt);
    stepFlock(dt);
    stepStones(dt);
    stepBirds(dt);
    stepThistles(dt);
    stepPicture(dt);
    if (countRooted('left') >= ROOT_LIMIT || countRooted('right') >= ROOT_LIMIT) loseField();
    else if (!flock.length && !birds.length && thistles.every((t) => t.phase === 'root')) keepField();
}

function stepSling(dt) {
    sling.wait = Math.max(0, sling.wait - dt);
    if (sling.dir) {
        sling.angle += sling.dir * sling.speed * dt;
        sling.speed = Math.min(TURN_SPEED, sling.speed + TURN_GAIN * dt);
    } else {
        sling.speed = TURN_START;
        if (sling.aim !== null) sling.angle += clamp(sling.aim - sling.angle, -AIM_SPEED * dt, AIM_SPEED * dt);
    }
    sling.angle = clamp(sling.angle, -MAX_ANGLE, MAX_ANGLE);

    const onAim = sling.aim === null || Math.abs(sling.aim - sling.angle) < 0.02;
    if ((sling.throwing || sling.owed) && onAim && throwStone()) sling.owed = false;
}

function stepFlock(dt) {
    nextBird -= dt;
    if (nextBird > 0 || !flock.length) return;
    addBird(flock.pop());
    nextBird = field().every * between(0.8, 1.2);
}

function stepStones(dt) {
    stones = stones.filter((s) => {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (hitSomething(s)) return false;
        if (s.x > -10 && s.x < W + 10 && s.y > -10) return true;
        streak = 0; // it hit nothing
        return false;
    });
}

function hitSomething(s) {
    const b = birds.find(({ kind, x, y }) => Math.abs(s.x - x) <= BIRDS[kind].w / 2 + STONE_R && Math.abs(s.y - y) <= BIRDS[kind].h / 2 + STONE_R);
    if (b) {
        hitBird(b);
        return true;
    }
    const reach = THISTLE_R + STONE_R;
    const t = thistles.find((o) => o.phase === 'float' && Math.hypot(s.x - o.x, s.y - (o.y - THISTLE_R)) <= reach);
    if (!t) return false;
    thistles.splice(thistles.indexOf(t), 1);
    puff(t.x, t.y - THISTLE_R, '#fff', 10);
    payHit(THISTLE_POINTS);
    return true;
}

function hitBird(b) {
    puff(b.x, b.y, b.kind === 'dove' ? '#fff' : '#3a3444', 7);
    b.hits--;
    if (b.hits > 0) { // a raven's first stone: no points, but no miss either
        streak++;
        return;
    }
    birds.splice(birds.indexOf(b), 1);
    leaving.push({ ...b, vx: b.vx * 1.5, vy: -170 });
    if (b.kind === 'dove') {
        score = Math.max(0, score + BIRDS.dove.points);
        streak = 0;
    } else {
        payHit(BIRDS[b.kind].points);
    }
}

function stepBirds(dt) {
    for (const b of birds) {
        b.x += b.vx * dt;
        b.flap += dt;
        b.drop -= dt;
        const clear = b.x > EDGE_SAFE && b.x < W - EDGE_SAFE && Math.abs(b.x - TOWER_X) > TOWER_SAFE;
        if (b.load && b.drop <= 0 && clear) {
            addThistle(b.x, b.y + BIRDS[b.kind].h / 2 + THISTLE_R);
            b.load--;
            b.drop = DROP_EVERY;
        }
    }
    birds = birds.filter((b) => (b.vx > 0 ? b.x < W + 60 : b.x > -60));
}

function stepThistles(dt) {
    for (const t of thistles) {
        if (t.phase === 'float') {
            t.x += wind * dt;
            t.y += THISTLE_FALL * dt;
            t.sway += dt * 1.8;
            if (t.y >= GROUND_Y) {
                t.y = GROUND_Y;
                t.phase = 'roll';
                t.side = t.x < TOWER_X ? 'left' : 'right';
            }
        } else if (t.phase === 'roll') {
            // Its place moves outwards as others take root before it.
            const out = TOWER_HALF_W + ROOT_GAP + countRooted(t.side) * ROOT_STEP;
            const gap = TOWER_X + (t.side === 'left' ? -out : out) - t.x;
            const move = clamp(gap, -ROLL_SPEED * dt, ROLL_SPEED * dt);
            t.x += move;
            t.turn += move / 9;
            if (move === gap) t.phase = 'root';
        }
    }
    // The wind can carry one right off the field.
    thistles = thistles.filter((t) => t.x > -THISTLE_R && t.x < W + THISTLE_R);
}

function stepPicture(dt) {
    for (const b of leaving) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.flap += dt * 1.6;
    }
    leaving = leaving.filter((b) => b.y > -40);
    for (const p of puffs) {
        p.age += dt;
        p.x += (p.vx + wind) * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 2 * dt;
        p.vy += (30 - p.vy) * dt * 2;
    }
    puffs = puffs.filter((p) => p.age < p.life);
}
