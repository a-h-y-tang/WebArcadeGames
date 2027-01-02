// Ophir Gold: rules and state. A miner gathers the gold of twelve mines while rock
// badgers run after him; the only tool is a pick that opens the brick diagonally
// below. All motion is per second and goes through step(dt), so the tests can play
// without waiting for frames.
//
// Everybody is either at rest on a cell of the grid or on the way to the next one, and
// every rule is decided on whole cells. The code calls the badgers guards.

// --- Grid ---
const TILE = 30;
const COLS = 24;
const ROWS = 14;
const CANVAS_W = COLS * TILE;
const CANVAS_H = ROWS * TILE;

// --- Speeds (tiles per second) ---
const RUN_SPEED = 6.2;
const CLIMB_SPEED = 5.2;
const ROPE_SPEED = 5.6;
const FALL_SPEED = 9.5;
const GUARD_BASE = 3.6;
const GUARD_STEP = 0.12;       // added for each mine
const GUARD_CLIMB_OUT = 4.0;

// --- Digging (seconds) ---
const HOLE_TIME = 5.0;         // how long a hole stays open
const HOLE_WARN = 1.2;         // the end of that time, drawn as closing
const DIG_COOLDOWN = 0.3;
const GUARD_TRAP_TIME = 3.2;
const GUARD_RESPAWN = 1.5;
const RESPAWN_ROOM = 4;        // cells between a badger's start and the miner

// --- Points and lives ---
const START_LIVES = 3;
const GOLD_POINTS = 250;
const CRUSH_POINTS = 75;       // once for each badger in a mine
const LEVEL_BONUS = 1500;
const QUICK_TIME = 120;        // seconds; each whole one left over pays
const QUICK_POINTS = 10;

const DEATH_PAUSE = 1.2;
const TOUCH_DIST = 0.55;
const MAX_STEP = 1 / 60;
const EPS = 1e-6;

// --- State ---
// state: 'idle' | 'running' | 'dying' | 'paused' | 'cleared' | 'over' | 'won'
let state = 'idle';
let resumeTo = 'running';      // what a pause goes back to
let score = 0, best = 0, lives = START_LIVES, level = 1, goldLeft = 0;
let mineScore = 0;             // the score on entering this mine
let mineTime = 0;              // seconds spent in it, over every life
let quickBonus = 0;            // what quick work paid in the mine just cleared
let reached = 1;               // how many mines are open

let grid = [];
let holes = [];                // { c, r, t }, with t seconds left
let guards = [];
let player = null;
let deathTimer = 0;
let animTime = 0;

// The directions being held. Only the input code sets these.
const keys = { left: false, right: false, up: false, down: false };

// ---------------------------------------------------------------------------
// The grid
// ---------------------------------------------------------------------------

const inBounds = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS;
const tileAt = (c, r) => (inBounds(c, r) ? grid[r][c] : '@');
const escapeActive = () => goldLeft === 0;
const isRope = (c, r) => tileAt(c, r) === '-';

function isBlocking(c, r) {
    const t = tileAt(c, r);
    return t === '#' || t === '@';
}

function isLadder(c, r) {
    const t = tileAt(c, r);
    return t === 'H' || (t === 'S' && escapeActive());
}

/** Is a badger stuck in the hole at (c, r), or still climbing out of it? */
function isPlugged(c, r) {
    return guards.some((g) => (g.state === 'trapped' || g.state === 'climbing') && g.x === c && g.hole === r);
}

const canEnter = (c, r) => !isBlocking(c, r) && !isPlugged(c, r);

function isSupported(c, r) {
    return isLadder(c, r) || isRope(c, r) || isBlocking(c, r + 1) || isLadder(c, r + 1) || isPlugged(c, r + 1);
}

const holeAt = (c, r) => holes.some((h) => h.c === c && h.r === r);

// ---------------------------------------------------------------------------
// The mine
// ---------------------------------------------------------------------------

function loadMine(n) {
    level = n;
    grid = MINES[n - 1].rows.map((row) => [...row]);
    guards = [];
    holes = [];
    goldLeft = 0;
    grid.forEach((row, r) => row.forEach((t, c) => {
        if (t === '$') goldLeft++;
        if (t === 'P') player = makeEntity(c, r);
        if (t === 'G') spawnGuard(c, r);
        if (t === 'P' || t === 'G') row[c] = '.';
    }));
}

function makeEntity(c, r) {
    return { x: c, y: r, facing: 1, move: null, falling: false, digCooldown: 0, isGuard: false };
}

function spawnGuard(c, r) {
    // `hole` is the row of the hole it sits in, and `paid` whether it has been paid for.
    const g = Object.assign(makeEntity(c, r), {
        isGuard: true, spawn: { c, r }, state: 'active', timer: 0, hole: -1, paid: false,
    });
    guards.push(g);
    return g;
}

function placeEntity(e, c, r) {
    e.x = c;
    e.y = r;
    e.move = null;
    e.falling = false;
}

const placePlayer = (c, r) => placeEntity(player, c, r);

// ---------------------------------------------------------------------------
// Moving
// ---------------------------------------------------------------------------

function guardSpeed() {
    return GUARD_BASE + (level - 1) * GUARD_STEP;
}

function moveSpeed(e, kind) {
    if (kind === 'fall') return FALL_SPEED;
    if (e.isGuard) {
        const s = guardSpeed();
        return kind === 'climb' ? s * 0.9 : s;
    }
    if (kind === 'climb') return CLIMB_SPEED;
    if (kind === 'rope') return ROPE_SPEED;
    return RUN_SPEED;
}

// Queues a one-cell move if the rules allow it. Horizontal moves need footing,
// upward moves need a ladder to climb into, downward moves just need somewhere
// to go.
function startMove(e, dx, dy) {
    const c = Math.round(e.x);
    const r = Math.round(e.y);
    const tc = c + dx;
    const tr = r + dy;
    if (!canEnter(tc, tr)) return false;

    if (dx !== 0) {
        if (!isSupported(c, r)) return false;
        e.move = { dx, dy: 0, tx: tc, ty: r, speed: moveSpeed(e, isRope(c, r) ? 'rope' : 'run') };
        return true;
    }
    if (dy < 0) {
        if (!isLadder(tc, tr)) return false;
        e.move = { dx: 0, dy: -1, tx: c, ty: tr, speed: moveSpeed(e, 'climb') };
        return true;
    }
    e.move = {
        dx: 0,
        dy: 1,
        tx: c,
        ty: tr,
        speed: moveSpeed(e, isLadder(tc, tr) ? 'climb' : 'fall'),
    };
    return true;
}

// Reversing mid-stride keeps the controls from feeling sticky: the target
// simply becomes the cell the entity just left.
function maybeReverse(e, dx) {
    const m = e.move;
    if (!m || m.dy !== 0 || m.dx === dx || e.falling) return;
    if (!canEnter(m.tx - m.dx, m.ty)) return; // it was a hole, and has closed
    m.tx -= m.dx;
    m.dx = -m.dx;
}

function advanceEntity(e, dt, decide) {
    let budget = dt;
    let spins = 0;
    while (budget > EPS && spins++ < 32) {
        if (!e.move) {
            const c = Math.round(e.x);
            const r = Math.round(e.y);
            if (!isSupported(c, r)) {
                e.falling = true;
                if (!startMove(e, 0, 1)) {
                    e.falling = false;
                    break;
                }
                e.move.speed = FALL_SPEED;
            } else {
                e.falling = false;
                if (!decide(e)) break;
            }
        }
        const m = e.move;
        const left = m.dx !== 0 ? Math.abs(m.tx - e.x) : Math.abs(m.ty - e.y);
        const dist = m.speed * budget;
        if (dist < left - EPS) {
            e.x += m.dx * dist;
            e.y += m.dy * dist;
            budget = 0;
        } else {
            e.x = m.tx;
            e.y = m.ty;
            e.move = null;
            budget -= left / m.speed;
            onArrive(e);
            // Arriving can take an entity out of play (a guard dropping into a
            // hole), and it must not keep sliding on the rest of the frame.
            if (e.isGuard && e.state !== 'active') break;
        }
    }
}

function onArrive(e) {
    const c = Math.round(e.x);
    const r = Math.round(e.y);
    if (e.isGuard) {
        // A hole is a trap for guards only; the player drops straight through.
        if (e.state === 'active' && holeAt(c, r)) trapGuard(e);
        return;
    }
    if (grid[r][c] === '$') {
        grid[r][c] = '.';
        goldLeft--;
        score += GOLD_POINTS;
        updateHud();
    }
}

function playerDecide(e) {
    if (keys.up && startMove(e, 0, -1)) return true;
    if (keys.down && startMove(e, 0, 1)) return true;
    if (keys.left) {
        e.facing = -1;
        if (startMove(e, -1, 0)) return true;
    }
    if (keys.right && !keys.left) {
        e.facing = 1;
        if (startMove(e, 1, 0)) return true;
    }
    return false;
}

function updatePlayer(dt) {
    if (keys.left) maybeReverse(player, -1);
    else if (keys.right) maybeReverse(player, 1);
    advanceEntity(player, dt, playerDecide);
    if (player.digCooldown > 0) player.digCooldown -= dt;
}

// ---------------------------------------------------------------------------
// Digging
// ---------------------------------------------------------------------------

/** May somebody at (c, r) open the brick below and to one side? */
function canDig(c, r, dir) {
    return isSupported(c, r) && !isLadder(c, r) && !isRope(c, r)
        && tileAt(c + dir, r + 1) === '#' && !isBlocking(c + dir, r);
}

// Goes by the cell the miner is nearest to, so that he can dig on the run.
function dig(dir) {
    if (state !== 'running') return false;
    if (player.falling) return false;
    if (player.digCooldown > 0) return false;

    const c = Math.round(player.x);
    const r = Math.round(player.y);
    if (!canDig(c, r, dir)) return false;

    grid[r + 1][c + dir] = '.';
    holes.push({ c: c + dir, r: r + 1, t: HOLE_TIME });
    player.facing = dir;
    player.digCooldown = DIG_COOLDOWN;
    return true;
}

const isAt = (e, c, r) => Math.round(e.x) === c && Math.round(e.y) === r;

function updateHoles(dt) {
    for (const h of holes) h.t -= dt;
    for (const h of holes.filter((o) => o.t <= 0)) {
        holes.splice(holes.indexOf(h), 1);
        grid[h.r][h.c] = '#';
        for (const g of guards) if (g.state !== 'dead' && isAt(g, h.c, h.r)) crushGuard(g);
        if (isAt(player, h.c, h.r)) killPlayer();
        for (const e of [player, ...guards]) {
            // Somebody who has only begun to step in goes back where they came from.
            if (e.move && e.move.tx === h.c && e.move.ty === h.r && !isAt(e, h.c, h.r)) {
                placeEntity(e, e.move.tx - e.move.dx, e.move.ty - e.move.dy);
            }
        }
    }
}

// ---------------------------------------------------------------------------
// The badgers
// ---------------------------------------------------------------------------

function trapGuard(g) {
    placeEntity(g, Math.round(g.x), Math.round(g.y));
    g.state = 'trapped';
    g.timer = GUARD_TRAP_TIME;
    g.hole = g.y;
}

function crushGuard(g) {
    g.state = 'dead';
    g.timer = GUARD_RESPAWN;
    g.move = null;
    if (g.paid) return; // or one badger could be caught for points without end
    g.paid = true;
    score += CRUSH_POINTS;
    updateHud();
}

// The cells an entity can step to from (c, r), using the same rules as
// startMove(). Unsupported cells only ever lead downwards.
function neighbors(c, r) {
    const out = [];
    if (isSupported(c, r)) {
        if (canEnter(c - 1, r)) out.push([c - 1, r]);
        if (canEnter(c + 1, r)) out.push([c + 1, r]);
        if (isLadder(c, r - 1)) out.push([c, r - 1]);
    }
    if (canEnter(c, r + 1)) out.push([c, r + 1]);
    return out;
}

// Breadth-first search over the movement graph; returns the first cell to walk
// to, or null when the player cannot be reached at all.
function bfsStep(sc, sr, tc, tr) {
    const key = (c, r) => r * COLS + c;
    const from = new Map([[key(sc, sr), null]]);
    const queue = [[sc, sr]];
    for (const cell of queue) { // grows as it goes
        if (cell[0] === tc && cell[1] === tr) {
            let step = null;
            for (let at = cell; from.get(key(...at)); at = from.get(key(...at))) step = at;
            return step;
        }
        for (const next of neighbors(...cell)) {
            if (from.has(key(...next))) continue;
            from.set(key(...next), cell);
            queue.push(next);
        }
    }
    return null;
}

function guardDecide(g) {
    const c = Math.round(g.x);
    const r = Math.round(g.y);
    const pc = Math.round(player.x);
    const pr = Math.round(player.y);

    const next = bfsStep(c, r, pc, pr);
    if (next) {
        g.facing = Math.sign(next[0] - c) || g.facing;
        if (startMove(g, next[0] - c, next[1] - r)) return true;
    }

    // No route: shuffle towards the player anyway, which is what walks guards
    // into freshly dug holes.
    if (pr < r && startMove(g, 0, -1)) return true;
    const dx = Math.sign(pc - c);
    if (dx) {
        g.facing = dx;
        if (startMove(g, dx, 0)) return true;
    }
    if (pr > r && startMove(g, 0, 1)) return true;
    return false;
}

function climbOut(g, dt) {
    const top = g.hole - 1;
    if (isBlocking(g.x, top)) { // it was a hole itself, and has closed
        g.y = g.hole;
        g.state = 'trapped';
        return;
    }
    g.y -= GUARD_CLIMB_OUT * dt;
    if (g.y > top) return;
    placeEntity(g, g.x, top);
    g.state = 'active';
    // The hole is still open below, so it steps off to one side or it would fall back in.
    const towards = Math.sign(player.x - g.x) || g.facing;
    const dx = [towards, -towards].find((d) => canEnter(g.x + d, top));
    if (!dx) return;
    g.facing = dx;
    g.move = { dx, dy: 0, tx: g.x + dx, ty: top, speed: moveSpeed(g, 'run') };
}

function updateGuards(dt) {
    for (const g of guards) {
        if (g.state === 'dead') {
            g.timer -= dt;
            const room = Math.abs(player.x - g.spawn.c) + Math.abs(player.y - g.spawn.r);
            if (g.timer <= 0 && room >= RESPAWN_ROOM) {
                placeEntity(g, g.spawn.c, g.spawn.r);
                g.state = 'active';
            }
            continue;
        }
        if (g.state === 'trapped') {
            g.timer -= dt;
            if (g.timer <= 0 && !isBlocking(g.x, g.hole - 1)) g.state = 'climbing';
            continue;
        }
        if (g.state === 'climbing') {
            climbOut(g, dt);
            continue;
        }
        advanceEntity(g, dt, guardDecide);
    }
}

function guardTouchingPlayer() {
    return guards.some(
        (g) =>
            g.state === 'active' &&
            Math.abs(g.x - player.x) < TOUCH_DIST &&
            Math.abs(g.y - player.y) < TOUCH_DIST
    );
}

// ---------------------------------------------------------------------------
// A game
// ---------------------------------------------------------------------------

function enterMine(n) {
    loadMine(n);
    mineScore = score;
    mineTime = 0;
    quickBonus = 0;
    state = 'running';
    hideOverlay();
    updateHud();
}

/** Starts a new game at a mine counted from 0. */
function startGame(from = 0) {
    score = 0;
    lives = START_LIVES;
    enterMine(from + 1);
}

function nextMine() {
    enterMine(level + 1);
}

function keepBest() {
    best = Math.max(best, loadBest()); // another tab may have beaten it
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, String(best));
}

function killPlayer() {
    if (state !== 'running') return;
    lives--;
    state = 'dying';
    deathTimer = DEATH_PAUSE;
    updateHud();
}

/** After the pause that follows a lost life. */
function afterDeath() {
    if (lives <= 0) {
        finish('over');
        return;
    }
    score = mineScore; // the gold is back, and will be paid for again
    loadMine(level);
    state = 'running';
    updateHud();
}

function finish(how) {
    state = how;
    keepBest();
    updateHud();
    showScreen(how);
}

function clearMine() {
    quickBonus = QUICK_POINTS * Math.max(0, Math.floor(QUICK_TIME - mineTime));
    score += LEVEL_BONUS + quickBonus;
    if (level === MINES.length) {
        finish('won');
        return;
    }
    reached = Math.max(level + 1, loadReached()); // another tab may be further on
    store.set(REACHED_KEY, String(reached));
    finish('cleared');
}

function pauseGame() {
    if (state !== 'running' && state !== 'dying') return;
    resumeTo = state;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = resumeTo;
    hideOverlay();
}

function togglePause() {
    if (state === 'paused') resumeGame();
    else pauseGame();
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

function step(dt) {
    if (state === 'dying') {
        deathTimer -= dt;
        if (deathTimer <= 0) afterDeath();
        return;
    }
    if (state !== 'running') return;

    animTime += dt;
    mineTime += dt;
    updatePlayer(dt);
    updateGuards(dt);
    updateHoles(dt);
    if (guardTouchingPlayer()) killPlayer();
    if (state === 'running' && goldLeft === 0 && Math.round(player.y) === 0) clearMine();
}

/** Plays `dt` seconds in steps short enough to be the same on any screen. */
function advance(dt) {
    const n = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-9));
    for (let i = 0; i < n; i++) step(dt / n);
}

keepHiddenGame();
reached = loadReached();
best = loadBest();
loadMine(1);
