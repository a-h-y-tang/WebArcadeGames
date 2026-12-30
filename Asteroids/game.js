// Ice Like Morsels: the rules. All state, and step(ms), which moves it on. It
// draws nothing, and touches the page only through showScreen, hideOverlay and
// updateHud in ui.js.

const WIDTH = 500;
const HEIGHT = 500;
const TICK = 10; // the longest single step: a handful moves 8 at most, less than any floe is wide

// Distances are in units, times in ms and angles in radians, 0 pointing up.
const BOAT_R = 12;
const TURN_SPEED = 0.005;
const ROW_FORCE = 0.0005;
const DRAG = 0.0006;
const MAX_SPEED = 0.35;
const WIND_FORCE = 0.00002;  // a twenty-fifth of a rower, so rowing always wins
const WIND_TURN = 0.0006;    // how fast a turning wind goes round

const SALT_SPEED = 0.45;
const SALT_LIFE = 900;
const MAX_THROWS = 5;        // on the water at once
const THROW_GAP = 180;
const SPREAD_MS = 8000;      // three handfuls a throw, after the cruse
const SPREAD_ANGLE = 0.22;

// By size: 3 is large, 1 is small.
const FLOE_R = { 1: 14, 2: 26, 3: 46 };
const FLOE_SCORE = { 1: 100, 2: 50, 3: 20 };
const FLOE_SPEED = 0.045;
const BREAK_SPEED = 1.4;     // a piece against a large floe
const KINDS = {
    white: { hits: 1, pays: 1, curve: 0 },
    blue: { hits: 2, pays: 2, curve: 0 },
    green: { hits: 1, pays: 1, curve: 0.0005 },
};
const CLEAR_OF_BOAT = 140;   // from the middle, where no floe starts

const CRUSE_R = 12;
const CRUSE_AFTER = 7000;
const CRUSE_LIFE = 14000;
const CRUSE_SPEED = 0.03;
const CRUSE_POINTS = 50;

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;
const SAFE_MS = 2000;        // at the start of a water, and after losing a life
const WATER_POINTS = 100;    // times the water's number
const LIFE_POINTS = 500;     // a life left after the last water

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The short way from a to b on a water whose edges meet. */
const across = (a, b) => ((((b - a + WIDTH / 2) % WIDTH) + WIDTH) % WIDTH) - WIDTH / 2;
const apart = (a, b) => Math.hypot(across(a.x, b.x), across(a.y, b.y));

let state = 'idle'; // idle, running, paused, cleared, over
let won = false;
let level = 1;
let score = 0;
let lives = START_LIVES;
let best = loadBest();
let reached = loadReached();

let boat, salt, floes, cruse, splashes;
let safe, fireTimer, asked, cruseTimer, spread, windAngle, random;

const keys = { left: false, right: false, row: false, fire: false };
let aim = null; // where a finger or the mouse is on the water, or null

const water = () => WATERS[level - 1];

/** A small seeded generator, so the same water always starts the same way. */
function seeded(seed) {
    let a = seed * 7919;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// Setting out
// ---------------------------------------------------------------------------

function makeFloe(x, y, size, kind = 'white', vx = 0, vy = 0) {
    return {
        x, y, vx, vy, size, kind,
        r: FLOE_R[size],
        hits: KINDS[kind].hits,
        curve: KINDS[kind].curve * (random() < 0.5 ? -1 : 1),
        turn: 0,
        spin: (random() - 0.5) * 0.0012,
        shape: Array.from({ length: 11 }, () => 0.86 + random() * 0.22),
    };
}

function setFloes() {
    const speed = FLOE_SPEED * water().pace;
    const list = [];
    for (const [kind, count] of Object.entries(water().floes)) {
        for (let i = 0; i < count; i++) {
            const at = {};
            do {
                at.x = random() * WIDTH;
                at.y = random() * HEIGHT;
            } while (apart(at, boat) < CLEAR_OF_BOAT);
            const way = random() * Math.PI * 2;
            list.push(makeFloe(at.x, at.y, 3, kind, Math.cos(way) * speed, Math.sin(way) * speed));
        }
    }
    return list;
}

function putBoat() {
    boat = { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0, angle: 0 };
    safe = SAFE_MS;
}

function loadWater(n) {
    level = n;
    random = seeded(n);
    putBoat();
    floes = setFloes();
    salt = [];
    splashes = [];
    cruse = null;
    cruseTimer = CRUSE_AFTER;
    spread = fireTimer = 0;
    asked = false;
    const { wind } = water();
    windAngle = Array.isArray(wind) ? Math.atan2(wind[1], wind[0]) : 0;
}

// ---------------------------------------------------------------------------
// Play
// ---------------------------------------------------------------------------

function throwSalt() {
    const wide = spread > 0;
    // Throws are counted by their middle handful, however wide they were.
    if (fireTimer > 0 || salt.filter((s) => !s.side).length >= MAX_THROWS) return;
    for (const off of wide ? [0, -SPREAD_ANGLE, SPREAD_ANGLE] : [0]) {
        const dx = Math.sin(boat.angle + off);
        const dy = -Math.cos(boat.angle + off);
        salt.push({
            x: boat.x + dx * BOAT_R,
            y: boat.y + dy * BOAT_R,
            vx: dx * SALT_SPEED + boat.vx,
            vy: dy * SALT_SPEED + boat.vy,
            life: SALT_LIFE,
            side: off !== 0,
        });
    }
    fireTimer = THROW_GAP;
    asked = false;
}

/** Throws if it is time to. A tap that came too soon waits in `asked`. */
function throwIfReady() {
    if (state === 'running' && (keys.fire || asked)) throwSalt();
}

function holdFire(on) {
    if (on && !keys.fire) asked = true;
    keys.fire = on;
    throwIfReady();
}

function drift(thing, dt) {
    thing.x = (thing.x + thing.vx * dt + WIDTH) % WIDTH;
    thing.y = (thing.y + thing.vy * dt + HEIGHT) % HEIGHT;
}

function driftFloes(dt) {
    for (const f of floes) {
        if (f.curve) {
            const cos = Math.cos(f.curve * dt);
            const sin = Math.sin(f.curve * dt);
            [f.vx, f.vy] = [f.vx * cos - f.vy * sin, f.vx * sin + f.vy * cos];
        }
        f.turn += f.spin * dt;
        drift(f, dt);
    }
}

function moveBoat(dt) {
    let turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (turn) {
        turn *= TURN_SPEED * dt;
    } else if (aim && Math.hypot(aim.x - boat.x, aim.y - boat.y) > BOAT_R) {
        // Straight at it as the player sees it, never the way round an edge.
        const want = Math.atan2(aim.x - boat.x, boat.y - aim.y);
        const by = Math.atan2(Math.sin(want - boat.angle), Math.cos(want - boat.angle));
        turn = clamp(by, -TURN_SPEED * dt, TURN_SPEED * dt);
    }
    boat.angle += turn;

    if (keys.row) {
        boat.vx += Math.sin(boat.angle) * ROW_FORCE * dt;
        boat.vy -= Math.cos(boat.angle) * ROW_FORCE * dt;
    }
    if (water().wind) {
        if (water().wind === 'turning') windAngle += WIND_TURN * dt;
        boat.vx += Math.cos(windAngle) * WIND_FORCE * dt;
        boat.vy += Math.sin(windAngle) * WIND_FORCE * dt;
    }
    const speed = Math.hypot(boat.vx, boat.vy);
    const keep = (1 - DRAG * dt) * (speed > MAX_SPEED ? MAX_SPEED / speed : 1);
    boat.vx *= keep;
    boat.vy *= keep;
    drift(boat, dt);
}

function hitFloe(f) {
    splashes.push({ x: f.x, y: f.y, r: f.r, age: 0 });
    f.hits--;
    if (f.hits > 0) return; // cracked
    floes.splice(floes.indexOf(f), 1);
    score += FLOE_SCORE[f.size] * KINDS[f.kind].pays;
    if (f.size === 1) return;
    const speed = FLOE_SPEED * water().pace * BREAK_SPEED;
    const way = random() * Math.PI * 2;
    for (const off of [-0.6, 0.6]) {
        floes.push(makeFloe(f.x, f.y, f.size - 1, f.kind, Math.cos(way + off) * speed, Math.sin(way + off) * speed));
    }
}

function moveSalt(dt) {
    salt = salt.filter((s) => {
        s.life -= dt;
        drift(s, dt);
        const f = s.life > 0 && floes.find((floe) => apart(s, floe) < floe.r);
        if (f) hitFloe(f);
        return s.life > 0 && !f;
    });
}

function moveCruse(dt) {
    if (!cruse) {
        if (cruseTimer <= 0) return; // it comes once
        cruseTimer -= dt;
        if (cruseTimer > 0) return;
        const way = random() * Math.PI * 2;
        cruse = {
            x: random() * WIDTH, y: random() * HEIGHT,
            vx: Math.cos(way) * CRUSE_SPEED, vy: Math.sin(way) * CRUSE_SPEED,
            life: CRUSE_LIFE,
        };
        return;
    }
    cruse.life -= dt;
    drift(cruse, dt);
    if (apart(cruse, boat) < BOAT_R + CRUSE_R) {
        spread = SPREAD_MS;
        score += CRUSE_POINTS;
        cruse = null;
    } else if (cruse.life <= 0) {
        cruse = null;
    }
}

function loseLife() {
    lives--;
    splashes.push({ x: boat.x, y: boat.y, r: 30, age: 0 });
    if (lives <= 0) endGame();
    else putBoat();
}

function tick(dt) {
    safe = Math.max(0, safe - dt);
    fireTimer = Math.max(0, fireTimer - dt);
    spread = Math.max(0, spread - dt);
    moveBoat(dt);
    throwIfReady();
    driftFloes(dt);
    moveSalt(dt);
    moveCruse(dt);
    for (const s of splashes) s.age += dt;
    splashes = splashes.filter((s) => s.age < 500);
    if (!floes.length) clearWater();
    else if (!safe && floes.some((f) => apart(f, boat) < f.r + BOAT_R)) loseLife();
}

/** Moves the game on by `ms`, in ticks short enough for nothing to jump past anything. */
function step(ms) {
    if (state === 'idle') { // behind the menu
        driftFloes(ms);
        return;
    }
    for (let left = ms; left > 0 && state === 'running'; left -= TICK) tick(Math.min(TICK, left));
    updateHud();
}

// ---------------------------------------------------------------------------
// From water to water
// ---------------------------------------------------------------------------

function run() {
    state = 'running';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    loadWater(n);
    run();
}

function nextWater() {
    if (state !== 'cleared') return;
    loadWater(level + 1);
    run();
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state === 'paused') run();
}

function keepBest() {
    best = Math.max(best, loadBest()); // another tab may have done better
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function clearWater() {
    score += WATER_POINTS * level;
    if (level === WATERS.length) {
        won = true;
        score += LIFE_POINTS * lives;
        endGame();
        return;
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives = Math.min(MAX_LIVES, lives + 1);
    reached = Math.max(reached, loadReached());
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    state = 'cleared';
    keepBest();
    updateHud();
    showScreen('cleared');
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

loadWater(reached); // the ice behind the menu
