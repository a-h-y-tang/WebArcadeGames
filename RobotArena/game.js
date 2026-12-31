// Dan's Rearguard: the state of a game, and step(), which moves it on.
//
// The watchman walks and slings at once, each any way he likes, while beasts come
// at him from every side. ui.js calls setMove() and setSling(); draw.js only looks.

const WATCHMAN_R = 10;
const WALK_SPEED = 190;         // pixels a second, like every speed here
const STONE_R = 3;
const STONE_SPEED = 430;
const SLING_WAIT = 0.14;        // seconds between stones
const VENOM_R = 4;
const VENOM_SPEED = 210;
const SPIT_WAIT = 2.2;
const STRAGGLER_R = 8;
const STRAGGLER_SPEED = 34;

const LIVES = 3;
const SAFE_AFTER_FALL = 2;      // seconds in which nothing can harm him...
const SAFE_AT_START = 1.5;      // ...and at the start of a place
const GATHER_POINTS = 100;      // for the first straggler at a place, then 200, 300...
const MAX_CHAIN = 10;
const LIFE_POINTS = 500;        // for each life left at the end
const REST = 1.5;               // seconds between a place cleared and the next
const CLEARANCE = 110;          // nothing starts closer to him than this
const NOTE_TIME = 3;            // how long a place's name stays on the board

const SLICE = 1 / 120;          // step() moves on in pieces no longer than this

// state: 'idle' | 'running' | 'paused' | 'over' | 'won'
let state = 'idle';
let score = 0;
let lives = LIVES;
let place = 0;                  // from 0
let chain = 0;                  // stragglers brought in at this place
let clearFor = 0;               // seconds since the last beast here was driven off
let slingIn = 0;                // seconds until the next stone can go
let noteFor = 0;                // seconds left to show the place's name
let best = loadBest();
let reached = loadReached();

const watchman = { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0, aimX: 0, aimY: -1, safe: 0 };
const move = { x: 0, y: 0 };    // the way he is told to walk, and to sling: any length
const sling = { x: 0, y: 0 };
const beasts = [];
const stones = [];
const venom = [];
const stragglers = [];
const fleeing = [];             // beasts driven off, and dust: only for show
const dust = [];

let random = Math.random;
/** Makes every later choice of the game repeatable. For the tests. */
function seedRandom(seed) {
    let a = seed >>> 0;
    random = () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const between = (lo, hi) => lo + random() * (hi - lo);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const remove = (list, item) => { list.splice(list.indexOf(item), 1); };

/** The direction of (x, y) with a length of 1, or of 0 if it has none. */
function unit(x, y) {
    const length = Math.hypot(x, y);
    return length ? [x / length, y / length] : [0, 0];
}

function randomWay(speed) {
    const angle = between(0, Math.PI * 2);
    return [Math.cos(angle) * speed, Math.sin(angle) * speed];
}

function keepInside(o, r) {
    o.x = Math.max(EDGE + r, Math.min(WIDTH - EDGE - r, o.x));
    o.y = Math.max(EDGE + r, Math.min(HEIGHT - EDGE - r, o.y));
}

const isOutside = ({ x, y }) => x <= EDGE || x >= WIDTH - EDGE || y <= EDGE || y >= HEIGHT - EDGE;

function setMove(x, y) { Object.assign(move, { x, y }); }
function setSling(x, y) { Object.assign(sling, { x, y }); }

// ---------------------------------------------------------------------------
// Who and what is on the field
// ---------------------------------------------------------------------------

function spawnBeast(kind, x, y) {
    const spec = KINDS[kind];
    const speed = spec.speed + place * spec.gain;
    const [vx, vy] = randomWay(speed);
    const beast = {
        kind, x, y, vx, vy, speed,
        r: spec.r,
        hits: spec.hits,
        sway: between(0, Math.PI * 2), // where it is in its weaving walk
        spitIn: between(0.4, SPIT_WAIT),
        goal: { x, y },                // an adder's next resting place
        goalIn: between(1, 3),
    };
    beasts.push(beast);
    return beast;
}

function spawnStraggler(x, y) {
    const [vx, vy] = randomWay(STRAGGLER_SPEED);
    const straggler = {
        x, y, vx, vy,
        r: STRAGGLER_R,
        look: stragglers.length % 4,
        turnIn: between(0.8, 2.2),
        stride: between(0, Math.PI * 2),
    };
    stragglers.push(straggler);
    return straggler;
}

function spawnVenom(x, y, vx, vy) { venom.push({ x, y, vx, vy }); }

function throwStone(x, y, dx, dy) {
    const stone = { x, y, vx: dx * STONE_SPEED, vy: dy * STONE_SPEED };
    stones.push(stone);
    return stone;
}

function raiseDust(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const [vx, vy] = randomWay(between(30, 130));
        dust.push({ x, y, vx, vy, color, life: between(0.25, 0.6) });
    }
}

/** A spot inside the edges and not close to the watchman. */
function freeSpot(r) {
    for (;;) {
        const spot = { x: between(EDGE + r, WIDTH - EDGE - r), y: between(EDGE + r, HEIGHT - EDGE - r) };
        if (distance(spot, watchman) >= CLEARANCE) return spot;
    }
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function enterPlace(number) {
    place = number;
    for (const list of [beasts, stragglers, stones, venom, fleeing]) list.length = 0;
    chain = 0;
    clearFor = 0;
    noteFor = NOTE_TIME;
    watchman.safe = Math.max(watchman.safe, SAFE_AT_START);
    for (const [kind, count] of Object.entries(PLACES[number].beasts)) {
        for (let i = 0; i < count; i++) {
            const { x, y } = freeSpot(KINDS[kind].r);
            spawnBeast(kind, x, y);
        }
    }
    for (let i = 0; i < PLACES[number].stragglers; i++) {
        const { x, y } = freeSpot(STRAGGLER_R);
        spawnStraggler(x, y);
    }
    showPlace();
}

function standInMiddle() {
    Object.assign(watchman, { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0 });
}

function startGame(number = 0) {
    state = 'running';
    score = 0;
    lives = LIVES;
    slingIn = 0;
    dust.length = 0;
    standInMiddle();
    Object.assign(watchman, { aimX: 0, aimY: -1, safe: 0 });
    hideOverlay();
    arrive(number);
}

/** Enters a place in play, and remembers that it has been reached. */
function arrive(number) {
    if (number + 1 > reached) {
        reached = number + 1;
        saveReached(reached);
    }
    enterPlace(number);
    announce(`${PLACES[number].name}. ${PLACES[number].note}.`);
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

function endGame() {
    state = 'over';
    showScreen('over');
}

function winGame() {
    score += lives * LIFE_POINTS;
    state = 'won';
    showScreen('won');
}

/** He is knocked down, and gets up in the middle. The beasts stay as they were. */
function loseLife() {
    lives -= 1;
    raiseDust(watchman.x, watchman.y, '#f7ead0', 24);
    venom.length = 0;
    standInMiddle();
    watchman.safe = SAFE_AFTER_FALL;
    if (lives <= 0) endGame();
}

/** One stone's worth. Enough of them and the beast runs away. */
function hitBeast(beast) {
    beast.hits -= 1;
    raiseDust(beast.x, beast.y, '#f3dfb4', beast.hits > 0 ? 4 : 10);
    if (beast.hits > 0) return;
    remove(beasts, beast);
    score += KINDS[beast.kind].points;
    const [dx, dy] = unit(beast.x - watchman.x, beast.y - watchman.y);
    fleeing.push({ ...beast, vx: dx * 260, vy: dy * 260, life: 0.8 });
}

function gather(straggler) {
    remove(stragglers, straggler);
    chain = Math.min(chain + 1, MAX_CHAIN);
    score += GATHER_POINTS * chain;
    raiseDust(straggler.x, straggler.y, '#ffe9a0', 12);
}

// ---------------------------------------------------------------------------
// Moving on
// ---------------------------------------------------------------------------

function stepWatchman(dt) {
    const [dx, dy] = unit(move.x, move.y);
    watchman.vx = dx * WALK_SPEED;
    watchman.vy = dy * WALK_SPEED;
    watchman.x += watchman.vx * dt;
    watchman.y += watchman.vy * dt;
    keepInside(watchman, WATCHMAN_R);
    watchman.safe = Math.max(0, watchman.safe - dt);

    slingIn = Math.max(0, slingIn - dt);
    const [ax, ay] = unit(sling.x, sling.y);
    if (!ax && !ay) return;
    watchman.aimX = ax;
    watchman.aimY = ay;
    if (slingIn > 0) return;
    slingIn = SLING_WAIT;
    throwStone(watchman.x + ax * (WATCHMAN_R + 4), watchman.y + ay * (WATCHMAN_R + 4), ax, ay);
}

function stepStones(dt) {
    const wind = PLACES[place].wind || 0;
    for (const stone of [...stones]) {
        stone.vx += wind * dt;
        stone.x += stone.vx * dt;
        stone.y += stone.vy * dt;
        const struck = beasts.find((b) => distance(stone, b) <= b.r + STONE_R);
        if (struck) hitBeast(struck);
        if (struck || isOutside(stone)) remove(stones, stone);
    }
}

const WALKS = {
    /** Straight for him, weaving a little so that they do not come in a line. */
    scorpion(beast, dt) {
        const [dx, dy] = unit(watchman.x - beast.x, watchman.y - beast.y);
        beast.sway += dt * 3;
        const side = 0.25 * Math.sin(beast.sway);
        beast.vx = (dx - dy * side) * beast.speed;
        beast.vy = (dy + dx * side) * beast.speed;
    },
    /** For where he will be in a quarter of a second. */
    wolf(beast) {
        const [dx, dy] = unit(watchman.x + watchman.vx * 0.25 - beast.x, watchman.y + watchman.vy * 0.25 - beast.y);
        beast.vx = dx * beast.speed;
        beast.vy = dy * beast.speed;
    },
    /** Slowly from one resting place to another, spitting at him as it goes. */
    adder(beast, dt) {
        beast.goalIn -= dt;
        if (beast.goalIn <= 0) {
            beast.goalIn = between(1.5, 3.5);
            beast.goal = { x: between(EDGE + beast.r, WIDTH - EDGE - beast.r), y: between(EDGE + beast.r, HEIGHT - EDGE - beast.r) };
        }
        const pace = distance(beast, beast.goal) > 2 ? beast.speed : 0;
        const [dx, dy] = unit(beast.goal.x - beast.x, beast.goal.y - beast.y);
        beast.vx = dx * pace;
        beast.vy = dy * pace;
        beast.spitIn -= dt;
        if (beast.spitIn <= 0) {
            beast.spitIn = SPIT_WAIT;
            const [sx, sy] = unit(watchman.x - beast.x, watchman.y - beast.y);
            spawnVenom(beast.x, beast.y, sx * VENOM_SPEED, sy * VENOM_SPEED);
        }
    },
    /** Straight on, and back again from the edge. */
    ostrich(beast) { turnAtEdge(beast); },
};

function turnAtEdge(o) {
    if (o.x <= EDGE + o.r) o.vx = Math.abs(o.vx);
    if (o.x >= WIDTH - EDGE - o.r) o.vx = -Math.abs(o.vx);
    if (o.y <= EDGE + o.r) o.vy = Math.abs(o.vy);
    if (o.y >= HEIGHT - EDGE - o.r) o.vy = -Math.abs(o.vy);
}

/** Eases a beast away from any it overlaps, so that a pack does not become one blob. */
function spreadOut(beast, dt) {
    for (const other of beasts) {
        const reach = beast.r + other.r;
        const apart = distance(beast, other);
        if (other === beast || apart >= reach) continue;
        const [dx, dy] = unit(beast.x - other.x, beast.y - other.y);
        const push = (1 - apart / reach) * 60 * dt;
        beast.x += dx * push;
        beast.y += dy * push;
    }
}

function stepBeasts(dt) {
    for (const beast of beasts) {
        WALKS[beast.kind](beast, dt);
        beast.x += beast.vx * dt;
        beast.y += beast.vy * dt;
        spreadOut(beast, dt);
        keepInside(beast, beast.r);
    }
}

function stepVenom(dt) {
    for (const drop of [...venom]) {
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
        if (isOutside(drop)) remove(venom, drop);
    }
}

function stepStragglers(dt) {
    for (const one of [...stragglers]) {
        one.turnIn -= dt;
        if (one.turnIn <= 0) {
            one.turnIn = between(0.8, 2.2);
            [one.vx, one.vy] = randomWay(STRAGGLER_SPEED);
        }
        one.stride += dt * 8;
        one.x += one.vx * dt;
        one.y += one.vy * dt;
        turnAtEdge(one);
        keepInside(one, one.r);
        if (distance(one, watchman) <= one.r + WATCHMAN_R) gather(one);
    }
}

function stepShow(dt) {
    noteFor = Math.max(0, noteFor - dt);
    for (const list of [dust, fleeing]) {
        for (const o of [...list]) {
            o.x += o.vx * dt;
            o.y += o.vy * dt;
            o.life -= dt;
            if (o.life <= 0) remove(list, o);
        }
    }
}

function slice(dt) {
    stepWatchman(dt);
    stepStones(dt);
    stepBeasts(dt);
    stepVenom(dt);
    stepStragglers(dt);
    stepShow(dt);

    const harmed = beasts.some((b) => distance(b, watchman) <= b.r + WATCHMAN_R)
        || venom.some((v) => distance(v, watchman) <= VENOM_R + WATCHMAN_R);
    if (harmed && watchman.safe <= 0) {
        loseLife();
        if (state !== 'running') return;
    }

    if (beasts.length) return;
    clearFor += dt;
    if (clearFor < REST) return;
    if (place + 1 < PLACES.length) arrive(place + 1);
    else winGame();
}

/** Moves the game on by dt seconds. */
function step(dt) {
    const slices = Math.ceil(dt / SLICE - 1e-6);
    for (let i = 0; i < slices && state === 'running'; i++) slice(dt / slices);
}
