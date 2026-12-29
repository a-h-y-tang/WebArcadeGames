// ---------------------------------------------------------------------------
// Hezekiah's Tunnel (the folder and save keys still say Cavern Raider).
//
// "...he made a pool, and a conduit, and brought water into the city" — 2 Kings
// 20:20. A dove carries a lamp down the tunnel from the Gihon Spring to the Pool
// of Siloam: 1,200 cubits, in twelve stretches of a hundred. The rock closes in
// from above and below, bats rise from the floor, loose stones drop from the
// roof, and the lamp burns oil the whole way. Lighting the lamps the workmen
// left along the floor is the only way to refill it.
//
// Written as a single classic (non-module) script so the state and the logic are
// reachable from the Playwright tests as plain globals. All motion is expressed
// per-second and advanced through `step(dt)` in fixed sub-steps, so the tests can
// simulate frames deterministically.
//
// The names in the code are the arcade ones: the `ship` is the dove, a `bullet`
// is a flash of the beam, a `bomb` is a falling spark, a `rocket` is a bat and a
// `fuel` entity is a lamp on the floor.
//
// Coordinates: the tunnel lives in *world* space, a strip of COL_W-wide columns
// starting at x = 0. `world.scrollX` is the world x of the left edge of the
// screen. The ship is tracked in *screen* space (`ship.x`), so its world position
// is `world.scrollX + ship.x`; every other moving thing is in world space. The
// world is always 720x440 units; `viewScale` turns units into canvas pixels.
// ---------------------------------------------------------------------------

// --- Canvas & cave geometry ---
const CANVAS_W = 720;
const CANVAS_H = 440;
const COL_W = 12;                   // width of one generated cave column
const WALL_PAD = 8;                 // rock is always at least this thick
const MIN_GAP = 130;                // tightest the cave may ever squeeze
const SAFE_GAP = 200;               // ...and how open the launch stretch is
const SAFE_COLS = 28;               // columns of open chamber at the start of each stretch
const EASE_COLS = 20;               // columns over which one stretch blends into the next
const CENTRE_DRIFT = 2.2;           // px the cave's mid-line may wander/column
const WAVE_LONG = 42;               // amplitude of the cave's long, slow snake
const WAVE_SHORT = 14;              // ...and of the ripple riding on top of it
const GAP_DRIFT = 4.5;              // px the cave's height may change/column
const RUBBLE = 7;                   // px of ragged rock hanging into the cave

// --- Ship ---
const SHIP_W = 30;
const SHIP_H = 14;
const SHIP_START_X = 140;
const SHIP_MIN_X = 40;
const SHIP_MAX_X = 430;
const SHIP_SPEED_X = 190;
const SHIP_SPEED_Y = 205;

// --- Run ---
const START_LIVES = 3;
const RESPAWN_DELAY = 1.2;          // seconds of wreckage before the next ship
const MAX_LIVES = 5;
const GRACE = 1.5;                  // seconds a fresh lamp cannot be knocked by a target
const CUBIT = 24;                   // px of tunnel to the cubit
const LEVEL_DIST = 100 * CUBIT;     // px of tunnel per stretch
const STRETCH_COLS = LEVEL_DIST / COL_W;
const TUNNEL_SEED = 1200;           // the tunnel is the same every time, so it can be learned
const STRETCH_BONUS = 100;          // for finishing a stretch, plus 1 per unit of oil left
const GIFT_LEVELS = [5, 9];         // stretches that begin with a spare lamp
const RESULT_HOLD = 600;            // ms a result stays up before a key can dismiss it
const BANNER_TIME = 2.6;            // seconds the name of a stretch is shown
const DIST_PER_POINT = 20;          // px flown per point of distance score

// --- Fuel ---
const FUEL_MAX = 100;
const FUEL_BONUS = 26;              // units for lighting a lamp

// --- Weapons ---
const BULLET_SPEED = 480;
const BULLET_COOLDOWN = 0.18;
const BULLET_W = 10;
const BULLET_H = 3;
const BOMB_COOLDOWN = 0.45;
const BOMB_GRAVITY = 320;
const BOMB_VY0 = 30;
const BOMB_LEAD = 40;               // forward throw on top of the ship's speed
const BOMB_R = 4;

// --- Targets ---
const ROCKET_POINTS = 50;
const FUEL_POINTS = 30;
const ROCKET_TRIGGER = 300;         // how close before a missile base fires
const ROCKET_SPEED = 95;
const ROCKET_BEHIND = 60;           // missiles this far behind you stay put
const SPAWN_EVERY = 4;              // one spawn roll every N columns
const LAMP_EVERY = 11;              // ...and every so many rolls is a lamp whatever it says
const STONE_POINTS = 40;
const STONE_TRIGGER = 240;          // how close before a loose stone gives way
const STONE_WAIT = 0.3;             // seconds it shakes first, as a warning
const STONE_GRAVITY = 420;
const CULL_BEHIND = 100;            // px behind the screen before we forget

// --- The twelve stretches ---
// speed: px/s · gap: widest the rock may open · wave: how hard the tunnel winds
// bats / lamps / stones: chance of each per spawn roll · dark: 0 (lit) to 1
// burn: oil per second
const STAGES = [
    { name: 'The Gihon Spring', note: 'Hezekiah stopped the upper watercourse of Gihon, and brought it to the city. 2 Chronicles 32:30',
      speed: 130, gap: 300, wave: 0.8, bats: 0.12, lamps: 0.16, stones: 0, dark: 0, burn: 4 },
    { name: 'The First Picks', note: 'Two crews dug from the two ends, each man toward his fellow.',
      speed: 145, gap: 285, wave: 1, bats: 0.18, lamps: 0.13, stones: 0, dark: 0, burn: 4.2 },
    { name: 'The Winding Way', note: 'The tunnel does not run straight. Follow the bends.',
      speed: 155, gap: 270, wave: 1.45, bats: 0.16, lamps: 0.13, stones: 0, dark: 0, burn: 4.5 },
    { name: 'Loose Stones', note: 'The roof is cracked here. A stone shakes before it falls.',
      speed: 165, gap: 265, wave: 1, bats: 0.06, lamps: 0.13, stones: 0.18, dark: 0.2, burn: 4.8 },
    { name: 'The Long Dark', note: 'A full lamp shines further. "The LORD my God will enlighten my darkness." Psalm 18:28',
      speed: 170, gap: 255, wave: 1.1, bats: 0.14, lamps: 0.13, stones: 0.04, dark: 1, burn: 5.2 },
    { name: 'The Roost', note: 'More bats than anywhere. The beam sends them off unharmed.',
      speed: 185, gap: 250, wave: 1, bats: 0.34, lamps: 0.1, stones: 0, dark: 0.4, burn: 5.4 },
    { name: 'A Voice in the Rock', note: 'Three cubits still to cut, and a man was heard calling to his fellow.',
      speed: 200, gap: 225, wave: 1.2, bats: 0.16, lamps: 0.12, stones: 0.1, dark: 0.3, burn: 5.8 },
    { name: 'The Narrow Cut', note: 'Only just wide enough for one man and his pick.',
      speed: 205, gap: 172, wave: 1, bats: 0.1, lamps: 0.12, stones: 0.04, dark: 0.3, burn: 5.8 },
    { name: 'A Hundred Cubits Deep', note: 'So thick was the rock above the heads of the workmen.',
      speed: 220, gap: 230, wave: 1.2, bats: 0.12, lamps: 0.11, stones: 0.2, dark: 0.85, burn: 5.3 },
    { name: 'Running Water', note: 'The water has found its way in, and hurries on beside you.',
      speed: 235, gap: 225, wave: 1.45, bats: 0.2, lamps: 0.11, stones: 0.06, dark: 0.3, burn: 7.4 },
    { name: 'The Last Dark', note: 'Keep the lamp full. The city is close now.',
      speed: 245, gap: 210, wave: 1.2, bats: 0.2, lamps: 0.11, stones: 0.12, dark: 1, burn: 6.5 },
    { name: 'Down to Siloam', note: 'Daylight ahead, and the pool within the walls.',
      speed: 260, gap: 205, wave: 1.35, bats: 0.24, lamps: 0.11, stones: 0.14, dark: 0.35, burn: 7.2 },
];
const ENDLESS = STAGES.length;      // the choice after the last stretch
const ENDLESS_NOTE = 'A different tunnel each time, faster and faster, with no pool at the end.';

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const livesEl = document.getElementById('lives');
const levelEl = document.getElementById('level');
const fuelBarEl = document.getElementById('fuel-bar');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const btnQuit = document.getElementById('btn-quit');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const pickerEl = document.getElementById('picker');
const pickName = document.getElementById('pick-name');
const pickNote = document.getElementById('pick-note');
const cubitsEl = document.getElementById('cubits');
const captionName = document.getElementById('caption-name');
const captionNote = document.getElementById('caption-note');
const gameEl = document.querySelector('.game');
const boardWrap = document.getElementById('board-wrap');

// --- State ---
// state: 'idle' | 'running' | 'paused' | 'over' | 'won'
let state, score, killScore, best, lives, fuel, level, respawnTimer;
let gunCooldown, bombCooldown, shakeTimer;
let graceTimer = 0;
let endless = false;
let startScroll = 0;                // where this run began, so only real flight scores
let pick = 0;                       // the stretch chosen on the start screen
let reached = 1;                    // the furthest stretch ever reached, 1..12
let resultAt = -Infinity;           // when the last result went up
let bannerText = '';
let bannerTimer = 0;
let clock = 0;                      // seconds of animation, for flapping and flickering
const world = { scrollX: 0, spawnedTo: 0 };
const ship = { x: SHIP_START_X, y: CANVAS_H / 2, dirX: 0, dirY: 0, alive: true, tilt: 0 };
const bullets = [];
const bombs = [];
const entities = [];
const sparks = [];
const spawnCount = { rocket: 0, fuel: 0, stone: 0 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------------
// The cave
//
// The cave is a chain of columns, each holding a mid-line and a gap height.
// Both wander by a bounded amount per column, so the cave snakes and pinches
// but can never jump — which is what makes it flyable, and what lets a ship
// parked in the middle of the gap survive the couple of seconds it takes to
// respawn. Columns are generated lazily and memoised, and everything is driven
// by a seeded PRNG so a given seed always yields exactly the same cave.
// ---------------------------------------------------------------------------

const terrain = { seed: 1, pinned: false, columns: [] };

// mulberry32 — small, fast, and good enough for cave noise.
function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// A value in [0, 1) fixed by (seed, column, channel) — independent of the order
// columns happen to be asked for.
function noise(col, channel) {
    return rng(terrain.seed ^ Math.imul(col + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b))();
}

// Pin the cave to a chosen seed (used by the tests) and forget what was built.
function setSeed(seed) {
    terrain.seed = seed >>> 0;
    terrain.pinned = true;
    terrain.columns.length = 0;
}

function reseed() {
    if (!terrain.pinned) terrain.seed = endless ? (Math.random() * 0xffffffff) >>> 0 : TUNNEL_SEED;
    terrain.columns.length = 0;
}

// The row of STAGES a stretch uses. Past the last one (Without End) it stays put.
const stageAt = (n) => STAGES[clamp(n, 0, STAGES.length - 1)];

// A stage value at column `i`, eased in over the first columns of its stretch so
// nothing about the tunnel changes with a jerk.
function stageValue(key, i) {
    const n = Math.floor(i / STRETCH_COLS);
    const t = Math.min(1, (i - n * STRETCH_COLS) / EASE_COLS);
    return lerp(stageAt(n - 1)[key], stageAt(n)[key], t);
}

// The least gap allowed at column `i`: an open chamber where each stretch begins,
// tapering to the tightest squeeze on either side of it.
function leastGap(i) {
    const j = i % STRETCH_COLS;
    const away = j < SAFE_COLS ? 0 : Math.min(j - SAFE_COLS, STRETCH_COLS - j);
    return lerp(SAFE_GAP, MIN_GAP, Math.min(1, away / EASE_COLS)) + RUBBLE * 2;
}

// One column of cave: a smooth mid-line and gap that each wander by a bounded
// amount, plus a ragged lip of rock biting into the gap from either side. The
// lip is *baked into* the ceiling and floor rather than drawn on top, so the
// jagged edge the player sees is exactly the edge that counts. The gap is
// widened by the worst-case lip before it is clamped, so the clear channel is
// never tighter than MIN_GAP however the rubble falls.
function buildColumn(i, prev) {
    let gap, base;
    if (!prev) {
        gap = SAFE_GAP + 40;
        base = CANVAS_H / 2;
    } else {
        gap = prev.gap + (noise(i, 1) * 2 - 1) * GAP_DRIFT;
        base = prev.base + (noise(i, 2) * 2 - 1) * CENTRE_DRIFT;
    }
    const floorGap = leastGap(i);
    gap = clamp(gap, floorGap, Math.max(floorGap, stageValue('gap', i)));
    const half = gap / 2;
    base = clamp(base, WALL_PAD + half, CANVAS_H - WALL_PAD - half);
    // Two sine waves over the wandering base give the cave a long snaking sweep
    // with a shorter ripple on it.
    const wave = Math.sin(i / 32) * WAVE_LONG + Math.sin(i / 10.2) * WAVE_SHORT;
    const centre = clamp(base + wave * stageValue('wave', i), WALL_PAD + half, CANVAS_H - WALL_PAD - half);
    return {
        gap,
        base,
        centre,
        ceiling: centre - half + noise(i, 3) * RUBBLE,
        floor: centre + half - noise(i, 4) * RUBBLE,
        // Where the pick marks sit in the rock face, settled once so drawing
        // never has to spin up a PRNG per column per frame.
        dustTop: noise(i, 5) * 34,
        dustBottom: noise(i, 6) * 34,
    };
}

// Column `i` of the cave, generating (and memoising) everything up to it.
function terrainColumn(i) {
    const idx = Math.max(0, Math.floor(i));
    const cols = terrain.columns;
    for (let k = cols.length; k <= idx; k++) cols[k] = buildColumn(k, cols[k - 1]);
    return cols[idx];
}

const columnIndexAt = (worldX) => Math.floor(worldX / COL_W);

// The rock face runs straight from one column to the next, exactly as drawn.
function edgeAt(key, worldX) {
    const at = Math.max(0, worldX / COL_W);
    const i = Math.floor(at);
    return lerp(terrainColumn(i)[key], terrainColumn(i + 1)[key], at - i);
}
const ceilingAt = (worldX) => edgeAt('ceiling', worldX);
const floorAt = (worldX) => edgeAt('floor', worldX);

// ---------------------------------------------------------------------------
// Targets: bats and lamps on the floor, loose stones in the roof
// ---------------------------------------------------------------------------

// `y` is the *bottom* of the target.
function makeEntity(type, worldX) {
    const [w, h] = { fuel: [24, 20], rocket: [16, 22], stone: [22, 20] }[type];
    return {
        type,
        x: worldX,
        y: type === 'stone' ? ceilingAt(worldX) + h - 3 : floorAt(worldX),
        w,
        h,
        alive: true,
        launched: false,
        struck: false,      // knocked by the dove, so it is not drawn as lit
        gone: 0,            // seconds since the light reached it
        wait: STONE_WAIT,
        vx: 0,
        vy: 0,
    };
}

const boxOf = (e) => ({ l: e.x - e.w / 2, r: e.x + e.w / 2, t: e.y - e.h, b: e.y });

const overlaps = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

function shipBox() {
    const wx = world.scrollX + ship.x;
    return { l: wx - SHIP_W / 2, r: wx + SHIP_W / 2, t: ship.y - SHIP_H / 2, b: ship.y + SHIP_H / 2 };
}

// Stock the cave ahead of the screen. Rolls are keyed off the column index, so
// the same seed always plants the same targets in the same places. The chamber at
// the start of each stretch is left empty.
function spawnAhead() {
    const target = columnIndexAt(world.scrollX + CANVAS_W + 120);
    while (world.spawnedTo <= target) {
        const k = world.spawnedTo++;
        const j = k % STRETCH_COLS;
        if (k % SPAWN_EVERY !== 0 || j < SAFE_COLS + 8) continue;
        if (!endless && k * COL_W >= POOL_X) continue;      // nothing beyond the pool
        const stage = stageAt(Math.floor(k / STRETCH_COLS));
        const roll = noise(k, 7);
        let type = null;
        // Luck alone could leave a long run without oil, so some are certain.
        if ((j / SPAWN_EVERY) % LAMP_EVERY === LAMP_EVERY - 1) type = 'fuel';
        else if (roll < stage.bats) type = 'rocket';
        else if (roll < stage.bats + stage.lamps) type = 'fuel';
        else if (roll < stage.bats + stage.lamps + stage.stones) type = 'stone';
        if (!type) continue;
        entities.push(makeEntity(type, k * COL_W + COL_W / 2));
        spawnCount[type] += 1;
    }
}

function destroyEntity(e) {
    e.alive = false;
    const x = e.x - world.scrollX;
    if (e.type === 'fuel') {
        killScore += FUEL_POINTS;
        fuel = Math.min(FUEL_MAX, fuel + FUEL_BONUS);
        spawnSparks(x, e.y - e.h, 14, '#ffcf6b');
    } else if (e.type === 'stone') {
        killScore += STONE_POINTS;
        spawnSparks(x, e.y - e.h / 2, 12, '#b9a37e');
    } else {
        killScore += ROCKET_POINTS;
    }
}

function updateEntities(h) {
    const shipWorldX = world.scrollX + ship.x;
    for (let i = entities.length - 1; i >= 0; i--) {
        const e = entities[i];

        if (!e.alive) e.gone += h;

        // A bat wakes up once the ship is close enough and not already
        // well past it.
        if (e.alive && e.type === 'rocket' && !e.launched && ship.alive) {
            const dx = e.x - shipWorldX;
            if (dx > -ROCKET_BEHIND && dx < ROCKET_TRIGGER) {
                e.launched = true;
                e.vy = -(ROCKET_SPEED + level * 7);
                e.vx = clamp((shipWorldX - e.x) * 0.25, -34, 34);
            }
        }

        if (e.alive && e.type === 'stone' && !e.launched && ship.alive) {
            const dx = e.x - shipWorldX;
            if (dx > -30 && dx < STONE_TRIGGER) e.launched = true;
        }

        if (e.alive && e.launched && e.type === 'stone') {
            if (e.wait > 0) {
                e.wait -= h;
            } else {
                e.vy += STONE_GRAVITY * h;
                e.y += e.vy * h;
                if (e.y >= floorAt(e.x)) {
                    spawnSparks(e.x - world.scrollX, e.y - 4, 9, '#b9a37e');
                    entities.splice(i, 1);
                    continue;
                }
            }
        } else if (e.alive && e.launched) {
            e.x += e.vx * h;
            e.y += e.vy * h;
            e.vy -= 22 * h;         // bats keep climbing faster
            if (e.y - e.h <= ceilingAt(e.x)) {
                entities.splice(i, 1);      // gone into a crack in the roof
                continue;
            }
        }

        if (e.x < world.scrollX - CULL_BEHIND) entities.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Weapons
// ---------------------------------------------------------------------------

function fire() {
    if (state !== 'running' || !ship.alive || gunCooldown > 0) return;
    gunCooldown = BULLET_COOLDOWN;
    bullets.push({ x: world.scrollX + ship.x + SHIP_W / 2, y: ship.y });
}

function dropBomb() {
    if (state !== 'running' || !ship.alive || bombCooldown > 0) return;
    bombCooldown = BOMB_COOLDOWN;
    bombs.push({
        x: world.scrollX + ship.x,
        y: ship.y + SHIP_H / 2,
        vx: scrollSpeed() + BOMB_LEAD,
        vy: BOMB_VY0,
    });
}

// A shot or a bomb against everything it can hit. Returns true when it is spent.
function hitTargets(box) {
    for (const e of entities) {
        if (!e.alive) continue;
        if (overlaps(box, boxOf(e))) {
            destroyEntity(e);
            return true;
        }
    }
    return false;
}

function updateBullets(h) {
    for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += BULLET_SPEED * h;
        const box = { l: b.x - BULLET_W / 2, r: b.x + BULLET_W / 2, t: b.y - BULLET_H / 2, b: b.y + BULLET_H / 2 };
        const spent =
            b.x > world.scrollX + CANVAS_W ||
            b.y <= ceilingAt(b.x) ||
            b.y >= floorAt(b.x) ||
            hitTargets(box);
        if (spent) bullets.splice(i, 1);
    }
}

function updateBombs(h) {
    for (let i = bombs.length - 1; i >= 0; i--) {
        const m = bombs[i];
        m.vy += BOMB_GRAVITY * h;
        m.x += m.vx * h;
        m.y += m.vy * h;
        const box = { l: m.x - BOMB_R, r: m.x + BOMB_R, t: m.y - BOMB_R, b: m.y + BOMB_R };
        let spent = m.x > world.scrollX + CANVAS_W || hitTargets(box);
        if (!spent && m.y >= floorAt(m.x)) {
            spawnSparks(m.x - world.scrollX, m.y, 9, '#ffb35c');
            spent = true;
        }
        if (spent) bombs.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// The ship
// ---------------------------------------------------------------------------

// dirX / dirY are -1, 0 or 1 — held until the player lets go.
function steer(dx, dy) {
    ship.dirX = Math.sign(dx || 0);
    ship.dirY = Math.sign(dy || 0);
    if (ship.dirX || ship.dirY) drag.on = false;    // the keys take over from a finger
}

function moveShip(h) {
    let vx = ship.dirX * SHIP_SPEED_X;
    let vy = ship.dirY * SHIP_SPEED_Y;
    if (drag.on) {
        // Head for where the finger is leading, no faster than the keys would.
        vx = clamp((drag.x - ship.x) / h, -SHIP_SPEED_X, SHIP_SPEED_X);
        vy = clamp((drag.y - ship.y) / h, -SHIP_SPEED_Y, SHIP_SPEED_Y);
    }
    ship.x = clamp(ship.x + vx * h, SHIP_MIN_X, SHIP_MAX_X);
    ship.y = clamp(ship.y + vy * h, WALL_PAD, CANVAS_H - WALL_PAD);
    ship.tilt += (vy / SHIP_SPEED_Y * 0.28 - ship.tilt) * Math.min(1, h * 10);
}

// The rock face bends only at the columns, so testing both ends of the hull and
// every column between them finds any contact there is.
function hitsCave() {
    const box = shipBox();
    const xs = [box.l, box.r];
    for (let x = Math.ceil(box.l / COL_W) * COL_W; x < box.r; x += COL_W) xs.push(x);
    return xs.some((x) => box.t <= ceilingAt(x) || box.b >= floorAt(x));
}

function hitsTarget() {
    const box = shipBox();
    for (const e of entities) {
        if (e.alive && overlaps(box, boxOf(e))) return e;
    }
    return null;
}

function crash() {
    if (!ship.alive) return;
    ship.alive = false;
    respawnTimer = RESPAWN_DELAY;
    shakeTimer = 0.4;
    lives = Math.max(0, lives - 1);
    spawnSparks(ship.x, ship.y, 26, '#ffcf6b');
    if (lives <= 0) endGame();
}

function respawn() {
    ship.x = SHIP_START_X;
    const wx = world.scrollX + ship.x;
    ship.y = (ceilingAt(wx) + floorAt(wx)) / 2;
    ship.tilt = 0;
    ship.alive = true;
    leadFrom();
    refreshKeyDir();        // whatever is still held down still counts
    graceTimer = GRACE;
    fuel = FUEL_MAX;
    bullets.length = 0;
    bombs.length = 0;
    // Bats and stones already in the air would be an unfair welcome.
    for (let i = entities.length - 1; i >= 0; i--) {
        if (entities[i].launched) entities.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

const scrollSpeed = () => {
    // Without End keeps gaining a little, up to a speed that can still be flown.
    const past = Math.max(0, level - STAGES.length);
    return Math.min(300, stageAt(level - 1).speed + past * 8);
};
const distanceScore = () => Math.floor((world.scrollX - startScroll) / DIST_PER_POINT);

// Called once for each stretch flown through.
function clearStretch() {
    killScore += STRETCH_BONUS + Math.floor(fuel);
    level += 1;
    if (!endless && level > STAGES.length) {
        level = STAGES.length;
        winGame();
        return;
    }
    if (GIFT_LEVELS.includes(level)) lives = Math.min(MAX_LIVES, lives + 1);
    if (!endless) saveReached(level);
    announce(GIFT_LEVELS.includes(level) ? ' · a spare lamp' : '');
}

function substep(h) {
    gunCooldown = Math.max(0, gunCooldown - h);
    bombCooldown = Math.max(0, bombCooldown - h);

    // While the wreckage burns the cave holds still; the run picks up again
    // where it left off.
    if (!ship.alive) {
        respawnTimer -= h;
        if (respawnTimer <= 0) respawn();
        return;
    }

    world.scrollX += scrollSpeed() * h;
    graceTimer = Math.max(0, graceTimer - h);
    while (state === 'running' && world.scrollX >= level * LEVEL_DIST) clearStretch();
    score = killScore + distanceScore();
    if (state !== 'running') return;
    spawnAhead();
    if (heldKeys.has(' ')) fire();
    if (heldKeys.has('x') || heldKeys.has('b')) dropBomb();

    moveShip(h);
    updateBullets(h);
    updateBombs(h);
    updateEntities(h);

    fuel = Math.max(0, fuel - stageAt(level - 1).burn * h);
    score = killScore + distanceScore();

    if (fuel <= 0) { crash(); return; }
    if (hitsCave()) { crash(); return; }
    const struck = hitsTarget();
    if (struck && graceTimer <= 0) {
        struck.alive = false;
        struck.struck = true;
        crash();
    }
}

// Advance the simulation by `dt` seconds in small fixed sub-steps, so a fast
// bullet can never tunnel through a wall and the integration does not depend on
// the frame rate.
function step(dt) {
    if (state !== 'running') return;
    const SUB = 1 / 240;
    let remaining = dt;
    while (remaining > 1e-6) {
        const h = Math.min(SUB, remaining);
        substep(h);
        remaining -= h;
        if (state !== 'running') break;
    }
    updateHud();
}

// ---------------------------------------------------------------------------
// Run flow
// ---------------------------------------------------------------------------

function startGame(from = pick) {
    bankBest();             // a run thrown away for a new one still counts
    pick = from;
    endless = from === ENDLESS;
    reseed();
    state = 'running';
    score = 0;
    killScore = 0;
    lives = START_LIVES;
    fuel = FUEL_MAX;
    level = endless ? 1 : from + 1;
    respawnTimer = 0;
    gunCooldown = 0;
    bombCooldown = 0;
    shakeTimer = 0;
    graceTimer = 0;
    startScroll = (level - 1) * LEVEL_DIST;
    world.scrollX = startScroll;
    world.spawnedTo = columnIndexAt(startScroll);
    bullets.length = 0;
    bombs.length = 0;
    entities.length = 0;
    sparks.length = 0;
    for (const k of Object.keys(spawnCount)) spawnCount[k] = 0;
    ship.x = SHIP_START_X;
    const wx = world.scrollX + ship.x;
    ship.y = (ceilingAt(wx) + floorAt(wx)) / 2;
    ship.tilt = 0;
    ship.alive = true;
    drag.on = false;
    refreshKeyDir();
    spawnAhead();
    announce('');
    hideOverlay();
    updateHud();
}

function announce(extra) {
    bannerText = level + ' · ' + (endless ? 'Without End' : stageAt(level - 1).name) + extra;
    bannerTimer = BANNER_TIME;
}

function finishRun(how, title, sub, button) {
    state = how;
    resultAt = performance.now();
    heldKeys.delete(' ');
    drag.on = false;
    bankBest();
    if (!endless) pick = level - 1;
    showOverlay(title, 'Score ' + score + ' · ' + cubits() + ' cubits', sub, button);
    updateHud();
}

function endGame() {
    if (state === 'over') return;
    finishRun('over', 'Game Over', 'The last lamp is out. Press Space to fly again.', 'Fly Again');
}

function winGame() {
    score = killScore + distanceScore();
    finishRun('won', 'The Pool of Siloam!',
        'He made a pool, and a conduit, and brought water into the city. 2 Kings 20:20', 'Fly Again');
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('Paused', 'Score ' + score, 'Press P to resume', 'Resume');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

// Back to the start screen from the pause screen.
function quitGame() {
    bankBest();
    if (!endless) pick = level - 1;
    toTitle();
}

function toTitle() {
    state = 'idle';
    showOverlay("Hezekiah's Tunnel", '', 'Carry the light from the spring to the pool. Press Space to fly.', 'Fly');
    updateHud();
}

// Storage may be missing or refused (some browsers do on file:// pages).
function load(key) {
    try { return parseInt(localStorage.getItem(key), 10) || 0; } catch (e) { return 0; }
}
function save(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) { /* ignore */ }
}

function bankBest() {
    if (!(score > best)) return;
    best = score;
    save('cavern-raider-best', best);
}

function saveReached(n) {
    if (n <= reached) return;
    reached = n;
    save('cavern-raider-reached', reached);
}

// --- Choosing where to start: the stretches reached so far, then Without End ---
const choices = () => [...Array(reached).keys(), ENDLESS];

function movePick(d) {
    const all = choices();
    pick = all[clamp(all.indexOf(pick) + d, 0, all.length - 1)];
    showPick();
}

function showPick() {
    const all = choices();
    const s = STAGES[pick];
    if (state === 'idle') showCaption(pick);
    pickName.textContent = s ? (pick + 1) + ' · ' + s.name : 'Without End';
    pickNote.textContent = s ? (pick * 100) + ' to ' + (pick + 1) * 100 + ' cubits' : 'No pool, and a new tunnel each time';
    btnPrev.disabled = pick === all[0];
    btnNext.disabled = pick === ENDLESS;
}

// ---------------------------------------------------------------------------
// HUD & overlay
// ---------------------------------------------------------------------------

// Cubits from the spring, as far as the dove itself has come.
function cubits() {
    if (state === 'won') return STAGES.length * 100;
    const n = Math.floor((world.scrollX + ship.x - SHIP_START_X) / CUBIT);
    return endless ? n : Math.min(n, STAGES.length * 100);
}

function setText(el, value) {
    const v = String(value);
    if (el.dataset.v === v) return;     // leave the page alone unless something changed
    el.dataset.v = v;
    el.textContent = v;
}

function showCaption(n) {
    const s = STAGES[n] || { name: 'Without End', note: ENDLESS_NOTE };
    setText(captionName, s.name);
    setText(captionNote, s.note);
}

function updateHud() {
    setText(scoreEl, score);
    setText(bestEl, best);
    setText(livesEl, lives);
    setText(levelEl, level);
    setText(cubitsEl, cubits());
    showCaption(state === 'idle' ? pick : endless ? ENDLESS : level - 1);
    fuelBarEl.style.width = clamp((fuel / FUEL_MAX) * 100, 0, 100).toFixed(1) + '%';
}

function showOverlay(title, scoreText, sub, buttonText) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = buttonText;
    pickerEl.hidden = state === 'paused';
    btnQuit.hidden = state !== 'paused';
    showPick();
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Sparks (purely cosmetic — screen space, so they scroll away with the cave)
// ---------------------------------------------------------------------------

function spawnSparks(x, y, count, colour) {
    for (let i = 0; i < count; i++) {
        sparks.push({
            x, y,
            vx: (Math.random() - 0.5) * 240,
            vy: (Math.random() - 0.5) * 240,
            life: 0.25 + Math.random() * 0.3,
            colour,
        });
    }
}

function updateSparks(dt) {
    const drift = state === 'running' && ship.alive ? scrollSpeed() : 0;
    for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += (s.vx - drift) * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
    }
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
}

// ---------------------------------------------------------------------------
// Fitting the window
// ---------------------------------------------------------------------------

const MIN_VIEW_W = 240;
const MAX_VIEW_W = 1200;
let viewScale = 1;                  // canvas pixels per world unit

// Makes the board the largest 720:440 rectangle the window has room for once the
// text around it and any touch buttons are counted.
function fitBoard() {
    const bar = document.getElementById('tc-bar');
    const pad = document.body.style;
    pad.paddingLeft = pad.paddingRight = pad.paddingBottom = '';
    if (bar && window.innerWidth > window.innerHeight) {
        // Sideways, the pad and the buttons each get their own margin.
        const l = bar.querySelector('.tc-left').getBoundingClientRect();
        const r = bar.querySelector('.tc-right').getBoundingClientRect();
        pad.paddingLeft = Math.ceil(l.right + 4) + 'px';
        pad.paddingRight = Math.ceil(window.innerWidth - r.left + 4) + 'px';
    } else if (bar) {
        pad.paddingBottom = Math.ceil(bar.getBoundingClientRect().height) + 'px';
    }

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    // The text wraps differently at different widths, so its height depends on
    // the answer: settle in a few passes, only ever shrinking.
    let w = MAX_VIEW_W;
    for (let pass = 0; pass < 4; pass++) {
        const chromeW = gameEl.offsetWidth - boardWrap.offsetWidth;
        const chromeH = gameEl.offsetHeight - boardWrap.offsetHeight;
        w = Math.max(MIN_VIEW_W, Math.floor(Math.min(w, roomW - chromeW, (roomH - chromeH) * CANVAS_W / CANVAS_H)));
        boardWrap.style.width = w + 'px';
        boardWrap.style.height = Math.floor(w * CANVAS_H / CANVAS_W) + 'px';
    }
    boardWrap.style.setProperty('--view-w', w + 'px');

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * dpr * CANVAS_H / CANVAS_W);
    viewScale = canvas.width / CANVAS_W;
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event, so compare a cheap key each frame and refit when it changes.
let fitKey = '';
function maybeFit() {
    const bar = document.getElementById('tc-bar');
    const now = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0,
        level, document.querySelector('.stats').offsetHeight].join();
    if (now === fitKey) return;
    fitKey = now;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const POOL_X = STAGES.length * LEVEL_DIST;      // where the tunnel opens on the pool
const FONT = 'Georgia, "Times New Roman", serif';

function glow(c, x, y, radius, colour, strength) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, `rgba(${colour}, ${strength})`);
    g.addColorStop(1, `rgba(${colour}, 0)`);
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function traceEdge(key, first, last) {
    for (let i = first; i <= last; i++) ctx.lineTo(i * COL_W - world.scrollX, terrainColumn(i)[key]);
}

function drawCave() {
    const first = Math.max(0, columnIndexAt(world.scrollX) - 1);
    const last = columnIndexAt(world.scrollX + CANVAS_W) + 2;

    // Daylight and water where the tunnel ends.
    const poolAt = POOL_X - world.scrollX;
    if (!endless && poolAt < CANVAS_W + 260) {
        const day = ctx.createLinearGradient(poolAt - 260, 0, poolAt + 260, 0);
        day.addColorStop(0, 'rgba(255, 240, 200, 0)');
        day.addColorStop(1, 'rgba(255, 244, 214, 0.95)');
        ctx.fillStyle = day;
        ctx.fillRect(poolAt - 260, 0, CANVAS_W + 600, CANVAS_H);
    }

    // The water running along the floor: a trickle at first, a stream by the end.
    const depth = 5 + 9 * clamp(world.scrollX / POOL_X, 0, 1);
    ctx.fillStyle = 'rgba(86, 170, 205, 0.55)';
    ctx.beginPath();
    ctx.moveTo(first * COL_W - world.scrollX, CANVAS_H);
    for (let i = first; i <= last; i++) {
        ctx.lineTo(i * COL_W - world.scrollX, terrainColumn(i).floor - depth + Math.sin(i * 0.9 - clock * 5) * 1.6);
    }
    ctx.lineTo(last * COL_W - world.scrollX, CANVAS_H);
    ctx.fill();

    // Roof and floor, drawn straight off the collision line.
    for (const key of ['ceiling', 'floor']) {
        const roof = key === 'ceiling';
        const rock = ctx.createLinearGradient(0, roof ? 0 : CANVAS_H, 0, CANVAS_H / 2);
        rock.addColorStop(0, '#4b3a29');
        rock.addColorStop(1, '#8d7150');
        ctx.fillStyle = rock;
        const outside = roof ? -12 : CANVAS_H + 12;
        ctx.beginPath();
        ctx.moveTo(first * COL_W - world.scrollX, outside);
        traceEdge(key, first, last);
        ctx.lineTo(last * COL_W - world.scrollX, outside);
        ctx.closePath();
        ctx.fill();
    }

    // Pick marks, slanting the way the workmen struck.
    ctx.strokeStyle = 'rgba(40, 27, 16, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = first; i <= last; i++) {
        const col = terrainColumn(i);
        const x = i * COL_W - world.scrollX;
        ctx.moveTo(x, col.ceiling - 8 - col.dustTop);
        ctx.lineTo(x + 6, col.ceiling - 15 - col.dustTop);
        ctx.moveTo(x, col.floor + 15 + col.dustBottom);
        ctx.lineTo(x + 6, col.floor + 8 + col.dustBottom);
    }
    ctx.stroke();

    // A pale rim along both rock faces: this line is what counts as touching.
    ctx.strokeStyle = '#e2c795';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    for (const key of ['ceiling', 'floor']) {
        ctx.beginPath();
        traceEdge(key, first, last);
        ctx.stroke();
    }
}

// Far wall of the tunnel, moving slower than the near rock.
function drawParallax() {
    ctx.strokeStyle = 'rgba(226, 199, 149, 0.07)';
    ctx.lineWidth = 3;
    const span = 90;
    const off = (world.scrollX * 0.4) % span;
    const n = Math.floor(world.scrollX * 0.4 / span);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const x = i * span - off;
        for (let r = 0; r < 4; r++) {
            const y = 60 + r * 90 + (((n + i) * 53 + r * 31) % 47);
            ctx.moveTo(x, y);
            ctx.lineTo(x + 22, y - 16);
        }
    }
    ctx.stroke();
}

// A white dove, facing right, with a small clay lamp held in its feet. The body
// fits the 30x14 box used for collisions; wing tips and lamp are only drawing.
function drawDove(x, y, tilt, lit) {
    const flap = Math.sin(clock * 16);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.fillStyle = '#cfd6de';                          // far wing
    ctx.beginPath();
    ctx.moveTo(5, -2);
    ctx.quadraticCurveTo(0, -8 - flap * 7, -9, -9 - flap * 9);
    ctx.quadraticCurveTo(-8, -3, -4, 0);
    ctx.fill();
    ctx.fillStyle = '#f7f5ef';
    ctx.beginPath();                                    // tail
    ctx.moveTo(-7, 0);
    ctx.lineTo(-17, -4);
    ctx.lineTo(-15, 0);
    ctx.lineTo(-17, 3);
    ctx.lineTo(-6, 3);
    ctx.fill();
    ctx.beginPath();                                    // body and head
    ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(9, -3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e09a4a';                          // beak
    ctx.beginPath();
    ctx.moveTo(12.5, -4);
    ctx.lineTo(16.5, -2.4);
    ctx.lineTo(12.5, -1.5);
    ctx.fill();
    ctx.fillStyle = '#2b2320';
    ctx.fillRect(9.8, -4.4, 1.6, 1.6);
    ctx.fillStyle = '#ffffff';                          // near wing
    ctx.strokeStyle = 'rgba(110, 120, 135, 0.6)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(4, -1);
    ctx.quadraticCurveTo(-3, -8 - flap * 9, -14, -7 - flap * 13);
    ctx.quadraticCurveTo(-11, 0, -4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b5683c';                          // lamp
    ctx.beginPath();
    ctx.ellipse(2, 8, 5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (lit) drawFlame(7, 6, 0.8);
    ctx.restore();
}

function drawFlame(x, y, size) {
    const f = size * (1 + Math.sin(clock * 21 + x) * 0.15);
    ctx.fillStyle = '#ffb03a';
    ctx.beginPath();
    ctx.moveTo(x, y - 9 * f);
    ctx.quadraticCurveTo(x + 4 * f, y - 2 * f, x, y);
    ctx.quadraticCurveTo(x - 4 * f, y - 2 * f, x, y - 9 * f);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(x, y - 2.4 * f, 1.5 * f, 0, Math.PI * 2);
    ctx.fill();
}

// An oil lamp on a small stone stand. Lit ones stay lit behind you.
function drawLamp(e, x, y) {
    ctx.fillStyle = '#c9ab78';
    ctx.fillRect(x - 4, y - 11, 8, 11);
    ctx.fillRect(x - 9, y - 3, 18, 3);
    ctx.fillStyle = '#cf7440';
    ctx.beginPath();
    ctx.ellipse(x, y - 14, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5e2f18';
    ctx.beginPath();
    ctx.ellipse(x - 1, y - 16, 6, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!e.alive && !e.struck) {
        glow(ctx, x, y - 20, 60, '255, 196, 92', 0.5);
        drawFlame(x + 9, y - 15, 1.3);
    }
}

function drawBat(e, x, y) {
    let lift = 0;
    if (!e.alive) {
        if (e.struck || e.gone > 0.8) return;
        // Sent off by the light: it flits up and away.
        ctx.globalAlpha = 1 - e.gone / 0.8;
        x += e.gone * 90;
        lift = e.gone * 110;
    }
    const cy = y - e.h / 2 - lift;
    const up = e.launched || !e.alive;
    const flap = up ? Math.sin(clock * 24 + e.x) * 7 : 0;
    const span = up ? 13 : 7;
    ctx.fillStyle = up ? '#8d6bb0' : '#6f558c';
    ctx.beginPath();
    for (const side of [-1, 1]) {
        ctx.moveTo(x, cy - 4);
        ctx.lineTo(x + side * span, cy - 5 - flap);
        ctx.lineTo(x + side * (span - 2), cy + 4 - flap * 0.4);
        ctx.lineTo(x + side * span * 0.5, cy + 2);
        ctx.lineTo(x, cy + 6);
    }
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, cy, 5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();                                    // ears
    ctx.moveTo(x - 5, cy - 4);
    ctx.lineTo(x - 4, cy - 12);
    ctx.lineTo(x, cy - 7);
    ctx.lineTo(x + 4, cy - 12);
    ctx.lineTo(x + 5, cy - 4);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(x - 3, cy - 5, 2, 2);
    ctx.fillRect(x + 1, cy - 5, 2, 2);
    ctx.globalAlpha = 1;
}

function drawStone(e, x, y) {
    if (!e.alive) return;
    if (e.launched && e.wait > 0) x += Math.sin(clock * 70) * 1.8;
    const t = y - e.h;
    ctx.fillStyle = '#b39a72';
    ctx.strokeStyle = e.launched ? '#ffd9a0' : '#e2c795';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 10, t + 2);
    ctx.lineTo(x + 9, t);
    ctx.lineTo(x + 11, t + 9);
    ctx.lineTo(x + 3, y);
    ctx.lineTo(x - 6, y - 3);
    ctx.lineTo(x - 11, t + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60, 40, 22, 0.6)';
    ctx.beginPath();
    ctx.moveTo(x - 3, t + 2);
    ctx.lineTo(x + 1, t + 9);
    ctx.lineTo(x - 2, t + 15);
    ctx.stroke();
}

function drawEntity(e) {
    const x = e.x - world.scrollX;
    if (e.type === 'fuel') drawLamp(e, x, e.y);
    else if (e.type === 'stone') drawStone(e, x, e.y);
    else drawBat(e, x, e.y);
}

// The dark parts of the tunnel: a small sheet of shadow with holes let into it
// wherever there is light, stretched over the board. Its low resolution is what
// makes the edges soft.
const shade = document.createElement('canvas');
shade.width = CANVAS_W / 4;
shade.height = CANVAS_H / 4;
const shadeCtx = shade.getContext('2d');

const lampReach = () => 210 + 130 * (fuel / FUEL_MAX);

function drawDark() {
    let dark = stageValue('dark', (world.scrollX + ship.x) / COL_W);
    // Daylight from the pool drives the last of the dark away.
    if (!endless) dark *= clamp((POOL_X - world.scrollX - CANVAS_W) / 400, 0, 1);
    if (dark < 0.02) return;
    const c = shadeCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, shade.width, shade.height);
    c.fillStyle = `rgba(10, 6, 4, ${dark * 0.9})`;
    c.fillRect(0, 0, shade.width, shade.height);
    c.scale(0.25, 0.25);
    c.globalCompositeOperation = 'destination-out';
    const hole = (x, y, radius) => {
        const g = c.createRadialGradient(x, y, radius * 0.35, x, y, radius);
        g.addColorStop(0, 'rgba(0, 0, 0, 1)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = g;
        c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };
    // The lamp shines mostly forward, where it is needed.
    if (ship.alive) hole(ship.x + 90, ship.y, lampReach());
    for (const e of entities) {
        const x = e.x - world.scrollX;
        if (e.type === 'fuel' && !e.struck) hole(x, e.y - 14, e.alive ? 34 : 110);
    }
    for (const b of bullets) hole(b.x - world.scrollX, b.y, 60);
    for (const m of bombs) hole(m.x - world.scrollX, m.y, 60);
    ctx.drawImage(shade, -10, -10, CANVAS_W + 20, CANVAS_H + 20);
}

function drawText(text, x, y, size, colour) {
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 13, 8, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

function draw() {
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.save();
    if (shakeTimer > 0) {
        ctx.translate((Math.random() - 0.5) * 8 * shakeTimer, (Math.random() - 0.5) * 8 * shakeTimer);
    }

    ctx.fillStyle = '#2a1e16';
    ctx.fillRect(-10, -10, CANVAS_W + 20, CANVAS_H + 20);
    drawParallax();
    if (ship.alive) glow(ctx, ship.x + 40, ship.y, lampReach(), '255, 190, 90', 0.3);
    drawCave();
    for (const e of entities) drawEntity(e);

    for (const m of bombs) {
        glow(ctx, m.x - world.scrollX, m.y, 16, '255, 180, 80', 0.6);
        ctx.fillStyle = '#fff0b8';
        ctx.beginPath();
        ctx.arc(m.x - world.scrollX, m.y, BOMB_R, 0, Math.PI * 2);
        ctx.fill();
    }
    for (const b of bullets) {
        const x = b.x - world.scrollX;
        glow(ctx, x, b.y, 16, '255, 236, 160', 0.5);
        ctx.fillStyle = '#fffbe2';
        ctx.fillRect(x - BULLET_W / 2, b.y - BULLET_H / 2, BULLET_W, BULLET_H);
    }

    drawDark();

    // Blinks while a fresh lamp has its moment of grace.
    if (ship.alive && !(graceTimer > 0 && Math.sin(clock * 30) > 0.3)) drawDove(ship.x, ship.y, ship.tilt * 0.8, true);

    for (const s of sparks) {
        ctx.globalAlpha = clamp(s.life * 2.6, 0, 1);
        ctx.fillStyle = s.colour;
        ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    if (state === 'running' || state === 'paused') {
        if (!ship.alive) drawText('The lamp went out', CANVAS_W / 2, 64, 24, '#ffd9a0');
        else if (bannerTimer > 0) {
            ctx.globalAlpha = Math.min(1, bannerTimer * 2);
            drawText(bannerText, CANVAS_W / 2, 64, 26, '#ffe2a3');
            ctx.globalAlpha = 1;
        }
        if (ship.alive && fuel < 25) {
            ctx.globalAlpha = 0.75 + 0.25 * Math.sin(clock * 8);
            drawText('Low on oil: light a lamp', CANVAS_W / 2, CANVAS_H - 24, 20, '#ff9d6b');
            ctx.globalAlpha = 1;
        }
    }
    ctx.restore();
}

// ---------------------------------------------------------------------------
// Main loop (real time). Physics runs through the same `step()` the tests use.
// ---------------------------------------------------------------------------

let lastTime = null;
function frame(t) {
    if (lastTime === null) lastTime = t;
    const dt = Math.min(0.05, (t - lastTime) / 1000);   // after a long frame, no leap
    lastTime = t;
    if (state === 'running') {
        step(dt);
        bannerTimer = Math.max(0, bannerTimer - dt);
    }
    if (state !== 'paused') {
        clock += dt;
        updateSparks(dt);
    }
    maybeFit();
    draw();
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const heldKeys = new Set();

const LEFT_KEYS = ['ArrowLeft', 'a'];
const RIGHT_KEYS = ['ArrowRight', 'd'];
const UP_KEYS = ['ArrowUp', 'w'];
const DOWN_KEYS = ['ArrowDown', 's'];
const MOVE_KEYS = [...LEFT_KEYS, ...RIGHT_KEYS, ...UP_KEYS, ...DOWN_KEYS];

// Letters are kept in lower case, so Shift or Caps Lock changing half way
// through a press cannot leave one stuck.
const keyOf = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key === 'Spacebar' ? ' ' : e.key);
const anyHeld = (keys) => keys.some((k) => heldKeys.has(k));
// The result of a run is up, but only just: a key meant for the flight must not
// dismiss it unread.
const resultFresh = () => (state === 'over' || state === 'won') && performance.now() - resultAt < RESULT_HOLD;

function refreshKeyDir() {
    steer(
        (anyHeld(RIGHT_KEYS) ? 1 : 0) - (anyHeld(LEFT_KEYS) ? 1 : 0),
        (anyHeld(DOWN_KEYS) ? 1 : 0) - (anyHeld(UP_KEYS) ? 1 : 0),
    );
}

window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;     // browser shortcuts
    const key = keyOf(e);
    const choosing = state === 'idle' || state === 'over' || state === 'won';

    if (key === 'p' || key === 'Escape') {
        if (!e.repeat && (state === 'running' || state === 'paused')) togglePause();
        return;
    }
    if (key === ' ' || key === 'Enter') {
        // A button reached with Tab is pressed by the browser itself.
        if (state !== 'running' && e.target.matches && e.target.matches('button:focus-visible')) return;
        e.preventDefault();
        if (state === 'running') {
            if (key === ' ') { heldKeys.add(' '); fire(); }
        } else if (!e.repeat && !resultFresh()) {
            if (state === 'paused') togglePause(); else startGame();
        }
        return;
    }
    if (choosing) {
        const d = RIGHT_KEYS.includes(key) - LEFT_KEYS.includes(key);
        if (d) {
            e.preventDefault();
            if (!e.repeat && !resultFresh()) movePick(d);
        }
        return;
    }
    if (key === 'x' || key === 'b') {
        heldKeys.add(key);
        dropBomb();
    } else if (MOVE_KEYS.includes(key)) {
        heldKeys.add(key);
        refreshKeyDir();
    } else {
        return;
    }
    e.preventDefault();
});

window.addEventListener('keyup', (e) => {
    if (heldKeys.delete(keyOf(e))) refreshKeyDir();
});

// Looking away pauses: nobody is flying.
function lookAway() {
    heldKeys.clear();
    refreshKeyDir();
    if (state === 'running') togglePause();
}
window.addEventListener('blur', lookAway);
document.addEventListener('visibilitychange', () => { if (document.hidden) lookAway(); });
window.addEventListener('pagehide', bankBest);

// --- Leading the dove with a finger (or the mouse) ---
// The dove moves by as much as the finger does, so a thumb never has to cover it.
const drag = { on: false, id: null, x: 0, y: 0, px: 0, py: 0 };
const DRAG_GAIN = 1.4;

// Starts any lead afresh from where the dove is now.
function leadFrom() {
    drag.x = ship.x;
    drag.y = ship.y;
}

canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'running' || drag.on || e.button !== 0) return;
    drag.on = true;
    drag.id = e.pointerId;
    drag.px = e.clientX;
    drag.py = e.clientY;
    leadFrom();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
canvas.addEventListener('pointermove', (e) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    const units = DRAG_GAIN * CANVAS_W / canvas.clientWidth;
    drag.x = clamp(drag.x + (e.clientX - drag.px) * units, SHIP_MIN_X, SHIP_MAX_X);
    drag.y = clamp(drag.y + (e.clientY - drag.py) * units, WALL_PAD, CANVAS_H - WALL_PAD);
    drag.px = e.clientX;
    drag.py = e.clientY;
});
for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (e) => { if (e.pointerId === drag.id) drag.on = false; });
}

btnStart.addEventListener('click', () => {
    if (state === 'paused') togglePause();
    else if (state !== 'running') startGame();
});
btnQuit.addEventListener('click', quitGame);
btnPrev.addEventListener('click', () => movePick(-1));
btnNext.addEventListener('click', () => movePick(1));

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

best = Math.max(0, load('cavern-raider-best'));
reached = clamp(load('cavern-raider-reached'), 1, STAGES.length);
pick = reached - 1;
score = 0;
killScore = 0;
lives = START_LIVES;
fuel = FUEL_MAX;
level = 1;
respawnTimer = 0;
gunCooldown = 0;
bombCooldown = 0;
shakeTimer = 0;
terrain.seed = TUNNEL_SEED;
ship.y = (ceilingAt(ship.x) + floorAt(ship.x)) / 2;
spawnAhead();
toTitle();
requestAnimationFrame(frame);
