// Down in a Basket: the rules. cities.js holds the cities, scores.js what the
// browser remembers, draw.js the picture, and ui.js the menus and input.
//
// These are classic scripts, so the Playwright tests can reach every name here.
// All motion is per second and goes through step(dt), so a test can play the
// game without waiting for the clock.
//
// Everyone is placed by their feet: y is the line they stand on, so a figure
// fills x - w/2 .. x + w/2 by y - h .. y.

// --- The tower -----------------------------------------------------------
const TOWER_W = 720;
const FLOORS = 16;                  // floor 0 is the top of the wall
const FLOOR_H = 60;
const SLAB_H = 10;                  // the thickness of each floor
const TOWER_H = FLOORS * FLOOR_H;
const MIN_VIEW_H = 480;             // the least of the tower that is ever shown

const DOOR_SLOTS = [60, 240, 440, 640];
const DOOR_W = 44;
const DOOR_H = 38;
const GATE_X = 60;                  // left of here at the foot of the wall is the gate

// --- People --------------------------------------------------------------
const PLAYER_W = 22;
const PLAYER_H = 34;
const CROUCH_H = 18;
const WALK_SPEED = 120;
const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;         // cities

const GUARD_W = 22;
const GUARD_H = 34;
const GUARD_RANGE = 260;            // how far a guard will throw
const GUARD_STANDOFF = 90;          // how near he comes before he stands still
const WINDUP = 0.4;                 // his arm is up this long before the net flies
const RUNNER_PACE = 1.8;
const PATROL_FACTOR = 0.6;
const SPAWN_CLEARANCE = 70;         // no guard appears this close to the player...
const RUNNER_CLEARANCE = 240;       // ...and no runner this close: over a second away

// --- Sacks and nets ------------------------------------------------------
// Both fly level, as points. Nets come at SHOT_H, over a crouching head. A sack
// thrown from a crouch goes in at CROUCH_SHOT_H, which a shield stops.
const SHOT_H = 22;
const CROUCH_SHOT_H = 10;
const SHIELD_H = 16;
const THROW_SPEED = 420;
const THROW_COOLDOWN = 0.25;

// --- Baskets -------------------------------------------------------------
const SHAFT_W = 52;
const BASKET_H = 44;
const BASKET_SPEED = 70;            // with the player in it
const CALL_SPEED = 95;              // on its way to the player
const SNAP = 6;                     // how level it must be to step in or out

// --- Points --------------------------------------------------------------
const SCROLL_POINTS = 500;
const GUARD_POINTS = 100;
const BASKET_POINTS = 300;
const PAID_GUARDS = 12;             // per city; guards never stop coming, points do
const GATE_POINTS = 1000;
const NIGHT = 180;                  // seconds before dawn, each left over worth...
const NIGHT_POINTS = 5;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle';   // 'idle' | 'playing' | 'paused' | 'cleared' | 'over'
let won = false;
let score = 0;
let best = loadBest();
let reached = loadReached(); // how many cities are open
let lives = START_LIVES;
let level = 1;               // the city, from 1
let scrollsLeft = 0;
let guardsPaid = 0;
let nightLeft = NIGHT;
let nightBonus = 0;          // what the last city's night was worth
let spawnTimer = 0;
let banner = '';
let bannerTimer = 0;
let viewH = MIN_VIEW_H;      // how much of the tower the screen shows
let camY = 0;
let random = Math.random;    // the tests put a seeded one here

const keys = { left: false, right: false, up: false, down: false };
const player = { x: 0, y: 0, floor: 0, facing: -1, crouching: false, riding: -1, cooldown: 0 };

let shafts = [];    // { x, top, bottom, start }
let baskets = [];   // one per shaft: { x, w, y, vy }, y being the line you stand on
let doors = [];     // { floor, slot, x, kind: 'scroll' | 'guard', open }
const guards = [];  // { x, y, floor, facing, speed, cooldown, windup, kind }
const throws = [];  // { x, y, vx, from: 'player' | 'guard' }
const effects = []; // { kind: 'puff' | 'points', x, y, text, age }

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const city = () => CITIES[level - 1];
const floorY = (f) => (f + 1) * FLOOR_H - SLAB_H;
const floorAt = (y) => clamp(Math.round((y + SLAB_H) / FLOOR_H) - 1, 0, FLOORS - 1);
const playerHeight = () => (player.crouching ? CROUCH_H : PLAYER_H);

function say(text, seconds) {
    banner = text;
    bannerTimer = seconds;
}

function award(points, x, y) {
    if (!points) return;
    score += points;
    effects.push({ kind: 'points', x, y, text: `+${points}`, age: 0 });
}

const puff = (x, y) => effects.push({ kind: 'puff', x, y, age: 0 });

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function loadCity(n) {
    level = clamp(n, 1, CITIES.length);
    const spec = city();
    shafts = spec.shafts.map(([x, top, bottom], i) => ({ x, top, bottom, start: i ? bottom : top }));
    baskets = shafts.map((s) => ({ x: s.x, w: SHAFT_W, y: floorY(s.start), vy: 0 }));
    doors = spec.doors.flatMap((row, floor) => [...row].flatMap((cell, slot) => (cell === '.' ? [] : [{
        floor, slot, x: DOOR_SLOTS[slot], kind: cell === 'S' ? 'scroll' : 'guard', open: false,
    }])));
    scrollsLeft = doors.filter((d) => d.kind === 'scroll').length;
    guardsPaid = 0;
    nightLeft = NIGHT;
    effects.length = 0;
    toTheTop();
}

/** The player at the top of the wall, with nobody about yet. */
function toTheTop() {
    guards.length = 0;
    throws.length = 0;
    spawnTimer = city().spawnInterval;
    Object.assign(player, {
        x: TOWER_W - 60, y: floorY(0), floor: 0, facing: -1, crouching: false, riding: -1, cooldown: 0,
    });
    updateCamera();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    enterCity(n);
}

function enterCity(n) {
    loadCity(n);
    state = 'playing';
    say(city().name, 2);
    updateHud();
    hideOverlay();
}

function nextCity() {
    if (state === 'cleared') enterCity(level + 1);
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
    if (score > best) {
        best = score;
        store.set(BEST_KEY, best);
    }
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function clearCity() {
    nightBonus = Math.floor(nightLeft) * NIGHT_POINTS;
    score += GATE_POINTS + nightBonus;
    if (level === CITIES.length) {
        won = true;
        endGame();
        return;
    }
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives = Math.min(MAX_LIVES, lives + 1);
    state = 'cleared';
    keepBest();
    updateHud();
    showScreen('cleared');
}

/** Netted: back to the top of the wall, keeping the scrolls. */
function caught() {
    lives -= 1;
    if (lives <= 0) {
        guards.length = 0;
        throws.length = 0;
        endGame();
        return;
    }
    toTheTop();
    say('Caught! Back to the top', 1.6);
}

// ---------------------------------------------------------------------------
// The player and the baskets
// ---------------------------------------------------------------------------

/** The shaft at this spot that reaches this floor, or -1. */
const shaftAt = (x, floor) =>
    shafts.findIndex((s) => floor >= s.top && floor <= s.bottom && x >= s.x && x <= s.x + SHAFT_W);

function moveBasket(i, dy) {
    const { top, bottom } = shafts[i];
    const y = clamp(baskets[i].y + dy, floorY(top), floorY(bottom));
    baskets[i].vy = Math.sign(y - baskets[i].y);
    baskets[i].y = y;
}

/** What is held, as -1, 0 or 1 across and down. */
const across = () => (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
const down = () => (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

function ride(dt) {
    const i = player.riding;
    const basket = baskets[i];
    const side = across();
    const deck = floorY(floorAt(basket.y));

    if (side && Math.abs(basket.y - deck) <= SNAP) {
        player.riding = -1;
        player.y = basket.y = deck;
        player.floor = floorAt(deck);
        player.facing = side;
        return;
    }
    // Asked to step out between floors, the basket first comes level with one.
    const reach = BASKET_SPEED * dt;
    moveBasket(i, side && !down() ? clamp(deck - basket.y, -reach, reach) : down() * reach);
    const middle = basket.x + basket.w / 2;
    player.x += clamp(middle - player.x, -WALK_SPEED * dt, WALK_SPEED * dt);
    player.y = basket.y;
    player.floor = floorAt(basket.y);
}

function updatePlayer(dt) {
    if (player.riding >= 0) {
        ride(dt);
        return;
    }
    const side = across();
    const i = shaftAt(player.x, player.floor);
    if (i >= 0 && !side && (keys.up || keys.down)) {
        const gap = player.y - baskets[i].y;
        if (Math.abs(gap) <= SNAP) {
            player.riding = i;
            player.crouching = false;
            baskets[i].y = player.y;
            ride(dt);
            return;
        }
        // Either key calls the basket, and it stops at the player's feet.
        moveBasket(i, clamp(gap, -CALL_SPEED * dt, CALL_SPEED * dt));
    }

    player.crouching = keys.down && i < 0;
    if (side && !player.crouching) {
        player.facing = side;
        player.x = clamp(player.x + side * WALK_SPEED * dt, PLAYER_W / 2, TOWER_W - PLAYER_W / 2);
    }
}

function throwSack() {
    if (state !== 'playing' || player.cooldown > 0) return;
    player.cooldown = THROW_COOLDOWN;
    throws.push({
        x: player.x + player.facing * (PLAYER_W / 2 + 2),
        y: player.y - (player.crouching ? CROUCH_SHOT_H : SHOT_H),
        vx: player.facing * THROW_SPEED,
        from: 'player',
    });
}

function updateDoors() {
    if (player.riding >= 0) return;
    const door = doors.find((d) => d.kind === 'scroll' && !d.open && d.floor === player.floor
        && player.x >= d.x && player.x <= d.x + DOOR_W);
    if (!door) return;
    door.open = true;
    scrollsLeft -= 1;
    award(SCROLL_POINTS, door.x + DOOR_W / 2, player.y - PLAYER_H - 8);
    say(scrollsLeft ? `${scrollsLeft} to find` : 'To the gate!', 1.4);
}

const atGate = () => player.riding < 0 && player.floor === FLOORS - 1 && player.x <= GATE_X;

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

function spawnGuard(floor, x, facing = -1, kind = 'watch') {
    const spec = city();
    const guard = {
        x, y: floorY(floor), floor, facing, kind, windup: 0,
        speed: spec.speed * (kind === 'runner' ? RUNNER_PACE : 1),
        cooldown: spec.throwInterval / 2,
    };
    guards.push(guard);
    return guard;
}

function pickKind() {
    const roll = random();
    const { runners, shields } = city();
    if (roll < runners) return 'runner';
    return roll < runners + shields ? 'shield' : 'watch';
}

function updateSpawner(dt) {
    spawnTimer -= dt;
    if (spawnTimer > 0) return;
    spawnTimer = city().spawnInterval;
    if (guards.length >= city().guards) return;

    const kind = pickKind();
    const clearance = kind === 'runner' ? RUNNER_CLEARANCE : SPAWN_CLEARANCE;
    const rooms = doors.filter((d) => d.kind === 'guard' && (d.floor !== player.floor
        || Math.abs(d.x + DOOR_W / 2 - player.x) >= clearance));
    const near = rooms.filter((d) => Math.abs(d.floor - player.floor) <= 2);
    const pool = near.length ? near : rooms;
    if (!pool.length) return;
    const room = pool[Math.floor(random() * pool.length)];
    const x = room.x + DOOR_W / 2;
    spawnGuard(room.floor, x, player.x < x ? -1 : 1, kind);
}

function walkGuard(g, distance) {
    const x = g.x + g.facing * distance;
    g.x = clamp(x, GUARD_W / 2, TOWER_W - GUARD_W / 2);
    return g.x === x;
}

function updateGuards(dt) {
    for (const g of guards) {
        g.cooldown = Math.max(0, g.cooldown - dt);
        // A basket between floors is out of his reach.
        if (Math.abs(g.y - player.y) > 2) {
            g.windup = 0;
            if (!walkGuard(g, g.speed * PATROL_FACTOR * dt)) g.facing = -g.facing;
            continue;
        }

        const dx = player.x - g.x;
        if (g.windup > 0) { // his arm is up, and his feet are still
            g.windup -= dt;
            if (g.windup > 0) continue;
            g.windup = 0;
            g.cooldown = city().throwInterval;
            throws.push({ x: g.x + g.facing * (GUARD_W / 2 + 2), y: g.y - SHOT_H, vx: g.facing * THROW_SPEED, from: 'guard' });
            continue;
        }
        if (dx) g.facing = Math.sign(dx);
        if (g.kind === 'runner') {
            walkGuard(g, Math.min(g.speed * dt, Math.abs(dx)));
        } else {
            if (Math.abs(dx) > GUARD_STANDOFF) walkGuard(g, g.speed * dt);
            if (Math.abs(dx) <= GUARD_RANGE && !g.cooldown) g.windup = WINDUP;
        }
    }
}

/** A guard gives up the chase, for these points while the city still pays. */
function dropGuard(i, points) {
    const [g] = guards.splice(i, 1);
    puff(g.x, g.y - GUARD_H / 2);
    guardsPaid += 1;
    if (guardsPaid <= PAID_GUARDS) award(points, g.x, g.y - GUARD_H - 8);
}

/** A moving basket sweeps up any guard standing in its way. */
function basketCheck() {
    for (let i = guards.length - 1; i >= 0; i--) {
        const g = guards[i];
        const hit = baskets.some((b) => b.vy
            && g.x + GUARD_W / 2 >= b.x && g.x - GUARD_W / 2 <= b.x + b.w
            && b.y >= g.y - GUARD_H && b.y - BASKET_H <= g.y);
        if (hit) dropGuard(i, BASKET_POINTS);
    }
}

const touchingGuard = () => guards.some((g) => Math.abs(g.y - player.y) <= 2
    && Math.abs(g.x - player.x) <= (GUARD_W + PLAYER_W) / 2);

const hits = (t, x, y, w, h) => t.x >= x - w / 2 && t.x <= x + w / 2 && t.y >= y - h && t.y <= y;

const shielded = (g, t) => g.kind === 'shield' && t.y > g.y - SHIELD_H && g.facing === -Math.sign(t.vx);

/** Moves sacks and nets. True if a net reached the player. */
function updateThrows(dt) {
    for (let i = throws.length - 1; i >= 0; i--) {
        const t = throws[i];
        t.x += t.vx * dt;
        if (t.x < -4 || t.x > TOWER_W + 4) {
            throws.splice(i, 1);
        } else if (t.from === 'guard') {
            if (hits(t, player.x, player.y, PLAYER_W, playerHeight())) return true;
        } else {
            const g = guards.findIndex((o) => hits(t, o.x, o.y, GUARD_W, GUARD_H));
            if (g < 0) continue;
            throws.splice(i, 1);
            if (shielded(guards[g], t)) puff(t.x, t.y);
            else dropGuard(g, GUARD_POINTS);
        }
    }
    return false;
}

// ---------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------

function updateCamera() {
    camY = clamp(player.y - viewH / 2, 0, TOWER_H - viewH);
}

function updateEffects(dt) {
    for (const e of effects) e.age += dt;
    while (effects.length && effects[0].age > 1) effects.shift();
}

function step(dt) {
    if (state !== 'playing') return;

    nightLeft = Math.max(0, nightLeft - dt);
    bannerTimer = Math.max(0, bannerTimer - dt);
    player.cooldown = Math.max(0, player.cooldown - dt);
    for (const b of baskets) b.vy = 0;
    updateEffects(dt);

    updatePlayer(dt);
    updateDoors();
    updateSpawner(dt);
    updateGuards(dt);
    const netted = updateThrows(dt);
    basketCheck(); // before touchingGuard(): a basket that lands on a guard wins
    if (netted || touchingGuard()) caught();
    else if (!scrollsLeft && atGate()) clearCity();
    updateCamera();
    updateHud();
}
