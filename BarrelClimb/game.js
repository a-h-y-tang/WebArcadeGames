// Barrel Climb: rules and state. A watchman runs, jumps and climbs up a tower to
// the trumpet at the top while barrels roll down. All motion is per second and
// goes through step(dt), so the tests can play without waiting for frames.

// --- The board ---
const CANVAS_W = 600;
const CANVAS_H = 480;
const FLOOR_Y = [450, 360, 270, 180, 90]; // the ground first
const TOP_FLOOR = FLOOR_Y.length - 1;
const LADDER_GRAB = 14;        // how close to a ladder's middle he must stand

// --- The watchman ---
const PLAYER_W = 18;
const PLAYER_H = 26;
const RUN_SPEED = 160;         // px/s
const CLIMB_SPEED = 96;        // px/s
const JUMP_V = -380;           // px/s, upward
const GRAVITY = 1400;          // px/s²

// --- Barrels ---
const BARREL_R = 11;
const LADDER_DESCENT = 110;    // px/s
const LADDER_CHANCE = 0.4;     // odds that a barrel takes a ladder it rolls over

// --- Points ---
const JUMP_POINTS = 100;       // for each barrel hurdled
const BONUS_START = 5000;      // what is left of it is paid at the trumpet
const BONUS_RATE = 100;        // lost per second
const START_LIVES = 3;

const MAX_STEP = 1 / 60;

// --- The tower being climbed, filled in by loadTower() ---
const platforms = [];          // { x, w, y, spans: [{ from, to }] }, the ground first
const ladders = [];            // { x, floor }, from platforms[floor] to the next one up
const HATCH = { x: 0 };        // where barrels come out
const GOAL = { x: 0, w: 44, h: 34 };
const PLAYER_START = { x: 0, floor: 0 };

// --- State ---
// state: 'idle' | 'running' | 'paused' | 'cleared' | 'over' | 'won'
// `var`, so that the tests can also reach them as window.<name>.
var state = 'idle';
var score = 0, best = 0, level = 1, lives = START_LIVES, bonus = BONUS_START;
var spawnTimer = 0, seed = 1, hitFlash = 0;
let reached = 1;               // how many towers are open
let nextDir = 1;               // for a store in the middle, which sends barrels by turns

// `dir` and `climbDir` mirror the keys being held; only movePlayer() and climb() set them.
const player = {
    x: 0, y: 0, vy: 0, dir: 0, climbDir: 0, face: 1, walk: 0,
    onGround: true, climbing: false, ladder: null,
    hurdled: 0,                // barrels that have passed under him in this jump
};
const barrels = [];
const popups = [];             // the "+100"s that float up

// ---------------------------------------------------------------------------
// Chance, seeded so that the tests can repeat a climb
// ---------------------------------------------------------------------------

function setSeed(n) {
    seed = (n >>> 0) || 1; // xorshift never leaves zero
}

function rng() {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
}

// ---------------------------------------------------------------------------
// The tower
// ---------------------------------------------------------------------------

function barrelSpeed() { return 150 + (level - 1) * 9; }
function spawnInterval() { return 2.4 - (level - 1) * 0.09; }

function loadTower(n) {
    const tower = TOWERS[n - 1];
    platforms.length = 0;
    tower.floors.forEach((floor, i) => {
        const spans = floor.map(([from, to]) => ({ from, to }));
        const x = spans[0].from;
        platforms.push({ x, w: spans[spans.length - 1].to - x, y: FLOOR_Y[i], spans });
    });
    ladders.length = 0;
    for (const [x, floor] of tower.ladders) ladders.push({ x, floor });
    HATCH.x = tower.hatch;
    GOAL.x = tower.goal;
    PLAYER_START.x = tower.start;
    nextDir = 1;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function onPlatform(p, x) { return p.spans.some((s) => x >= s.from && x <= s.to); }

// ---------------------------------------------------------------------------
// The watchman
// ---------------------------------------------------------------------------

function setPlayerX(x) {
    player.x = clamp(x, PLAYER_W / 2, CANVAS_W - PLAYER_W / 2);
}

function standOn(floor) {
    player.y = platforms[floor].y;
    player.vy = 0;
    player.onGround = true;
    player.climbing = false;
    player.ladder = null;
}

function placePlayerOnFloor(floor, x) {
    setPlayerX(x);
    standOn(floor);
    player.hurdled = 0;
}

function movePlayer(dir) {
    player.dir = dir;
    if (dir !== 0) player.face = dir;
}

function climb(dir) {
    player.climbDir = dir;
}

function jump() {
    if (state !== 'running' || !player.onGround || player.climbing) return;
    player.vy = JUMP_V;
    player.onGround = false;
    player.hurdled = 0;
}

/** The ladder he could climb from where he stands: 1 for up, -1 for down. */
function ladderFor(dir) {
    if (!player.onGround || dir === 0) return null;
    const floor = FLOOR_Y.indexOf(player.y);
    const foot = dir > 0 ? floor : floor - 1;
    return ladders.find((l) => l.floor === foot && Math.abs(player.x - l.x) <= LADDER_GRAB) || null;
}

/** The ladder he is on, or stands at either end of, or null. */
function isOnLadder() {
    return player.climbing ? player.ladder : ladderFor(1) || ladderFor(-1);
}

function updatePlayer(dt) {
    if (!player.climbing) {
        const l = ladderFor(player.climbDir);
        if (l) {
            player.climbing = true;
            player.ladder = l;
            player.x = l.x;
            player.vy = 0;
            player.onGround = false;
        }
    }

    if (player.climbing) {
        const { floor } = player.ladder;
        player.y -= CLIMB_SPEED * player.climbDir * dt;
        if (player.climbDir !== 0) player.walk += dt * 6;
        if (player.climbDir > 0 && player.y <= platforms[floor + 1].y) standOn(floor + 1);
        else if (player.climbDir < 0 && player.y >= platforms[floor].y) standOn(floor);
        return;
    }

    if (player.dir !== 0) {
        setPlayerX(player.x + player.dir * RUN_SPEED * dt);
        player.walk += dt * 10;
    }

    // Floors are one-way: he rises through them and lands only when falling.
    const prevY = player.y;
    player.vy += GRAVITY * dt;
    player.y += player.vy * dt;
    player.onGround = false;
    if (player.vy < 0) return;
    const floor = platforms.findIndex((p) => prevY <= p.y && player.y >= p.y && onPlatform(p, player.x));
    if (floor >= 0) standOn(floor);
}

// ---------------------------------------------------------------------------
// Barrels
// ---------------------------------------------------------------------------

/** Which way a barrel leaves the store: away from the wall it stands by. */
function hatchDir() {
    if (HATCH.x !== CANVAS_W / 2) return HATCH.x < CANVAS_W / 2 ? 1 : -1;
    nextDir = -nextDir;
    return -nextDir;
}

function spawnBarrel({ x = HATCH.x, floor = TOP_FLOOR, dir = hatchDir(), wantsLadder = null } = {}) {
    const barrel = {
        x, y: platforms[floor].y - BARREL_R, vy: 0, dir, floor, spin: 0,
        falling: false, onLadder: false,
        jumped: false,         // hurdled already: each pays once
        wantsLadder,           // true or false settles it for the tests; null leaves it to chance
    };
    barrels.push(barrel);
    return barrel;
}

/** The ladder down that a barrel rolled over in this step, or undefined. */
function ladderCrossed(b, prevX) {
    return ladders.find((l) => l.floor === b.floor - 1
        && (b.dir > 0 ? prevX < l.x && b.x >= l.x : prevX > l.x && b.x <= l.x));
}

function landBarrel(b, floor) {
    b.y = platforms[floor].y - BARREL_R;
    b.vy = 0;
    b.floor = floor;
    b.falling = false;
    b.onLadder = false;
    b.dir = -b.dir;
}

function rollBarrel(b, dt) {
    const prevX = b.x;
    const by = b.dir * barrelSpeed() * dt;
    b.x += by;
    b.spin += by / BARREL_R;
    if (b.floor === 0) return; // out through the door

    if (b.x < BARREL_R || b.x > CANVAS_W - BARREL_R) {
        b.x = clamp(b.x, BARREL_R, CANVAS_W - BARREL_R);
        b.dir = -b.dir;
        return;
    }
    const l = ladderCrossed(b, prevX);
    if (l && (b.wantsLadder ?? rng() < LADDER_CHANCE)) {
        b.x = l.x;
        b.onLadder = true;
    } else if (!onPlatform(platforms[b.floor], b.x)) {
        b.falling = true;
    }
}

function updateBarrels(dt) {
    for (let i = barrels.length - 1; i >= 0; i--) {
        const b = barrels[i];
        if (b.onLadder) {
            b.y += LADDER_DESCENT * dt;
            b.spin += dt * 4;
            if (b.y >= platforms[b.floor - 1].y - BARREL_R) landBarrel(b, b.floor - 1);
        } else if (b.falling) {
            const prev = b.y + BARREL_R;
            b.vy += GRAVITY * dt;
            b.y += b.vy * dt;
            b.spin += dt * 3;
            const floor = platforms.findIndex((p) => prev <= p.y && b.y + BARREL_R >= p.y && onPlatform(p, b.x));
            if (floor >= 0) landBarrel(b, floor);
        } else {
            rollBarrel(b, dt);
            if (b.x < -2 * BARREL_R || b.x > CANVAS_W + 2 * BARREL_R) barrels.splice(i, 1);
        }
    }
}

// ---------------------------------------------------------------------------
// What happens when they meet
// ---------------------------------------------------------------------------

function hitsPlayer(b) {
    const dx = b.x - clamp(b.x, player.x - PLAYER_W / 2, player.x + PLAYER_W / 2);
    const dy = b.y - clamp(b.y, player.y - PLAYER_H, player.y);
    return dx * dx + dy * dy < BARREL_R * BARREL_R;
}

/** Counts barrels that pass under him in a jump, and pays for them when he lands. */
function scoreHurdles() {
    for (const b of barrels) {
        // Which side of him it is on; a hurdle is a change of side while he is over it.
        const side = Math.sign(b.x - player.x) || b.side;
        const under = !player.onGround && !player.climbing && !b.falling
            && b.y > player.y && b.y - player.y < 70;
        if (under && !b.jumped && b.side === -side) {
            b.jumped = true;
            player.hurdled++;
        }
        b.side = side;
    }
    if (!player.onGround || !player.hurdled) return;
    const points = bonus > 0 ? player.hurdled * JUMP_POINTS : 0;
    player.hurdled = 0;
    if (!points) return;
    score += points;
    popups.push({ x: player.x, y: player.y - PLAYER_H - 6, life: 0.9, text: `+${points}` });
}

function atGoal() {
    return player.onGround && player.y === platforms[TOP_FLOOR].y && Math.abs(player.x - GOAL.x) <= GOAL.w / 2;
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function resetStage() {
    barrels.length = 0;
    popups.length = 0;
    placePlayerOnFloor(PLAYER_START.floor, PLAYER_START.x);
    player.face = player.dir || (PLAYER_START.x < CANVAS_W / 2 ? 1 : -1);
    bonus = BONUS_START;
    spawnTimer = spawnInterval();
}

function enterTower(n) {
    level = n;
    loadTower(n);
    resetStage();
}

/** Starts a new game at a tower, counted from 0. */
function startGame(from = 0) {
    score = 0;
    lives = START_LIVES;
    hitFlash = 0;
    enterTower(from + 1);
    state = 'running';
    hideOverlay();
    updateHud();
}

function nextTower() {
    enterTower(level + 1);
    state = 'running';
    hideOverlay();
    updateHud();
}

function keepBest() {
    best = Math.max(best, loadBest()); // another tab may have beaten it
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, String(best));
}

function loseLife() {
    lives -= 1;
    hitFlash = 0.6;
    if (lives <= 0) {
        lives = 0;
        endGame();
        return;
    }
    resetStage();
    updateHud();
}

function finish(how) {
    state = how;
    hitFlash = 0; // nothing fades it once play stops
    keepBest();
    updateHud();
    showScreen(how);
}

function endGame() { finish('over'); }

function completeTower() {
    score += Math.round(bonus);
    if (level === TOWERS.length) {
        finish('won');
        return;
    }
    reached = Math.max(level + 1, loadReached()); // another tab may be further on
    store.set(REACHED_KEY, String(reached));
    finish('cleared');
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
// Time
// ---------------------------------------------------------------------------

function updateEffects(dt) {
    hitFlash = Math.max(0, hitFlash - dt);
    for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].life -= dt;
        popups[i].y -= 34 * dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
    }
}

function step(dt) {
    if (state !== 'running') return;
    updateEffects(dt);
    updatePlayer(dt);
    updateBarrels(dt);
    if (barrels.some(hitsPlayer)) { // before any points
        loseLife();
        return;
    }
    scoreHurdles();
    if (atGoal()) {
        completeTower();
        return;
    }
    bonus = Math.max(0, bonus - BONUS_RATE * dt);
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        spawnBarrel();
        spawnTimer += spawnInterval();
    }
    updateHud();
}

/** Plays `dt` seconds in steps short enough to be the same on any screen. */
function advance(dt) {
    const n = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-9));
    for (let i = 0; i < n; i++) step(dt / n);
}

keepHiddenGame();
reached = loadReached();
best = loadBest();
enterTower(1);
