// On Eagles' Wings: the rules and all state. Nothing here draws or reads the
// keyboard. Motion is per second and applied by step(dt), so the tests can own
// the clock. Calls showScreen, hideOverlay and updateHud in ui.js.
//
// The land is a ring, WORLD_W round. An x is always in [0, WORLD_W), and every
// distance between two of them goes through wrapDX.

// --- World ---------------------------------------------------------------
const WORLD_W = 3200;
const VIEW_H = 480;              // the view is always this tall; see fitBoard() in ui.js
const MIN_VIEW_W = 480;
const MAX_VIEW_W = 800;
const VIEW_TOP = 76;             // the sky starts here, below the map
const GROUND_Y = 436;            // mean height of the land
const TERRAIN_STEP = 40;
const EAGLE_MIN_Y = 92;
const EAGLE_MAX_Y = 424;
const ESCAPE_Y = 84;             // a kite with a lamb gets away at this height
const CAM_LEAD = 3 / 16;         // of the view: how far it looks ahead of the eagle
const CAM_EASE = 4;

// --- Eagle ---------------------------------------------------------------
const THRUST = 700;
const MAX_VX = 400;
const DRAG_X = 0.25;             // what is left of the speed after a second of gliding
const VTHRUST = 900;
const MAX_VY = 280;
const DRAG_Y = 0.05;
const EAGLE_HW = 15;
const EAGLE_HH = 6;
const EAGLE_START_X = 400;
const REST_TIME = 2;             // seconds of safety after coming back
const DEATH_PAUSE = 1.6;

// --- Gusts from the eagle's wings ----------------------------------------
const GUST_SPEED = 940;
const GUST_LIFE = 0.6;
const GUST_COOLDOWN = 0.14;
const MAX_GUSTS = 8;

// --- Birds of prey -------------------------------------------------------
const BIRD_R = 13;
const KITE_SPEED = 70;
const KITE_DESCEND = 90;
const KITE_LIFT = 78;
const GRAB_DX = 6;
const GRAB_DY = 10;
const VULTURE_ACCEL = 320;
const VULTURE_MAX = 230;
const VULTURE_JITTER = 120;
const FALCON_SPEED = 330;
const FALCON_JITTER = 60;
const FALCON_INTERVAL = 12;
const MAX_FALCONS = 3;
const PAID_FALCONS = 3;          // falcons never stop coming, so only these pay
const THORN_SPEED = 300;
const THORN_LIFE = 2.6;
const THORN_RANGE = 560;
const THORN_RATE = { kite: 0.22, vulture: 0.12, falcon: 0.45 }; // a second
const SAFE_SPAWN_GAP = 420;      // no kite comes closer to the eagle than this
const FLOCK_AFTER = 20;          // seconds until the next flock, or sooner if the last is gone

// --- Lambs ---------------------------------------------------------------
const LAMB_COUNT = 10;
const STRAYS_BACK = 2;           // lost lambs that turn up at the next camp
const LAMB_WALK = 16;
const LAMB_GRAVITY = 260;
const LAMB_MAX_FALL = 320;
const FATAL_FALL = 130;          // a longer fall than this and the lamb is lost
const FALL_DRIFT = 0.5;          // how much of the wind a falling lamb takes
const CATCH_R = 22;
const CARRY_OFFSET = 20;
const SET_DOWN_Y = GROUND_Y - 40;

// --- Points --------------------------------------------------------------
const POINTS = { kite: 150, vulture: 150, falcon: 200 };
const STRONG_POINTS = 250;
const CATCH_POINTS = 500;
const RETURN_POINTS = 500;
const CAMP_BONUS = 100;          // × camp × lambs still safe
const EXTRA_LIFE_EVERY = 10000;
const START_LIVES = 3;
const START_WINDS = 3;
const MAX_WINDS = 6;
const WIND_SHOWN = 0.6;          // seconds the great wind can be seen
const MAX_STEP = 1 / 60;

// --- State ---------------------------------------------------------------
// state: 'idle' | 'playing' | 'dying' | 'paused' | 'cleared' | 'over'
let state = 'idle';
let resumeTo = 'playing';        // what a pause goes back to
let won = false;
let score = 0;
let lives = START_LIVES;
let camp = 1;
let winds = START_WINDS;
let nextExtraLife = EXTRA_LIFE_EVERY;
let best = loadBest();
let reached = loadReached();
let campBonus = 0;

let eagle = { x: EAGLE_START_X, y: 0, vx: 0, vy: 0, facing: 1, held: null };
let gusts = [];
let birds = [];
let thorns = [];
let lambs = [];
let feathers = [];               // little puffs where something happened
let floats = [];                 // points, floating up

let viewW = MAX_VIEW_W;
let camX = 0;                    // world x of the view's left edge
let camTravel = 0;               // the same without wrapping, for distant scenery
let clock = 0;                   // seconds played, for flapping wings

let fireCooldown = 0;
let resting = 0;
let deathTimer = 0;
let windTimer = 0;
let campActive = false;          // false: this camp cannot be cleared (tests)
let campTimer = 0;
let flocksLeft = 0;              // still to come at this camp
let flockTimer = 0;
let falconTimer = 0;
let falconsPaid = 0;
let scattered = false;           // the whole flock is lost
let terrain = [];
let ridge = [];
let stars = [];

const keys = { left: false, right: false, up: false, down: false, gust: false };

// For the tests: no falcons, no thorns.
let spawnEnabled = true;
let thornsEnabled = true;

// ---------------------------------------------------------------------------
// Chance, from a seed, so that a test can fix it
// ---------------------------------------------------------------------------

let seed = Date.now() >>> 0;

function setSeed(n) {
    seed = (n >>> 0) || 1;
}

function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
}

const randRange = (lo, hi) => lo + rand() * (hi - lo);

// ---------------------------------------------------------------------------
// Going round the ring
// ---------------------------------------------------------------------------

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapX = (x) => ((x % WORLD_W) + WORLD_W) % WORLD_W;

/** The short way from one x to another, in [-WORLD_W/2, WORLD_W/2). Right is positive. */
const wrapDX = (from, to) => wrapX(to - from + WORLD_W / 2) - WORLD_W / 2;

const worldToScreen = (x) => viewW / 2 + wrapDX(camX + viewW / 2, x);

function onScreen(x, margin = 0) {
    const sx = worldToScreen(x);
    return sx > -margin && sx < viewW + margin;
}

/** Height of the land at a world x. */
function groundYAt(x) {
    const at = wrapX(x) / TERRAIN_STEP;
    const i = Math.floor(at);
    return terrain[i].y + (terrain[i + 1].y - terrain[i].y) * (at - i);
}

// ---------------------------------------------------------------------------
// Making things
// ---------------------------------------------------------------------------

const here = () => CAMPS[camp - 1];

function makeLamb(x) {
    return {
        x: wrapX(x),
        y: groundYAt(x),
        vy: 0,
        dir: rand() < 0.5 ? -1 : 1,
        turnTimer: randRange(1, 3),
        state: 'ground', // 'ground' | 'carried' | 'falling' | 'held'
        carrier: null,
        releaseY: 0,
    };
}

function spawnBird(type, x, y) {
    const bird = {
        type, x: wrapX(x), y, vx: 0, vy: 0, facing: -1,
        state: type === 'kite' ? 'hunt' : 'chase', // a kite goes on to 'lift'
        carrying: null, strong: false, hits: 1, phase: rand() * Math.PI * 2,
    };
    birds.push(bird);
    return bird;
}

const spawnVulture = (x, y) => spawnBird('vulture', x, y);
const spawnFalcon = (x, y) => spawnBird('falcon', x, y);
function spawnKite(x, y, strong = false) {
    return Object.assign(spawnBird('kite', x, y), { strong, hits: strong ? 2 : 1 });
}

function puff(x, y, color, count = 12, speed = 150) {
    for (let i = 0; i < count; i++) {
        const a = rand() * Math.PI * 2;
        const s = randRange(speed * 0.3, speed);
        feathers.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: randRange(0.25, 0.7), color });
    }
}

/** The land of a camp looks the same every time, whatever else chance is doing. */
function buildLand() {
    const kept = seed;
    setSeed(camp * 7919);
    const heights = (step, lo, hi) => {
        const points = [];
        for (let x = 0; x < WORLD_W; x += step) points.push({ x, y: GROUND_Y + randRange(lo, hi) });
        points.push({ x: WORLD_W, y: points[0].y }); // the ends meet
        return points;
    };
    terrain = heights(TERRAIN_STEP, -8, 12);
    ridge = here().scene.includes('mountains') ? heights(80, -170, -50) : heights(80, -96, -30);
    stars = Array.from({ length: 160 }, () => ({
        x: rand() * WORLD_W, y: randRange(VIEW_TOP + 4, GROUND_Y - 100), r: randRange(0.8, 2),
    }));
    setSeed(kept);
}

/** Stands this many lambs about the land, evenly but not in line. */
function placeLambs(count) {
    const slot = WORLD_W / count;
    lambs = Array.from({ length: count }, (_, i) => makeLamb((i + 0.5 + randRange(-0.25, 0.25)) * slot));
}

/** Sets out a camp: the land, the lambs and the eagle, but no birds yet. */
function loadCamp(n, lambCount = LAMB_COUNT) {
    camp = n;
    scattered = false;
    gusts = [];
    birds = [];
    thorns = [];
    feathers = [];
    floats = [];
    fireCooldown = windTimer = deathTimer = resting = 0;
    campActive = false;
    buildLand();
    placeLambs(lambCount);
    Object.assign(eagle, { x: EAGLE_START_X, y: (VIEW_TOP + GROUND_Y) / 2, vx: 0, vy: 0, facing: 1, held: null });
    camX = camTravel = cameraTarget();
}

function startCamp(n, lambCount) {
    loadCamp(n, lambCount);
    campActive = true;
    campTimer = 0;
    falconTimer = 0; // the first comes as soon as it is time
    falconsPaid = 0;
    flocksLeft = here().flocks;
    sendFlock();
    state = 'playing';
    hideOverlay();
    updateHud();
}

function sendFlock() {
    flocksLeft--;
    flockTimer = FLOCK_AFTER;
    const { kites, strong } = here();
    for (let i = 0; i < kites; i++) {
        const x = eagle.x + randRange(SAFE_SPAWN_GAP, WORLD_W - SAFE_SPAWN_GAP);
        spawnKite(x, randRange(VIEW_TOP + 20, VIEW_TOP + 180), i < strong);
    }
}

function maybeSendFlock(dt) {
    if (!campActive || flocksLeft <= 0 || scattered) return; // nothing left to come for
    flockTimer -= dt;
    if (flockTimer > 0 && birds.some((b) => b.type === 'kite')) return;
    sendFlock();
    floats.push({ x: eagle.x, y: eagle.y - 24, text: 'More birds!', life: 1.8 });
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    winds = START_WINDS;
    nextExtraLife = EXTRA_LIFE_EVERY;
    won = false;
    startCamp(n);
}

function nextCamp() {
    const flock = scattered ? LAMB_COUNT : Math.min(LAMB_COUNT, lambs.length + STRAYS_BACK);
    winds = Math.min(MAX_WINDS, winds + 1);
    startCamp(camp + 1, flock);
    resting = REST_TIME;
}

// ---------------------------------------------------------------------------
// Points, and how a camp or a game ends
// ---------------------------------------------------------------------------

/** Adds points, and shows them at a place if one is given. */
function award(points, x, y) {
    score += points;
    if (x !== undefined) floats.push({ x, y, text: `+${points}`, life: 1.2 });
    while (score >= nextExtraLife) {
        lives++;
        nextExtraLife += EXTRA_LIFE_EVERY;
        floats.push({ x: eagle.x, y: eagle.y - 24, text: 'A life more', life: 1.8 });
    }
    updateHud();
}

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function finishGame(victory) {
    won = victory;
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

const endGame = () => finishGame(false);

function clearCamp() {
    campActive = false;
    if (eagle.held) setDown(eagle.held); // nothing is left to fear
    birds.length = 0; // falcons leave with the rest
    thorns.length = 0;
    campBonus = CAMP_BONUS * camp * lambs.length;
    award(campBonus);
    if (camp === CAMPS.length) {
        finishGame(true);
        return;
    }
    keepBest();
    reached = Math.max(reached, camp + 1);
    store.set(REACHED_KEY, reached);
    state = 'cleared';
    showScreen('cleared');
}

function checkCampClear() {
    if (!campActive || state !== 'playing') return;
    if (birds.some((b) => b.type !== 'falcon') || (flocksLeft > 0 && !scattered)) return;
    if (lambs.some((l) => l.state === 'falling')) return; // it can still be caught
    clearCamp();
}

function pauseGame() {
    if (state !== 'playing' && state !== 'dying') return;
    resumeTo = state;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = resumeTo;
    hideOverlay();
}

// ---------------------------------------------------------------------------
// What the eagle can do
// ---------------------------------------------------------------------------

function gust() {
    if (state !== 'playing' || fireCooldown > 0 || gusts.length >= MAX_GUSTS) return;
    fireCooldown = GUST_COOLDOWN;
    gusts.push({
        x: wrapX(eagle.x + eagle.facing * (EAGLE_HW + 4)), y: eagle.y, vx: eagle.facing * GUST_SPEED, life: GUST_LIFE,
    });
}

/** Drives off every bird in sight, great kites too. */
function greatWind() {
    if (state !== 'playing' || winds <= 0) return;
    winds--;
    windTimer = WIND_SHOWN;
    for (const b of birds.slice()) if (onScreen(b.x)) driveOff(b);
    thorns.length = 0;
    updateHud();
}

function hitBird(bird) {
    bird.hits--;
    if (bird.hits > 0) puff(bird.x, bird.y, BIRD_COLORS.strong, 5, 90);
    else driveOff(bird);
}

/** A bird gives up and drops what it has. One that flew into the eagle pays nothing. */
function driveOff(bird, pays = true) {
    const i = birds.indexOf(bird);
    if (i < 0) return;
    birds.splice(i, 1);
    if (bird.carrying) dropLamb(bird.carrying);
    puff(bird.x, bird.y, BIRD_COLORS[bird.strong ? 'strong' : bird.type]);
    if (!pays) return;
    if (bird.type === 'falcon' && ++falconsPaid > PAID_FALCONS) return;
    award(bird.strong ? STRONG_POINTS : POINTS[bird.type], bird.x, bird.y);
}

function loseEagle() {
    if (state !== 'playing' || resting > 0) return;
    lives--;
    if (eagle.held) {
        dropLamb(eagle.held);
        eagle.held = null;
    }
    puff(eagle.x, eagle.y, BIRD_COLORS.eagle, 24, 220);
    thorns.length = 0;
    updateHud();
    if (lives <= 0) {
        endGame();
    } else {
        state = 'dying';
        deathTimer = DEATH_PAUSE;
    }
}

function returnEagle() {
    Object.assign(eagle, { x: wrapX(camX + viewW / 2), y: (VIEW_TOP + GROUND_Y) / 2, vx: 0, vy: 0, held: null });
    resting = REST_TIME;
    state = 'playing';
}

// ---------------------------------------------------------------------------
// Lambs
// ---------------------------------------------------------------------------

function dropLamb(lamb) {
    Object.assign(lamb, { state: 'falling', carrier: null, vy: 0, releaseY: lamb.y });
}

function setDown(lamb) {
    Object.assign(lamb, { state: 'ground', carrier: null, vy: 0, y: groundYAt(lamb.x) });
    if (eagle.held !== lamb) return;
    eagle.held = null;
    award(RETURN_POINTS, lamb.x, lamb.y - 20);
}

function loseLamb(lamb) {
    const i = lambs.indexOf(lamb);
    if (i < 0) return;
    lambs.splice(i, 1);
    puff(lamb.x, lamb.y, '#fffdf4', 8, 90);
    floats.push({ x: lamb.x, y: lamb.y, text: 'Lost', life: 1.2 });
    updateHud();
    if (!lambs.length) scatterFlock();
}

/** The last lamb is gone. Every kite turns on the eagle. */
function scatterFlock() {
    if (scattered) return;
    scattered = true;
    for (const b of birds) {
        if (b.type === 'kite') Object.assign(b, { type: 'vulture', state: 'chase', carrying: null, strong: false, hits: 1 });
    }
}

function moveLambs(dt, eagleHere) {
    for (const lamb of lambs.slice()) {
        if (lamb.state === 'ground') {
            lamb.turnTimer -= dt;
            if (lamb.turnTimer <= 0) {
                lamb.turnTimer = randRange(1, 3);
                lamb.dir = -lamb.dir;
            }
            lamb.x = wrapX(lamb.x + lamb.dir * LAMB_WALK * dt);
            lamb.y = groundYAt(lamb.x);
        } else if (lamb.state === 'held' && eagleHere) {
            lamb.x = eagle.x;
            lamb.y = eagle.y + CARRY_OFFSET;
            if (eagle.y >= SET_DOWN_Y) setDown(lamb);
        } else if (lamb.state === 'falling') {
            moveFallingLamb(lamb, dt, eagleHere);
        }
    }
}

function moveFallingLamb(lamb, dt, eagleHere) {
    lamb.vy = Math.min(LAMB_MAX_FALL, lamb.vy + LAMB_GRAVITY * dt);
    lamb.y += lamb.vy * dt;
    lamb.x = wrapX(lamb.x + here().wind * FALL_DRIFT * dt);
    const inReach = Math.abs(wrapDX(lamb.x, eagle.x)) < CATCH_R && Math.abs(lamb.y - eagle.y) < CATCH_R;
    if (eagleHere && !eagle.held && inReach) {
        lamb.state = 'held';
        lamb.vy = 0;
        eagle.held = lamb;
        award(CATCH_POINTS, lamb.x, lamb.y - 20);
        return;
    }
    const floor = groundYAt(lamb.x);
    if (lamb.y < floor) return;
    if (floor - lamb.releaseY > FATAL_FALL) loseLamb(lamb);
    else setDown(lamb);
}

// ---------------------------------------------------------------------------
// Birds
// ---------------------------------------------------------------------------

function nearestLamb(x) {
    let found = null;
    let least = Infinity;
    for (const lamb of lambs) {
        const d = Math.abs(wrapDX(x, lamb.x));
        if (lamb.state === 'ground' && d < least) [found, least] = [lamb, d];
    }
    return found;
}

function moveBirds(dt, eagleHere) {
    const { pace } = here();
    for (const bird of birds.slice()) {
        bird.phase += dt * 4;
        const x = bird.x;
        if (bird.type === 'kite') moveKite(bird, dt * pace);
        else if (bird.type === 'vulture') chase(bird, dt, VULTURE_ACCEL, VULTURE_MAX * pace, VULTURE_JITTER, eagleHere);
        else chase(bird, dt, FALCON_SPEED * 2, FALCON_SPEED * pace, FALCON_JITTER, eagleHere);
        const moved = wrapDX(x, bird.x);
        if (moved) bird.facing = Math.sign(moved);
        if (eagleHere) maybeThrowThorn(bird, dt * pace);
    }
}

function moveKite(bird, dt) {
    if (bird.state === 'lift') {
        bird.y -= KITE_LIFT * dt;
        if (bird.carrying) Object.assign(bird.carrying, { x: bird.x, y: bird.y + CARRY_OFFSET });
        if (bird.y <= ESCAPE_Y) getAway(bird);
        return;
    }
    const lamb = nearestLamb(bird.x);
    if (!lamb) { // nothing to take: circle and wait
        bird.x = wrapX(bird.x + (Math.cos(bird.phase * 0.2) < 0 ? -1 : 1) * KITE_SPEED * dt);
        return;
    }
    const dx = wrapDX(bird.x, lamb.x);
    const dy = lamb.y - GRAB_DY - bird.y;
    bird.x = wrapX(bird.x + clamp(dx, -KITE_SPEED * dt, KITE_SPEED * dt));
    bird.y += clamp(dy, -KITE_DESCEND * dt, KITE_DESCEND * dt);
    if (Math.abs(wrapDX(bird.x, lamb.x)) < GRAB_DX && Math.abs(lamb.y - bird.y) < GRAB_DY + 4) {
        Object.assign(bird, { state: 'lift', carrying: lamb });
        Object.assign(lamb, { state: 'carried', carrier: bird });
    }
}

/** A kite escapes with its lamb, and comes back as a vulture. */
function getAway(bird) {
    const lamb = bird.carrying;
    birds.splice(birds.indexOf(bird), 1);
    spawnVulture(bird.x, ESCAPE_Y + 16);
    if (lamb) loseLamb(lamb);
}

function chase(bird, dt, accel, maxSpeed, jitter, eagleHere) {
    if (eagleHere) {
        const dx = wrapDX(bird.x, eagle.x);
        const dy = eagle.y - bird.y;
        const d = Math.hypot(dx, dy) || 1;
        bird.vx += ((dx / d) * accel + (rand() - 0.5) * jitter) * dt;
        bird.vy += ((dy / d) * accel + (rand() - 0.5) * jitter) * dt;
        const over = Math.hypot(bird.vx, bird.vy) / maxSpeed;
        if (over > 1) {
            bird.vx /= over;
            bird.vy /= over;
        }
    }
    bird.x = wrapX(bird.x + bird.vx * dt);
    bird.y = clamp(bird.y + bird.vy * dt, VIEW_TOP + 8, GROUND_Y - 6);
}

function maybeThrowThorn(bird, dt) {
    if (!thornsEnabled || bird.state === 'lift' || !onScreen(bird.x)) return;
    const dx = wrapDX(bird.x, eagle.x);
    if (Math.abs(dx) > THORN_RANGE || rand() >= THORN_RATE[bird.type] * dt) return;
    const dy = eagle.y - bird.y;
    const d = Math.hypot(dx, dy) || 1;
    thorns.push({
        x: bird.x, y: bird.y, vx: (dx / d) * THORN_SPEED, vy: (dy / d) * THORN_SPEED, life: THORN_LIFE,
    });
}

function maybeSendFalcon(dt) {
    if (!spawnEnabled || !campActive || campTimer < here().falconAfter) return;
    falconTimer -= dt;
    if (falconTimer > 0) return;
    falconTimer = FALCON_INTERVAL;
    if (birds.filter((b) => b.type === 'falcon').length >= MAX_FALCONS) return;
    const side = rand() < 0.5 ? -1 : 1;
    spawnFalcon(eagle.x + side * (MAX_VIEW_W / 2 + 60), randRange(VIEW_TOP + 30, GROUND_Y - 60));
}

// ---------------------------------------------------------------------------
// The step
// ---------------------------------------------------------------------------

/** Any stretch of time, in steps short enough that nothing passes through anything. */
function advanceBy(seconds) {
    const n = Math.ceil(seconds / MAX_STEP - 1e-9);
    for (let i = 0; i < n; i++) step(seconds / n);
}

function step(dt) {
    if (state === 'dying') {
        moveBirds(dt, false);
        moveGusts(dt);
        moveLambs(dt, false);
        moveEffects(dt);
        deathTimer -= dt;
        if (deathTimer <= 0) returnEagle();
        return;
    }
    if (state !== 'playing') return;

    resting = Math.max(0, resting - dt);
    fireCooldown = Math.max(0, fireCooldown - dt);
    windTimer = Math.max(0, windTimer - dt);
    campTimer += dt;
    if (keys.gust) gust();

    moveEagle(dt);
    moveCamera(dt);
    moveGusts(dt);
    moveBirds(dt, true);
    moveThorns(dt);
    moveLambs(dt, true);
    moveEffects(dt);
    maybeSendFlock(dt);
    maybeSendFalcon(dt);
    checkHits();
    checkCampClear();
}

function moveEagle(dt) {
    const ax = keys.right - keys.left;
    const ay = keys.down - keys.up;
    if (ax) eagle.facing = ax;
    eagle.vx = clamp(ax ? eagle.vx + ax * THRUST * dt : eagle.vx * DRAG_X ** dt, -MAX_VX, MAX_VX);
    eagle.vy = clamp(ay ? eagle.vy + ay * VTHRUST * dt : eagle.vy * DRAG_Y ** dt, -MAX_VY, MAX_VY);
    eagle.x = wrapX(eagle.x + (eagle.vx + here().wind) * dt);
    const y = eagle.y + eagle.vy * dt;
    eagle.y = clamp(y, EAGLE_MIN_Y, EAGLE_MAX_Y);
    if (eagle.y !== y) eagle.vy = 0;
}

const cameraTarget = () => wrapX(eagle.x - viewW / 2 + eagle.facing * viewW * CAM_LEAD);

function moveCamera(dt) {
    const by = wrapDX(camX, cameraTarget()) * Math.min(1, CAM_EASE * dt);
    camX = wrapX(camX + by);
    camTravel += by;
}

function moveGusts(dt) {
    for (const g of gusts) {
        g.x = wrapX(g.x + g.vx * dt);
        g.life -= dt;
    }
    gusts = gusts.filter((g) => g.life > 0);
}

function moveThorns(dt) {
    for (const t of thorns) {
        t.x = wrapX(t.x + t.vx * dt);
        t.y += t.vy * dt;
        t.life -= dt;
    }
    thorns = thorns.filter((t) => t.life > 0 && t.y > VIEW_TOP && t.y < VIEW_H);
}

function moveEffects(dt) {
    clock += dt;
    for (const f of feathers) {
        f.x = wrapX(f.x + f.vx * dt);
        f.y += f.vy * dt;
        f.life -= dt;
    }
    feathers = feathers.filter((f) => f.life > 0);
    for (const f of floats) {
        f.y -= 30 * dt;
        f.life -= dt;
    }
    floats = floats.filter((f) => f.life > 0);
}

function checkHits() {
    gusts = gusts.filter((g) => {
        const bird = birds.find((b) => Math.abs(wrapDX(g.x, b.x)) < BIRD_R + 8 && Math.abs(g.y - b.y) < BIRD_R);
        if (bird) hitBird(bird);
        return !bird;
    });
    if (resting > 0) return;

    const touching = (o, w, h) => Math.abs(wrapDX(o.x, eagle.x)) < w && Math.abs(o.y - eagle.y) < h;
    const bird = birds.find((b) => touching(b, BIRD_R + EAGLE_HW * 0.6, BIRD_R + EAGLE_HH));
    if (bird) {
        driveOff(bird, false);
        loseEagle();
    } else if (thorns.some((t) => touching(t, EAGLE_HW * 0.7, EAGLE_HH + 4))) {
        loseEagle();
    }
}
