// As Birds Flying: the rules. Everything moves in step(ms); nothing here draws.
// Positions are centres, in units of a sky W wide that joins up at the sides.

const W = 700;
const WATER_Y = 476;
const CEILING = 16; // as high as the swallow can go
const LEDGE_H = 16;

// Units and milliseconds.
const TICK = 10; // the longest slice of time worked out in one go
const GRAVITY = 0.0016;
const FLAP = 0.44;
const MAX_UP = 0.75;
const MAX_FALL = 0.6;
const ACCEL = 0.0022;
const MAX_VX = 0.34;
const FRICTION = 0.0018;
const KNOCK = 0.26; // how hard two birds at one height are sent back

const HEIGHT_EDGE = 8; // this much higher wins a meeting
const START_LIVES = 3;
const EXTRA_LIFE_EVERY = 4;
const SHELTER_MS = 2000;
const SWING_MS = 7000;
const FLOOD_RATE = 0.0008; // units each ms

const EGG_H = 24;
const EGG_FALL = 0.3;
const EGG_FRESH_MS = 350; // a dropped egg gets clear of the swallow first
const ROW_POINTS = [250, 500, 750, 1000];
const AIR_POINTS = 250;
const ALL_SAFE_POINTS = 1000;
const LIFE_POINTS = 2000;

// above: how far over the swallow it tries to fly. rest: ms between flaps, at least.
const BIRDS = {
    raven: { points: 500, speed: 0.19, above: 0, rest: 420, w: 34, h: 28 },
    kite: { points: 750, speed: 0.17, above: 34, rest: 300, w: 40, h: 26 },
    hawk: { points: 1000, speed: 0.24, above: 6, rest: 260, w: 32, h: 26 },
};
const BIRD_FLAP = 0.34;
const BIRD_GLIDE = 0.15; // as fast as they sink
const BIRD_TOP = 40;     // lower than CEILING, so there is always room above one

let state = 'idle'; // idle | playing | paused | cleared | over
let won = false;
let level = 1;
let score = 0;
let lives = START_LIVES;
let best = loadBest();
let reached = loadReached();

let ledges = [];
let water = WATER_Y;
let clock = 0;     // ms since this place began
let waiting = [];  // birds still to come
let nextBird = 0;  // ms until the next
let birds = [];
let eggs = [];
let gathered = 0;  // eggs home in this place
let lost = 0;      // and in the water
let streak = 0;    // eggs since the last was lost
let effects = [];  // for the picture only

const input = { left: false, right: false };
const swallow = { x: 350, y: 300, w: 32, h: 30, vx: 0, vy: 0, facing: 1, ledge: null, shelter: 0, flapped: 1e9 };

const place = () => PLACES[level - 1];
const nestLedge = () => ledges[0];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Any x, brought back on to the sky. */
const acrossWrap = (x) => ((x % W) + W) % W;

/** The shorter way from one x to another, left being negative. */
const acrossTo = (from, to) => acrossWrap(to - from + W / 2) - W / 2;

const touching = (a, b) => Math.abs(acrossTo(a.x, b.x)) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

let seed = (Date.now() % 2147483646) + 1;
function seedRng(n) { seed = (n % 2147483646) + 1; }
function random() {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
}

// ---------------------------------------------------------------------------
// Places, lives and the end
// ---------------------------------------------------------------------------

/** Lays out a place. The menu shows one too, behind its card. */
function openPlace(n) {
    level = n;
    ledges = place().ledges.map(([x, y, w, swing = 0]) => ({ x, y, w, swing, home: x, moved: 0 }));
    water = WATER_Y;
    clock = 0;
    birds = [];
    eggs = [];
    effects = [];
    gathered = 0;
    lost = 0;
    streak = 0;
    waiting = flockFor(place());
    nextBird = 1200;
    toNest();
}

/** The flock in a random order, but always beginning with a raven. */
function flockFor({ flock }) {
    const rest = Object.entries(flock).flatMap(([kind, n]) => Array(n).fill(kind));
    const first = rest.shift();
    for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [first, ...rest];
}

function toNest() {
    const nest = nestLedge();
    Object.assign(swallow, {
        x: nest.x + nest.w / 2, y: nest.y - swallow.h / 2, vx: 0, vy: 0, ledge: nest, shelter: SHELTER_MS,
    });
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    openPlace(n);
    beginPlay();
}

function nextPlace() {
    openPlace(level + 1);
    beginPlay();
}

function beginPlay() {
    state = 'playing';
    hideOverlay();
    updateHud();
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state === 'paused') beginPlay();
}

function loseLife() {
    lives -= 1;
    streak = 0;
    addEffect('feathers', swallow.x, swallow.y);
    if (lives > 0) toNest();
    else endGame(false);
    updateHud();
}

function clearPlace() {
    if (lost === 0) score += ALL_SAFE_POINTS;
    if (level === PLACES.length) {
        score += lives * LIFE_POINTS;
        endGame(true);
        return;
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives += 1;
    reached = Math.max(reached, level + 1);
    store.set(REACHED_KEY, reached);
    state = 'cleared';
    keepBest();
    updateHud();
    showScreen('cleared');
}

function endGame(victory) {
    won = victory;
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function pay(points, x, y) {
    score += points;
    if (points) addEffect('points', x, y, { text: `+${points}` });
}

function addEffect(type, x, y, more = {}) {
    effects.push({ type, x, y, age: 0, ...more });
}

// ---------------------------------------------------------------------------
// Moving
// ---------------------------------------------------------------------------

function step(ms) {
    const ticks = Math.ceil(ms / TICK);
    for (let i = 0; i < ticks && state === 'playing'; i++) tick(ms / ticks);
    if (state === 'playing') updateHud();
}

function tick(ms) {
    clock += ms;
    moveLedges();
    if (place().flood) water = Math.max(place().flood, water - FLOOD_RATE * ms);
    moveSwallow(ms);
    if (swallow.y + swallow.h / 2 >= water) {
        addEffect('splash', swallow.x, water);
        loseLife();
        return;
    }
    sendBirds(ms);
    for (const b of birds) moveBird(b, ms);
    moveEggs(ms);
    meetBirds();
    gatherEggs();
    for (const e of effects) e.age += ms;
    effects = effects.filter((e) => e.age < 1200);
    if (state === 'playing' && !waiting.length && !birds.length && !eggs.length) clearPlace();
}

function moveLedges() {
    for (const l of ledges) {
        const x = l.home + l.swing * Math.sin((clock / SWING_MS) * 2 * Math.PI);
        l.moved = x - l.x;
        l.x = x;
    }
}

/** Moves a thing by its speed. One that falls on to a ledge stands there, and is carried. */
function glide(o, ms) {
    const feet = o.y + o.h / 2;
    o.x = acrossWrap(o.x + o.vx * ms + (o.ledge ? o.ledge.moved : 0));
    o.y += o.vy * ms;
    o.ledge = null;
    if (o.vy < 0) return;
    for (const l of ledges) {
        const over = Math.abs(acrossTo(l.x + l.w / 2, o.x)) < (l.w + o.w) / 2;
        if (over && feet <= l.y + 0.01 && o.y + o.h / 2 >= l.y) {
            o.y = l.y - o.h / 2;
            o.vy = 0;
            o.ledge = l;
            return;
        }
    }
}

function flap() {
    if (state !== 'playing') return;
    swallow.vy = Math.max(swallow.vy - FLAP, -MAX_UP);
    swallow.ledge = null;
    swallow.flapped = 0;
}

function moveSwallow(ms) {
    const s = swallow;
    const way = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (way) {
        s.vx = clamp(s.vx + way * ACCEL * ms, -MAX_VX, MAX_VX);
        s.facing = way;
    } else {
        s.vx = Math.sign(s.vx) * Math.max(0, Math.abs(s.vx) - FRICTION * ms);
    }
    s.vy = Math.min(s.vy + GRAVITY * ms, MAX_FALL);
    glide(s, ms);
    if (s.y < CEILING) {
        s.y = CEILING;
        s.vy = Math.max(0, s.vy);
    }
    s.shelter = Math.max(0, s.shelter - ms);
    s.flapped += ms;
}

// ---------------------------------------------------------------------------
// The other birds
// ---------------------------------------------------------------------------

function addBird(kind, x, y, points = BIRDS[kind].points) {
    const { w, h } = BIRDS[kind];
    const bird = {
        kind, x, y, w, h, points, vx: 0, vy: 0, facing: random() < 0.5 ? -1 : 1, ledge: null,
        boldness: place().bold, bold: false, think: 0, cruise: 150, flapped: 0, age: 0,
    };
    birds.push(bird);
    return bird;
}

/** Birds come down from the top of the sky, on the far side from the swallow. */
function sendBirds(ms) {
    nextBird -= ms;
    if (nextBird > 0 || !waiting.length || birds.length >= place().air) return;
    addBird(waiting.shift(), acrossWrap(swallow.x + W / 2 + (random() - 0.5) * 300), -20);
    nextBird = place().every;
}

function moveBird(b, ms) {
    const nature = BIRDS[b.kind];
    b.age += ms;
    b.flapped += ms;
    b.think -= ms;
    if (b.think <= 0) {
        b.think = 700 + random() * 900;
        b.bold = random() < b.boldness;
        b.cruise = 80 + random() * 250;
        if (!b.bold && random() < 0.25) b.facing = -b.facing;
    }
    const goal = clamp(b.bold ? swallow.y - nature.above : b.cruise, BIRD_TOP, water - 60);
    // On a ledge over the swallow it walks straight on until it is off the end.
    const walkingOff = b.ledge && goal > b.y + 20;
    const gap = acrossTo(b.x, swallow.x);
    if (b.bold && !walkingOff && Math.abs(gap) > 12) b.facing = Math.sign(gap);

    const top = nature.speed * place().pace;
    b.vx = clamp(b.vx + b.facing * 0.0011 * ms, -top, top);
    b.vy = Math.min(b.vy + GRAVITY * ms, BIRD_GLIDE);
    if (b.y > goal && b.flapped >= nature.rest) {
        b.vy = -BIRD_FLAP;
        b.flapped = 0;
    }
    glide(b, ms);
}

/** Whoever is higher has the better of it. At one height both are sent back. */
function meetBirds() {
    if (swallow.shelter > 0) return;
    for (const b of [...birds]) {
        if (!touching(swallow, b)) continue;
        const drop = b.y - swallow.y;
        if (drop > HEIGHT_EDGE) {
            birds.splice(birds.indexOf(b), 1);
            addEffect('leaving', b.x, b.y, { kind: b.kind, facing: b.facing });
            addEgg(b.x, b.y, EGG_FRESH_MS).vx = b.vx / 2;
            pay(b.points, b.x, b.y - 20);
            swallow.vy = Math.min(swallow.vy, -0.2);
        } else if (drop < -HEIGHT_EDGE) {
            loseLife();
            return;
        } else {
            const side = Math.sign(acrossTo(b.x, swallow.x)) || 1;
            swallow.vx = side * KNOCK;
            b.vx = -side * KNOCK;
            b.facing = -side;
            b.bold = false;
            b.think = 600;
        }
    }
}

// ---------------------------------------------------------------------------
// Eggs
// ---------------------------------------------------------------------------

function addEgg(x, y, fresh = 0) {
    const egg = { x, y, w: 20, h: EGG_H, vx: 0, vy: 0, ledge: null, lain: 0, fresh };
    eggs.push(egg);
    return egg;
}

function moveEggs(ms) {
    for (const e of [...eggs]) {
        e.fresh = Math.max(0, e.fresh - ms);
        e.vy = Math.min(e.vy + GRAVITY * ms, EGG_FALL);
        glide(e, ms);
        if (e.ledge) {
            e.vx = 0;
            e.lain += ms;
        }
        if (e.y + e.h / 2 >= water) {
            eggs.splice(eggs.indexOf(e), 1);
            lost += 1;
            streak = 0;
            addEffect('splash', e.x, water);
        } else if (e.lain >= place().snatch) {
            // This raven has been paid for already, so letting eggs lie earns nothing.
            eggs.splice(eggs.indexOf(e), 1);
            addBird('raven', e.x, e.y, 0);
        }
    }
}

function gatherEggs() {
    if (state !== 'playing') return;
    for (const e of [...eggs]) {
        if (e.fresh > 0 || !touching(swallow, e)) continue;
        eggs.splice(eggs.indexOf(e), 1);
        const row = ROW_POINTS[Math.min(streak, ROW_POINTS.length - 1)];
        streak += 1;
        gathered += 1;
        pay(row + (e.ledge ? 0 : AIR_POINTS), e.x, e.y - 16);
    }
}
