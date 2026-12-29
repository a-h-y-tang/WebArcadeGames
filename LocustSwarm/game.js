// Locust Swarm: the rules. Everything here is state and arithmetic, in field
// units and milliseconds; draw.js shows it and ui.js drives it.

const WIDTH = 500;
const HEIGHT = 500;

const COL_W = 34;
const ROW_H = 30;
const LOCUST_W = 26;
const LOCUST_H = 18;
const START_X = 67;
const START_Y = 56;
const MARCH_SPEED = 0.05;  // a full swarm in the first field
const DROP = 16;           // down at each edge

/** What each kind pays, and how many puffs it takes. */
const KINDS = {
    a: { points: 10, puffs: 1 },
    b: { points: 20, puffs: 1 },
    c: { points: 30, puffs: 1 },
    H: { points: 50, puffs: 2 },
    L: { points: 40, puffs: 1 }, // double in the middle of a leap
};

const POT_W = 40;
const POT_H = 16;
const POT_Y = 460;
const POT_SPEED = 0.35;

const PUFF_SPEED = 0.6;
const MAX_PUFFS = 3;
const PUFF_GAP = 340; // between puffs, however they are asked for

const LEAP_SPEED = 0.2;
const LEAP_STEER = 0.09;
const HOME_SPEED = 0.4;    // back into the ranks
const LEAP_COMMIT_Y = 340; // below this a leaper no longer turns

const CLOUD_EVERY = 18000;
const CLOUD_SPEED = 0.08;
const CLOUD_POINTS = 100;
const WIND_MS = 1200;
const WIND_LIFT = 0.045;

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;
const SAFE_MS = 1500;      // after losing a life
const FIELD_POINTS = 100;  // times the field's number
const CROP_POINTS = 5;     // a piece of crop still standing
const LIFE_POINTS = 500;   // a life left after the last field

const TICK = 10; // the longest single step: a puff moves 6, less than a locust is tall

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

let state = 'idle'; // idle, running, paused, cleared, over
let won = false;
let level = 1;
let score = 0;
let lives = START_LIVES;
let best = loadBest();
let reached = loadReached();

let locusts, crop, pot, puffs, husks, cloud, effects;
let marchDir, huskTimer, huskCount, huskTurn, leapCount, diveTimer, cloudTimer, wind, safe, fireTimer, asked, cloudPaid;

const keys = { left: false, right: false, fire: false };
let aimX = null; // where a finger or the mouse wants the pot, or null

const field = () => FIELDS[level - 1];
const swarm = () => locusts.filter((l) => l.alive);
const cropLeft = () => crop.filter((c) => c.alive).length;

// ---------------------------------------------------------------------------
// Setting up
// ---------------------------------------------------------------------------

// hx and hy are a locust's place in the ranks, x and y where it is: they differ
// only while it leaps.
function buildSwarm() {
    return field().swarm.flatMap((row, r) => [...row].flatMap((kind, col) => {
        if (kind === '.') return [];
        const x = START_X + col * COL_W;
        const y = START_Y + r * ROW_H;
        return [{ kind, col, puffs: KINDS[kind].puffs, x, y, hx: x, hy: y, w: LOCUST_W, h: LOCUST_H, alive: true, dive: null }];
    }));
}

/** Four clumps, each six pieces wide and three deep. */
function sowCrop() {
    const pieces = [];
    for (const left of [50, 163, 277, 390]) {
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 6; c++) pieces.push({ x: left + c * 10, y: 404 + r * 10, w: 10, h: 10, alive: true });
        }
    }
    return pieces;
}

function loadField(n) {
    level = n;
    locusts = buildSwarm();
    crop = sowCrop();
    pot = { x: (WIDTH - POT_W) / 2, y: POT_Y, w: POT_W, h: POT_H };
    puffs = [];
    husks = [];
    effects = [];
    cloud = null;
    marchDir = 1;
    huskTimer = field().huskEvery;
    diveTimer = field().leapEvery;
    cloudTimer = CLOUD_EVERY / 2;
    huskCount = huskTurn = leapCount = 0;
    wind = safe = fireTimer = 0;
    asked = cloudPaid = false;
}

function run() {
    state = 'running';
    updateHud();
    hideOverlay();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    loadField(n);
    run();
}

function nextField() {
    if (state !== 'cleared') return;
    loadField(level + 1);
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

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function clearField() {
    score += FIELD_POINTS * level + CROP_POINTS * cropLeft();
    if (level === FIELDS.length) {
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

function loseLife() {
    lives--;
    husks = [];
    safe = SAFE_MS;
    if (lives <= 0) endGame();
}

// ---------------------------------------------------------------------------
// The pot and its smoke
// ---------------------------------------------------------------------------

function movePot(x) {
    pot.x = clamp(x, 0, WIDTH - pot.w);
}

function puff() {
    if (state !== 'running' || puffs.length >= MAX_PUFFS) return false;
    puffs.push({ x: pot.x + pot.w / 2 - 1.5, y: pot.y - 12, w: 3, h: 12 });
    return true;
}

/**
 * Holds or lets go of the smoke. A tap that comes too soon is remembered until
 * the pot is ready, so tapping fast is no better than holding, and no worse.
 */
function holdFire(on) {
    if (on && !keys.fire) asked = true;
    keys.fire = on;
    puffIfReady();
}

function puffIfReady() {
    if (fireTimer > 0 || !(asked || keys.fire) || !puff()) return;
    fireTimer = PUFF_GAP;
    asked = false;
}

function tickPot(dt) {
    const way = Number(keys.right) - Number(keys.left);
    if (way) movePot(pot.x + way * POT_SPEED * dt);
    else if (aimX !== null) {
        const gap = aimX - pot.w / 2 - pot.x;
        movePot(pot.x + clamp(gap, -POT_SPEED * dt, POT_SPEED * dt));
    }
    fireTimer = Math.max(0, fireTimer - dt);
    puffIfReady();
}

function hitLocust(l) {
    l.puffs--;
    if (l.puffs > 0) return;
    l.alive = false;
    score += KINDS[l.kind].points * (l.dive ? 2 : 1);
    effects.push({ kind: l.kind, x: l.x, y: l.y, w: l.w, h: l.h, age: 0 });
}

function tickPuffs(dt) {
    puffs = puffs.filter((p) => {
        p.y -= PUFF_SPEED * dt;
        if (p.y + p.h <= 0) return false;
        const l = locusts.find((o) => o.alive && overlap(p, o));
        if (l) {
            hitLocust(l);
            return false;
        }
        if (cloud && overlap(p, cloud)) {
            blowWind();
            return false;
        }
        return true;
    });
}

// ---------------------------------------------------------------------------
// The swarm
// ---------------------------------------------------------------------------

function marchSpeed() {
    const gone = 1 - swarm().length / locusts.length;
    return MARCH_SPEED * field().speed * (1 + 1.5 * gone);
}

/** Moves everyone's place in the ranks, and everyone who is in their place. */
function march(dt) {
    const all = swarm();
    if (!all.length) return;
    let dx = marchDir * marchSpeed() * dt;
    let dy = 0;
    const xs = all.map((l) => l.hx);
    if (wind > 0) {
        dx = 0;
        dy = -Math.min(WIND_LIFT * dt, Math.max(0, Math.min(...all.map((l) => l.hy)) - START_Y));
    } else if (Math.min(...xs) + dx < 0 || Math.max(...xs) + LOCUST_W + dx > WIDTH) {
        marchDir = -marchDir;
        dx = 0;
        dy = DROP;
    }
    for (const l of all) {
        l.hx += dx;
        l.hy += dy;
        if (!l.dive) {
            l.x = l.hx;
            l.y = l.hy;
        }
    }
}

/** The next leaper in turn leaves the ranks. Turns, not chance, so play is fair and testable. */
function leap() {
    const ready = locusts.filter((l) => l.alive && l.kind === 'L' && !l.dive);
    if (ready.length) ready[leapCount++ % ready.length].dive = 'down';
}

function tickLeapers(dt) {
    for (const l of locusts) {
        if (!l.alive || !l.dive) continue;
        if (l.dive === 'down') {
            l.y += LEAP_SPEED * field().speed * dt;
            if (l.y < LEAP_COMMIT_Y) {
                const gap = pot.x + pot.w / 2 - l.x - l.w / 2;
                l.x += clamp(gap, -LEAP_STEER * dt, LEAP_STEER * dt);
            }
            if (l.y > HEIGHT) { // out below; home again from above
                l.dive = 'home';
                l.x = l.hx;
                l.y = -l.h;
            }
        } else {
            l.x += clamp(l.hx - l.x, -HOME_SPEED * dt, HOME_SPEED * dt);
            l.y += clamp(l.hy - l.y, -HOME_SPEED * dt, HOME_SPEED * dt);
            if (l.x === l.hx && l.y === l.hy) l.dive = null;
        }
    }
}

/**
 * Drops a husk from the lowest locust of a column. Columns take turns, except
 * that every third husk comes from the column nearest the pot, so there is no
 * safe place to stand.
 */
function dropHusk() {
    const ranks = locusts.filter((l) => l.alive && !l.dive);
    if (!ranks.length) return;
    huskCount++;
    const mid = pot.x + pot.w / 2;
    const near = (l) => Math.abs(l.x + l.w / 2 - mid);
    const cols = [...new Set(ranks.map((l) => l.col))].sort((a, b) => a - b);
    const col = huskCount % 3 === 0
        ? ranks.reduce((a, b) => (near(b) < near(a) ? b : a)).col
        : cols[huskTurn++ % cols.length];
    const from = ranks.filter((l) => l.col === col).reduce((a, b) => (b.y > a.y ? b : a));
    husks.push({ x: from.x + from.w / 2 - 2, y: from.y + from.h, w: 4, h: 10 });
}

function tickHusks(dt) {
    husks = husks.filter((h) => {
        h.y += field().huskSpeed * dt;
        if (h.y >= HEIGHT) return false;
        const piece = crop.find((c) => c.alive && overlap(h, c));
        if (piece) piece.alive = false;
        return !piece;
    });
}

// ---------------------------------------------------------------------------
// The west wind (Exodus 10:19)
// ---------------------------------------------------------------------------

function tickCloud(dt) {
    if (cloud) {
        cloud.x += CLOUD_SPEED * dt;
        if (cloud.x > WIDTH) cloud = null;
        return;
    }
    cloudTimer -= dt;
    if (cloudTimer > 0) return;
    cloud = { x: -50, y: 24, w: 50, h: 18 };
    cloudTimer = CLOUD_EVERY;
}

function blowWind() {
    cloud = null;
    husks = [];
    for (const l of locusts) if (l.dive) l.dive = 'home';
    wind = WIND_MS;
    if (!cloudPaid) score += CLOUD_POINTS; // once a field, or the best score would go to whoever waited
    cloudPaid = true;
}

// ---------------------------------------------------------------------------
// A step
// ---------------------------------------------------------------------------

function tickTimers(dt) {
    safe = Math.max(0, safe - dt);
    wind = Math.max(0, wind - dt);
    for (const e of effects) e.age += dt;
    effects = effects.filter((e) => e.age < 700);
    if (wind > 0) return; // nothing falls or leaps into the wind
    huskTimer -= dt;
    if (huskTimer <= 0) {
        huskTimer += field().huskEvery;
        dropHusk();
    }
    if (!field().leapEvery) return;
    diveTimer -= dt;
    if (diveTimer <= 0) {
        diveTimer += field().leapEvery;
        leap();
    }
}

function eatCrop() {
    for (const l of locusts) {
        if (!l.alive || l.y + l.h < crop[0].y) continue;
        for (const c of crop) if (c.alive && overlap(l, c)) c.alive = false;
    }
}

/** What reaches the pot: a leaper, a husk, or the whole swarm. */
function checkPot() {
    if (!safe) {
        const leaper = locusts.find((l) => l.alive && l.dive === 'down' && overlap(l, pot));
        if (leaper) leaper.alive = false;
        if (leaper || husks.some((h) => overlap(h, pot))) loseLife();
    }
    if (state !== 'running') return;
    const all = swarm();
    if (all.some((l) => l.hy + l.h >= pot.y)) {
        const up = Math.min(...all.map((l) => l.hy)) - START_Y;
        for (const l of all) {
            l.hy -= up;
            if (!l.dive) l.y = l.hy;
        }
        if (!safe) loseLife();
    }
}

function tick(dt) {
    tickTimers(dt);
    tickPot(dt);
    march(dt);
    tickLeapers(dt);
    tickCloud(dt);
    tickPuffs(dt);
    tickHusks(dt);
    eatCrop();
    checkPot();
    if (state === 'running' && !swarm().length) clearField();
}

/** Moves play on by so many ms, in ticks short enough that nothing passes through anything. */
function step(ms) {
    for (let left = ms; left > 0 && state === 'running'; left -= TICK) tick(Math.min(left, TICK));
    updateHud();
}

loadField(1);
