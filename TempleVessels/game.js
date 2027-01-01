// Temple Vessels: the rules. No page and no canvas here.
//
// The runner walks, climbs, hangs from ropes, and digs a hole in the brick to
// either side below. Guards give chase; one that steps on a hole falls in, and is
// stuck until it climbs out or the brick closes over it. Find every vessel, then
// climb to the top row.
//
// Everything moves a cell at a time on a timer, and all of it goes through
// step(dt), so the tests can play the real game without a clock.

const TILE = {
    EMPTY: 0,
    BRICK: 1,
    SOLID: 2,
    LADDER: 3,
    BAR: 4,     // a rope
    GOLD: 5,    // a vessel
    EXIT: 6,    // a ladder home: nothing at all until every vessel is found
};

const CHAR_TILES = {
    '#': TILE.BRICK, '=': TILE.SOLID, H: TILE.LADDER, '-': TILE.BAR, $: TILE.GOLD, S: TILE.EXIT,
};

// Seconds to cross one cell.
const MOVE_INTERVAL = 0.10;
const CLIMB_INTERVAL = 0.12;
const FALL_INTERVAL = 0.07;
const GUARD_MOVE_INTERVAL = 0.19;
const GUARD_FALL_INTERVAL = 0.09;

const GUARD_TRAP_TIME = 3; // in a hole, before climbing out
const HOLE_TIME = 5;       // before a hole closes
const AWAY_TIME = 2;       // a buried guard is gone at least this long
const AWAY_ROOM = 5;       // and comes back only with the runner this far off

const START_LIVES = 3;
const EXTRA_LIFE_EVERY = 4;
const GOLD_POINTS = 100;
const TRAP_POINTS = 50;
const BURY_POINTS = 100;
const LEVEL_POINTS = 500;
const LIFE_POINTS = 100;
const PAID_CATCHES = 10;   // traps and burials that pay, in one storehouse
const BONUS_TIME = 120;    // seconds
const BONUS_POINTS = 5;    // for each of them left over

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let COLS = 30;
let ROWS = 18;
let grid = [];             // grid[row][col], a TILE
let holes = [];            // { c, r, timer }
let guards = [];
let player = makeActor(0, 0, 1);
let playerSpawn = { c: 0, r: 0 };
let particles = [];

let state = 'idle';        // idle, running, paused, cleared, gameover, won
let waiting = false;       // a fresh start: nothing moves until the player does
let caught = '';           // what cost the last life: 'guard', 'hole' or ''
let score = 0;
let lives = START_LIVES;
let level = 1;
let goldRemaining = 0;
let exitOpen = false;
let openFor = 0;           // seconds since the ladders home appeared
let clock = 0;             // seconds played in this storehouse
let catches = 0;           // traps and burials so far in it
let timeBonus = 0;         // what the last storehouse paid for speed
let best = loadBest();
let reached = loadReached(); // how many storehouses are open

const input = { dx: 0, dy: 0 };

function makeActor(c, r, face) {
    return {
        c, r, face,
        from: { c, r },    // the cell it is coming from, for drawing
        pace: MOVE_INTERVAL,
        timer: 0,
        falling: false,
        frame: 0,
    };
}

function place(actor, c, r) {
    Object.assign(actor, { c, r, from: { c, r }, timer: 0, falling: false });
}

function moveActor(actor, c, r) {
    actor.from = { c: actor.c, r: actor.r };
    actor.c = c;
    actor.r = r;
    actor.frame++;
}

// ---------------------------------------------------------------------------
// The map
// ---------------------------------------------------------------------------

const inBounds = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;
const rawTileAt = (c, r) => (inBounds(c, r) ? grid[r][c] : TILE.SOLID);

/** What a cell is right now: a ladder home is nothing until it appears. */
function tileAt(c, r) {
    const t = rawTileAt(c, r);
    if (t !== TILE.EXIT) return t;
    return exitOpen ? TILE.LADDER : TILE.EMPTY;
}

const isBlocking = (t) => t === TILE.BRICK || t === TILE.SOLID;
const isPassable = (c, r) => !isBlocking(tileAt(c, r));
const holeAt = (c, r) => holes.find((h) => h.c === c && h.r === r) || null;
const isAway = (g) => g.away > 0;
const guardAt = (c, r, except) => guards.find((g) => g !== except && !isAway(g) && g.c === c && g.r === r) || null;

/** Can somebody stay in this cell, or do they fall? */
function isSupported(c, r) {
    const here = tileAt(c, r);
    if (here === TILE.LADDER || here === TILE.BAR) return true;
    if (holeAt(c, r)) return true; // a hole is a pit: its rim holds whoever is in it
    const below = tileAt(c, r + 1);
    if (isBlocking(below) || below === TILE.LADDER) return true;
    const under = guardAt(c, r + 1);
    return Boolean(under && under.trapped);
}

function loadLevelLines(lines) {
    ROWS = lines.length;
    COLS = Math.max(...lines.map((l) => l.length));
    guards = [];
    holes = [];
    particles = [];
    exitOpen = false;
    openFor = 0;
    goldRemaining = 0;
    clock = 0;
    catches = 0;
    waiting = false;
    caught = '';
    playerSpawn = { c: 0, r: 0 };

    grid = lines.map((line, r) => Array.from({ length: COLS }, (_, c) => {
        const ch = line[c];
        const tile = CHAR_TILES[ch] || TILE.EMPTY;
        if (tile === TILE.GOLD) goldRemaining++;
        if (ch === 'P') playerSpawn = { c, r };
        if (ch === 'G') guards.push({ ...makeActor(c, r, -1), spawn: { c, r }, trapped: false, trapTimer: 0, away: 0 });
        return tile;
    }));

    player = makeActor(playerSpawn.c, playerSpawn.r, 1);
    setInput(0, 0);
    updateHud();
}

function loadLevel(n) {
    level = n;
    loadLevelLines(LEVELS[n - 1].map);
    waiting = true;
    updateHud();
}

// ---------------------------------------------------------------------------
// The runner
// ---------------------------------------------------------------------------

function setInput(dx, dy) {
    input.dx = dx;
    input.dy = dy;
}

const setPlayerCell = (c, r) => place(player, c, r);

function movePlayerTo(c, r) {
    moveActor(player, c, r);
    if (rawTileAt(c, r) === TILE.GOLD) collectGold(c, r);
}

function collectGold(c, r) {
    grid[r][c] = TILE.EMPTY;
    goldRemaining--;
    score += GOLD_POINTS;
    spawnSparks(c, r, '#ffd970', 8);
    if (goldRemaining <= 0) {
        goldRemaining = 0;
        exitOpen = true;
        grid.forEach((row, rr) => row.forEach((t, cc) => {
            if (t === TILE.EXIT) spawnSparks(cc, rr, '#8ce0ff', 1);
        }));
    }
    updateHud();
}

function applyPlayerInput() {
    // Ladders and drops beat a sideways press at the same moment.
    if (input.dy < 0 && tileAt(player.c, player.r) === TILE.LADDER && isPassable(player.c, player.r - 1)) {
        movePlayerTo(player.c, player.r - 1);
        return true;
    }
    if (input.dy > 0 && isPassable(player.c, player.r + 1)) {
        movePlayerTo(player.c, player.r + 1);
        return true;
    }
    if (input.dx !== 0) {
        player.face = input.dx;
        if (isPassable(player.c + input.dx, player.r)) {
            movePlayerTo(player.c + input.dx, player.r);
            return true;
        }
    }
    return false;
}

function updatePlayer(dt) {
    player.timer += dt;
    for (;;) {
        player.falling = !isSupported(player.c, player.r);
        const climbing = tileAt(player.c, player.r) === TILE.LADDER;
        player.pace = player.falling ? FALL_INTERVAL : climbing ? CLIMB_INTERVAL : MOVE_INTERVAL;
        if (player.timer < player.pace) return;
        if (player.falling) movePlayerTo(player.c, player.r + 1);
        else if (!applyPlayerInput()) {
            player.timer = player.pace; // ready, so the next press acts at once
            return;
        }
        player.timer -= player.pace;
    }
}

function dig(dir) {
    if (state !== 'running') return false;
    waiting = false;
    const c = player.c + dir;
    const r = player.r + 1;
    if (!isSupported(player.c, player.r)) return false;
    const here = tileAt(player.c, player.r);
    if (here === TILE.LADDER || here === TILE.BAR) return false; // no footing
    if (rawTileAt(c, r) !== TILE.BRICK || !isPassable(c, player.r)) return false;

    grid[r][c] = TILE.EMPTY;
    holes.push({ c, r, timer: 0 });
    player.face = dir;
    spawnSparks(c, r, '#c98a55', 8);
    return true;
}

function updateHoles(dt) {
    for (const hole of holes) hole.timer += dt;
    const closing = holes.filter((h) => h.timer >= HOLE_TIME);
    holes = holes.filter((h) => h.timer < HOLE_TIME);
    for (const { c, r } of closing) {
        grid[r][c] = TILE.BRICK;
        spawnSparks(c, r, '#8a5a2b', 6);
        const guard = guardAt(c, r);
        if (guard) buryGuard(guard);
    }
    if (closing.some(({ c, r }) => c === player.c && r === player.r)) killPlayer('hole');
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

const canGuardGo = (g, c, r) => isPassable(c, r) && !guardAt(c, r, g);

/**
 * The first step of the shortest way to the runner, or null if there is none.
 * Guards do not see holes: to them an open one is still floor.
 */
function routeStep(g) {
    const key = (c, r) => r * COLS + c;
    const seen = new Set([key(g.c, g.r)]);
    const queue = [{ c: g.c, r: g.r, step: null }];
    for (const at of queue) {
        if (at.c === player.c && at.r === player.r) return at.step;
        const look = (dc, dr) => {
            const c = at.c + dc;
            const r = at.r + dr;
            if (!isPassable(c, r) || seen.has(key(c, r))) return;
            seen.add(key(c, r));
            queue.push({ c, r, step: at.step || [dc, dr] });
        };
        const overHole = holeAt(at.c, at.r + 1);
        const runnerBelow = at.c === player.c && at.r + 1 === player.r;
        if (!overHole || runnerBelow) look(0, 1);
        if (!overHole && !isSupported(at.c, at.r)) continue;
        if (tileAt(at.c, at.r) === TILE.LADDER) look(0, -1);
        const side = Math.sign(player.c - at.c) || 1;
        look(side, 0);
        look(-side, 0);
    }
    return null;
}

function chooseGuardMove(g) {
    const route = routeStep(g);
    if (route && canGuardGo(g, g.c + route[0], g.r + route[1])) return route;
    // No way there, or another guard is in it: keep moving about.
    const here = tileAt(g.c, g.r);
    const side = Math.sign(player.c - g.c) || g.face;
    const options = [[side, 0], [-side, 0], [0, 1]];
    if (here === TILE.LADDER) options.push([0, -1]);
    return options.find(([dc, dr]) => canGuardGo(g, g.c + dc, g.r + dr)) || [0, 0];
}

/** Guards never stop coming, so only the first few catches pay. */
function payForCatch(points) {
    if (catches < PAID_CATCHES) score += points;
    catches++;
    updateHud();
}

function trapGuard(g) {
    g.trapped = true;
    g.trapTimer = 0;
    payForCatch(TRAP_POINTS);
}

function sendToPost(g, away) {
    place(g, g.spawn.c, g.spawn.r);
    g.trapped = false;
    g.trapTimer = 0;
    g.away = away;
}

function buryGuard(g) {
    sendToPost(g, AWAY_TIME);
    payForCatch(BURY_POINTS);
}

function climbOut(g) {
    const pref = Math.sign(player.c - g.c) || 1;
    for (const dir of [pref, -pref]) {
        if (!canGuardGo(g, g.c + dir, g.r - 1) || !isSupported(g.c + dir, g.r - 1)) continue;
        moveActor(g, g.c + dir, g.r - 1);
        g.face = dir;
        g.trapped = false;
        g.timer = 0;
        return;
    }
}

function updateGuard(g, dt) {
    if (isAway(g)) {
        const near = Math.abs(player.c - g.c) + Math.abs(player.r - g.r) < AWAY_ROOM || guardAt(g.c, g.r, g);
        g.away = near ? Math.max(g.away - dt, dt) : g.away - dt;
        return;
    }
    if (g.trapped) {
        g.trapTimer += dt;
        if (g.trapTimer >= GUARD_TRAP_TIME) climbOut(g);
        return;
    }
    g.timer += dt;
    for (;;) {
        g.falling = !isSupported(g.c, g.r);
        g.pace = g.falling ? GUARD_FALL_INTERVAL : GUARD_MOVE_INTERVAL;
        if (g.timer < g.pace) return;
        const [dc, dr] = g.falling ? [0, 1] : chooseGuardMove(g);
        if (!dc && !dr) {
            g.timer = g.pace;
            return;
        }
        g.timer -= g.pace;
        moveActor(g, g.c + dc, g.r + dr);
        if (dc) g.face = dc;
        if (g.c === player.c && g.r === player.r) return; // caught, even in a hole
        if (holeAt(g.c, g.r)) {
            trapGuard(g);
            return;
        }
    }
}

// ---------------------------------------------------------------------------
// Lives, storehouses, the end
// ---------------------------------------------------------------------------

function killPlayer(by) {
    lives--;
    caught = by;
    spawnSparks(player.c, player.r, '#ef5d5d', 14);
    if (lives <= 0) {
        lives = 0;
        endGame('gameover', 'over');
        return;
    }
    // Everybody back to where they began. What was found stays found.
    for (const { c, r } of holes) grid[r][c] = TILE.BRICK;
    holes = [];
    place(player, playerSpawn.c, playerSpawn.r);
    for (const g of guards) sendToPost(g, 0);
    letGo(); // a key held as it happened must not run on
    waiting = true;
    updateHud();
}

function checkCaught() {
    if (!guards.some((g) => !g.trapped && !isAway(g) && g.c === player.c && g.r === player.r)) return false;
    killPlayer('guard');
    return true;
}

function completeLevel() {
    timeBonus = Math.max(0, BONUS_TIME - Math.floor(clock)) * BONUS_POINTS;
    score += LEVEL_POINTS + lives * LIFE_POINTS + timeBonus;
    if (level === LEVELS.length) {
        endGame('won', 'won');
        return;
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives++;
    reached = Math.max(loadReached(), level + 1); // read again: another tab may be further on
    store.set(REACHED_KEY, String(reached));
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function nextLevel() {
    state = 'running';
    loadLevel(level + 1);
    hideOverlay();
}

function keepBest() {
    best = Math.max(loadBest(), score); // read again: another tab may have done better
    store.set(BEST_KEY, String(best));
}

function endGame(how, card) {
    state = how;
    keepBest();
    updateHud();
    showScreen(card);
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    state = 'running';
    loadLevel(n);
    hideOverlay();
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

function togglePause() {
    if (state === 'paused') resumeGame();
    else pauseGame();
}

// ---------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------

function step(dt) {
    if (state !== 'running') return;
    if (input.dx || input.dy) waiting = false;
    if (waiting) return;
    clock += dt;
    if (exitOpen) openFor += dt;

    const livesBefore = lives;
    updateHoles(dt);
    if (lives !== livesBefore) return;
    updatePlayer(dt);
    if (checkCaught()) return;
    for (const g of guards) {
        updateGuard(g, dt);
        if (checkCaught()) return;
    }
    if (exitOpen && player.r === 0) completeLevel();
}

// Sparks are only for show: nothing in the rules reads them.
function spawnSparks(c, r, color, count) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: c + 0.2 + Math.random() * 0.6,
            y: r + 0.2 + Math.random() * 0.6,
            vx: (Math.random() - 0.5) * 2.2,
            vy: -Math.random() * 2.2,
            life: 0.5 + Math.random() * 0.3,
            age: 0,
            color,
        });
    }
}

function updateParticles(dt) {
    for (const p of particles) {
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 9 * dt;
    }
    particles = particles.filter((p) => p.age < p.life);
}
