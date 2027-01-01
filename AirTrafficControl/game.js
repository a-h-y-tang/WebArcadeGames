// Doves to Their Windows: the rules. Birds cross the field on their own; the
// player draws the way home. step(dt) moves everything, so the tests can play
// without waiting for the clock.

const EDGE = 8;           // birds turn back this far inside the field
const HOME_R = 18;        // this near its home, a bird is in
const SNAP = 24;          // a path drawn this near the right home ends there
const BUMP_R = 20;        // two birds this near take fright
const NEAR_R = 52;        // and this near are marked
const MIN_GRAB = 22;      // how near a bird a press must be, at least
const PATH_GAP = 6;       // the least distance between points of a path

const NOTICE = 1.5;       // seconds an arrival is shown at the edge before it comes
const ROOM_R = 60;        // it waits there while another bird is this near
const EMPTY_SKY_GAP = 0.6;

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;

const HOME_POINTS = 100;
const FLOCK_TIME = 4;     // seconds in which the next bird home counts as the same flock
const FLOCK_POINTS = 50;  // more for each bird before it
const FLOCK_MOST = 4;
const EVENING_POINTS = 500;
const PEACE_POINTS = 500; // for an evening on which no bird took fright

let state = 'idle';       // idle | playing | paused | cleared | over
let won = false;
let level = 1;
let score = 0;
let best = loadBest();
let reached = loadReached();
let lives = START_LIVES;

let birds = [];           // { id, kind, x, y, heading, speed, path, near, inRain }
let coming = [];          // { kind, x, y, heading, wait }
let effects = [];         // what draw.js shows for a moment: { type, x, y, t, life, ... }
let homed = 0;            // birds brought home this evening
let bumps = 0;            // and frights
let flock = 0;            // birds home so far in this flock
let flockTimer = 0;
let spawnTimer = 0;
let time = 0;             // seconds of play this evening; the rain drifts by it
let nextId = 1;
let drawing = null;       // { bird, press, begun } while a path is being drawn
let grabRadius = MIN_GRAB; // more on a small screen: see fitBoard() in ui.js

let arrivals = true;      // the tests turn these off, and make them certain
let random = Math.random;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const between = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const evening = () => EVENINGS[level - 1];

// ---------------------------------------------------------------------------
// Birds
// ---------------------------------------------------------------------------

function addBird({ kind, x, y, heading = 0 }) {
    const bird = { id: nextId++, kind, x, y, heading, speed: KINDS[kind].speed, path: [], near: false, inRain: false };
    birds.push(bird);
    return bird;
}

/** Moves a bird along its path, then straight on. */
function fly(bird, dt) {
    let left = bird.speed * dt;
    while (left > 0 && bird.path.length) {
        const [next] = bird.path;
        const d = between(bird, next);
        if (d > 0) bird.heading = Math.atan2(next.y - bird.y, next.x - bird.x);
        if (d > left) break;
        bird.x = next.x;
        bird.y = next.y;
        bird.path.shift();
        left -= d;
    }
    bird.x += Math.cos(bird.heading) * left;
    bird.y += Math.sin(bird.heading) * left;

    if (bird.x < EDGE || bird.x > W - EDGE) bird.heading = Math.PI - bird.heading;
    if (bird.y < EDGE || bird.y > H - EDGE) bird.heading = -bird.heading;
    bird.x = clamp(bird.x, EDGE, W - EDGE);
    bird.y = clamp(bird.y, EDGE, H - EDGE);
}

/** The home this bird is at, if any. */
const homeAt = (bird) => evening().homes.find((h) => h.kind === bird.kind && between(h, bird) <= HOME_R);

/** Whether its path ends at a home of its own. */
function goingHome(bird) {
    const end = bird.path[bird.path.length - 1];
    return Boolean(end && homeAt({ ...end, kind: bird.kind }));
}

/** Where the rain is after so many seconds. */
function cloudsAt(seconds) {
    return evening().clouds.map((c) => {
        const sway = Math.sin((seconds / c.period) * Math.PI * 2);
        return { x: c.x + c.dx * sway, y: c.y + c.dy * sway, r: c.r };
    });
}

// ---------------------------------------------------------------------------
// Drawing paths
// ---------------------------------------------------------------------------

/** How far a point is from the line between two others. */
function distanceToLine(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const along = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(a.x + dx * along - p.x, a.y + dy * along - p.y);
}

/**
 * Adds a point to a bird's path. The path ends as soon as it touches a home of
 * the bird's own, even between two points: then this says true.
 */
function lead(bird, x, y) {
    const point = { x: clamp(x, EDGE, W - EDGE), y: clamp(y, EDGE, H - EDGE) };
    const last = bird.path[bird.path.length - 1] || bird;
    if (between(last, point) < PATH_GAP) return false;
    const home = evening().homes.find((h) => h.kind === bird.kind && distanceToLine(h, last, point) <= SNAP);
    bird.path.push(home ? { x: home.x, y: home.y } : point);
    return Boolean(home);
}

/** A press: takes hold of the nearest bird within reach. */
function grab(x, y) {
    if (state !== 'playing') return null;
    const press = { x, y };
    const bird = birds.reduce((a, b) => (a && between(a, press) <= between(b, press) ? a : b), null);
    if (!bird || between(bird, press) > grabRadius) return null;
    drawing = { bird, press, begun: false };
    return bird;
}

/** The bird follows at once, so it never has to come back to where the press was. */
function drag(x, y) {
    if (!drawing) return;
    const { bird, press, begun } = drawing;
    if (!begun) {
        if (between(press, { x, y }) < PATH_GAP) return; // still a tap
        bird.path = [];
        drawing.begun = true;
    }
    if (lead(bird, x, y)) {
        drawing = null;
        effects.push({ type: 'ring', kind: bird.kind, ...bird.path[bird.path.length - 1], t: 0, life: 0.5 });
    }
}

/** Lets go. A press that never moved wipes the bird's path. */
function release() {
    if (drawing && !drawing.begun) drawing.bird.path = [];
    drawing = null;
}

// ---------------------------------------------------------------------------
// Arrivals
// ---------------------------------------------------------------------------

function arrivalGap() {
    const [first, last] = evening().gap;
    return first + (last - first) * (homed / evening().goal);
}

function pickKind() {
    const kinds = Object.entries(evening().birds);
    let roll = random() * kinds.reduce((sum, [, share]) => sum + share, 0);
    for (const [kind, share] of kinds) {
        roll -= share;
        if (roll < 0) return kind;
    }
    return kinds[0][0];
}

/** Shows a bird at the edge, about to fly in towards the middle. */
function announce() {
    let spot;
    for (let tries = 0; tries < 8; tries++) {
        const along = 0.12 + random() * 0.76;
        spot = [
            { x: EDGE + 1, y: along * H }, { x: W - EDGE - 1, y: along * H },
            { x: along * W, y: EDGE + 1 }, { x: along * W, y: H - EDGE - 1 },
        ][Math.floor(random() * 4)];
        if ([...birds, ...coming].every((b) => between(b, spot) > ROOM_R * 1.5)) break;
    }
    const heading = Math.atan2(H / 2 - spot.y, W / 2 - spot.x) + (random() - 0.5);
    coming.push({ kind: pickKind(), ...spot, heading, wait: NOTICE });
}

function updateArrivals(dt) {
    for (const c of coming) c.wait -= dt;
    coming = coming.filter((c) => {
        if (c.wait > 0 || birds.some((b) => between(b, c) < ROOM_R)) return true;
        addBird(c);
        return false;
    });

    if (!arrivals) return;
    spawnTimer -= dt;
    if (spawnTimer > 0) return;
    const about = birds.length + coming.length;
    if (about < evening().most && homed + about < evening().goal) {
        announce();
        spawnTimer = arrivalGap();
    }
}

/** Nobody likes to watch an empty sky. */
function hurryIfEmpty() {
    if (!birds.length && !coming.length) spawnTimer = Math.min(spawnTimer, EMPTY_SKY_GAP);
}

// ---------------------------------------------------------------------------
// A step
// ---------------------------------------------------------------------------

function step(dt) {
    if (state === 'paused') return;
    for (const e of effects) e.t += dt;
    effects = effects.filter((e) => e.t < e.life);
    if (state !== 'playing') return;

    time += dt;
    flockTimer -= dt;
    updateArrivals(dt);
    for (const bird of birds) fly(bird, dt);
    updateRain();
    // Homes before frights: a bird that reaches its window is safe there.
    welcomeHome();
    if (homed >= evening().goal) clearEvening();
    else checkFrights();
    if (state === 'playing') hurryIfEmpty();
    updateHud();
}

function updateRain() {
    const clouds = cloudsAt(time);
    for (const bird of birds) {
        const was = bird.inRain;
        bird.inRain = clouds.some((c) => between(c, bird) < c.r);
        if (!bird.inRain || was) continue;
        if (drawing && drawing.bird === bird) drawing = null;
        if (bird.path.length) effects.push({ type: 'text', text: 'lost its way', x: bird.x, y: bird.y, t: 0, life: 1.2 });
        bird.path = [];
    }
}

function removeBirds(gone) {
    birds = birds.filter((b) => !gone.includes(b));
    if (drawing && gone.includes(drawing.bird)) drawing = null;
}

function welcomeHome() {
    for (const bird of birds) {
        const home = homeAt(bird);
        if (!home) continue;
        flock = flockTimer > 0 ? Math.min(flock + 1, FLOCK_MOST) : 0;
        flockTimer = FLOCK_TIME;
        const points = HOME_POINTS + FLOCK_POINTS * flock;
        homed++;
        addPoints(points);
        effects.push({ type: 'ring', kind: bird.kind, x: home.x, y: home.y, t: 0, life: 0.7 });
        effects.push({ type: 'text', text: `+${points}`, x: home.x, y: home.y, t: 0, life: 1.2 });
        removeBirds([bird]);
    }
}

function checkFrights() {
    for (const bird of birds) bird.near = false;
    for (let i = 0; i < birds.length; i++) {
        for (let j = i + 1; j < birds.length; j++) {
            const [a, b] = [birds[i], birds[j]];
            const d = between(a, b);
            if (d <= BUMP_R) {
                fright(a, b);
                return;
            }
            if (d <= NEAR_R) a.near = b.near = true;
        }
    }
}

/** Two birds startle each other and are off. Nobody is hurt, but a life goes. */
function fright(a, b) {
    removeBirds([a, b]);
    const apart = Math.atan2(a.y - b.y, a.x - b.x);
    effects.push({ type: 'flee', kind: a.kind, x: a.x, y: a.y, heading: apart, t: 0, life: 1.4 });
    effects.push({ type: 'flee', kind: b.kind, x: b.x, y: b.y, heading: apart + Math.PI, t: 0, life: 1.4 });
    effects.push({ type: 'fright', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, t: 0, life: 0.9 });
    bumps++;
    lives--;
    if (lives <= 0) endGame();
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function addPoints(points) {
    score += points;
    best = Math.max(best, score);
}

/** Lays out an evening, with nothing in the sky. */
function loadEvening(n) {
    level = n;
    birds = [];
    coming = [];
    effects = [];
    drawing = null;
    homed = bumps = flock = 0;
    flockTimer = time = 0;
}

function openEvening(n) {
    loadEvening(n);
    state = 'playing';
    announce();
    spawnTimer = arrivalGap();
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    openEvening(n);
}

function nextEvening() {
    openEvening(level + 1);
}

function clearEvening() {
    drawing = null;
    addPoints(EVENING_POINTS + (bumps ? 0 : PEACE_POINTS));
    if (level === EVENINGS.length) {
        won = true;
        state = 'over';
    } else {
        state = 'cleared';
        if (level % EXTRA_LIFE_EVERY === 0) lives = Math.min(MAX_LIVES, lives + 1);
        reached = Math.max(reached, level + 1);
        store.set(REACHED_KEY, reached);
    }
    updateHud();
    showScreen(won ? 'won' : 'cleared');
}

function endGame() {
    drawing = null;
    state = 'over';
    best = Math.max(best, score);
    updateHud();
    showScreen('over');
}

function pauseGame() {
    if (state !== 'playing') return;
    drawing = null;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideOverlay();
}
