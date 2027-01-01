// Abram's Watch: the state of a watch, and step(), which moves it on. Nothing
// here draws or reads the page, so the tests can drive it directly.

const LIVES = 3;
const LIFE_POINTS = 500;    // for each strength left at sundown
const PIECE_POINTS = 50;    // for each piece of the offering kept in an hour
const PIECES = 5;

const WALK = 0.4;           // px per ms, as are all speeds here
const PEBBLE_SPEED = 0.62;
const TWIG_SPEED = 0.28;
const MAX_PEBBLES = 2;
const THROW_WAIT = 280;     // ms between throws while the key is held
const GRACE_MS = 1600;      // after being struck
const FLY_IN_MS = 1500;
const RETURN_MS = 1100;
const FALCON_HANG = 420;    // ms a falcon hangs before it drops
const PITCH_X = 44;
const PITCH_Y = 36;
const FLOCK_TOP = 54;
const MAX_STEP = 16;        // a slow frame is cut up, so nothing skips past anything

let state = 'idle';         // idle, running, paused, cleared, over, won
let hour = 0;               // from 0
let score = 0;
let lives = LIVES;
let best = loadBest();
let reached = loadReached(); // hours open, from 1

let abram, birds, shots, twigs, pieces;
let fleeing;                // birds driven off, on their way out; for show only
let notes;                  // points rising from where they were won; for show only
let flight;                 // 1 or 2: which flock of the hour is here
let clock;                  // ms into this hour
let nextSwoop, nextTwig;    // ms to the next of each, counted once the flock has gathered
let throwWait, grace;
let rested;                 // the hour just done gave a strength back

// Random numbers that can be repeated, for the tests (mulberry32).
let rngState = 1;
function seedRng(n) { rngState = n >>> 0; }
function random() {
    rngState = (rngState + 0x6D2B79F5) >>> 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const oneOf = (list) => list[Math.floor(random() * list.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------------------
// Input, as the engine sees it. ui.js fills these in.
// ---------------------------------------------------------------------------

const keys = {};
const holds = new Map();    // fingers and mouse on the field: pointer id -> x in the field

/** How far he wants to go, in px: endless with a key, up to the finger with a finger. */
function wanted() {
    let dir = 0;
    if (keys.ArrowLeft || keys.a) dir--;
    if (keys.ArrowRight || keys.d) dir++;
    if (dir) return dir * Infinity;
    if (!holds.size) return 0;
    return [...holds.values()].pop() - (abram.x + abram.w / 2);
}

/** -1, 0 or 1. */
const steering = () => Math.sign(wanted());

function letGo() {
    for (const k of Object.keys(keys)) keys[k] = false;
    holds.clear();
}

// ---------------------------------------------------------------------------
// Setting out an hour
// ---------------------------------------------------------------------------

function loadHour(index) {
    hour = index;
    const spec = HOURS[hour];
    abram = { x: WIDTH / 2 - 14, y: 500, w: 28, h: 42, facing: 1 };
    shots = [];
    twigs = [];
    fleeing = [];
    notes = [];
    pieces = Array(PIECES).fill(true);
    clock = 0;
    throwWait = 0;
    grace = 0;
    flight = 1;
    loadFlock(spec.flock);
}

/** A flock sets out from both sides. It does nothing else until all are in place. */
function loadFlock(lines) {
    nextSwoop = HOURS[hour].swoopGap;
    nextTwig = HOURS[hour].twigGap;
    birds = [];
    lines.forEach((line, row) => {
        const side = row % 2 ? 1 : -1; // rows fly in from either side in turn
        [...line].forEach((letter, col) => {
            const kind = Object.keys(KINDS).find((k) => KINDS[k].letter === letter);
            if (!kind) return;
            const { w, h, hits } = KINDS[kind];
            birds.push({
                kind, w, h, hits,
                homeX: WIDTH / 2 + (col - (line.length - 1) / 2) * PITCH_X,
                homeY: FLOCK_TOP + row * PITCH_Y,
                x: side < 0 ? -60 : WIDTH + 20,
                y: 300,
                side,
                mode: 'coming',
                wait: row * 450 + (side < 0 ? 7 - col : col) * 90,
                t: 0,
                gone: false,
            });
        });
    });
}

/** Where a bird belongs in the flock at this moment. */
function placeOf(b) {
    const { sway, wheel } = HOURS[hour];
    let dx = b.homeX - WIDTH / 2;
    let y = b.homeY;
    if (wheel) {
        dx *= 1 + 0.08 * Math.sin(clock / 900);
        y += 9 * Math.cos(clock / 900 + dx / 90);
    }
    return { x: WIDTH / 2 + dx + sway * Math.sin(clock / 1100) - b.w / 2, y };
}

function settle(b) {
    b.mode = 'resting';
    b.swoop = null;
    Object.assign(b, placeOf(b));
}

/** Puts every bird in its place at once: behind the menu, and in tests. */
function settleFlock() { birds.forEach(settle); }

// ---------------------------------------------------------------------------
// The course of a watch
// ---------------------------------------------------------------------------

function startGame(index) {
    score = 0;
    lives = LIVES;
    enterHour(index);
}

function nextHour() {
    if (state === 'cleared') enterHour(hour + 1);
}

function enterHour(index) {
    loadHour(index);
    state = 'running';
    hideOverlay();
    updateHud();
    announce(`Hour ${hour + 1}. ${HOURS[hour].name}. ${HOURS[hour].tip}.`);
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    letGo();
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}

function keepBest() {
    if (score > best) best = score;
}

function hourDone() {
    const kept = pieces.filter(Boolean).length;
    score += kept * PIECE_POINTS;
    rested = kept === PIECES && lives < LIVES;
    if (rested) lives++;
    const last = hour === HOURS.length - 1;
    if (last) score += lives * LIFE_POINTS;
    if (!last && reached < hour + 2) {
        reached = hour + 2;
        saveReached(reached);
    }
    finish(last ? 'won' : 'cleared');
}

const endGame = () => finish('over');

function finish(how) {
    state = how;
    letGo();
    keepBest();
    updateHud();
    showScreen(how);
}

// ---------------------------------------------------------------------------
// What happens in it
// ---------------------------------------------------------------------------

function throwPebble() {
    if (state !== 'running' || shots.length >= MAX_PEBBLES) return;
    shots.push({ x: abram.x + abram.w / 2 - 3, y: abram.y - 6, w: 6, h: 6 });
    throwWait = THROW_WAIT;
}

function swoop(b) {
    if (!b || b.gone || b.mode !== 'resting') return;
    b.mode = 'swooping';
    b.swoop = { t: 0, x0: b.x, y0: b.y, dir: abram.x + abram.w / 2 < b.x + b.w / 2 ? -1 : 1, vx: 0 };
}

function launchSwoop() {
    const { group } = HOURS[hour];
    const resting = birds.filter((b) => !b.gone && b.mode === 'resting');
    if (!resting.length) return;
    const lead = oneOf(resting);
    const near = (b) => Math.hypot(b.homeX - lead.homeX, b.homeY - lead.homeY);
    resting.sort((a, b) => near(a) - near(b)).slice(0, group).forEach(swoop);
}

function dropTwig() {
    // Not from right above him, where there would be no time to see it.
    const high = birds.filter((b) => !b.gone && b.y < abram.y - 220 && (b.mode === 'resting' || b.mode === 'swooping'));
    if (!high.length) return;
    const swooping = high.filter((b) => b.mode === 'swooping');
    const b = oneOf(swooping.length ? swooping : high);
    twigs.push({ x: b.x + b.w / 2 - 3, y: b.y + b.h, w: 6, h: 12 });
}

/** A bird flies home from wherever it is. It hurts nobody on the way. */
function turnBack(b, fromTop = false) {
    b.mode = 'returning';
    b.swoop = null;
    b.t = 0;
    if (fromTop) { b.x = placeOf(b).x; b.y = -b.h; }
    b.fromX = b.x;
    b.fromY = b.y;
}

function struck() {
    if (grace > 0) return;
    lives--;
    grace = GRACE_MS;
    twigs = [];
    for (const b of birds) if (b.mode === 'swooping') turnBack(b);
    updateHud();
    if (lives <= 0) endGame();
    else announce(`Struck. Strength ${lives}.`);
}

const pieceX = (i) => WIDTH * (i + 0.5) / PIECES;

/** A bird got to the ground: it spoils the nearest piece that is left. */
function spoil(x) {
    let near = -1;
    pieces.forEach((kept, i) => {
        if (kept && (near < 0 || Math.abs(pieceX(i) - x) < Math.abs(pieceX(near) - x))) near = i;
    });
    if (near < 0) return;
    pieces[near] = false;
    announce(`A piece is spoiled. ${pieces.filter(Boolean).length} left.`);
}

function driveOff(b) {
    const { points } = KINDS[b.kind];
    const won = b.mode === 'swooping' ? 2 * points : points;
    b.gone = true;
    score += won;
    const cx = b.x + b.w / 2;
    fleeing.push({ kind: b.kind, w: b.w, h: b.h, x: b.x, y: b.y, dir: cx < WIDTH / 2 ? -1 : 1 });
    notes.push({ text: `+${won}`, x: clamp(cx, 20, WIDTH - 20), y: b.y, t: 0 });
    updateHud();
}

const overlap = (a, b, inset = 0) => a.x + inset < b.x + b.w && a.x + a.w - inset > b.x
    && a.y + inset < b.y + b.h && a.y + a.h - inset > b.y;

/** The wind now: it swells, dies and turns about. */
const windNow = () => (HOURS[hour].wind || 0) * Math.sin(clock / 2600 + 1);

function step(dt) {
    for (let left = dt; left > 0 && state === 'running'; left -= MAX_STEP) tick(Math.min(MAX_STEP, left));
}

function tick(dt) {
    clock += dt;
    grace = Math.max(0, grace - dt);
    throwWait = Math.max(0, throwWait - dt);
    const wind = windNow() * dt;

    const go = clamp(wanted(), -WALK * dt, WALK * dt);
    if (Math.abs(go) > 0.5) abram.facing = Math.sign(go);
    abram.x = clamp(abram.x + go, 0, WIDTH - abram.w);
    if ((keys[' '] || holds.size) && throwWait === 0) throwPebble();

    for (const s of shots) {
        s.y -= PEBBLE_SPEED * dt;
        s.x += wind;
        const b = birds.find((x) => !x.gone && overlap(s, x));
        if (!b) continue;
        s.spent = true;
        b.hits--;
        if (b.hits <= 0) driveOff(b);
    }
    shots = shots.filter((s) => !s.spent && s.y + s.h > 0);

    for (const b of birds) if (!b.gone) moveBird(b, dt);
    for (const t of twigs) { t.y += TWIG_SPEED * dt; t.x += wind; }
    twigs = twigs.filter((t) => t.y < HEIGHT - 20);
    moveShow(dt);

    if (birds.every((b) => b.gone)) {
        if (flight === 2) { hourDone(); return; }
        flight = 2;
        loadFlock(HOURS[hour].second);
        announce('A second flock.');
    }

    if (birds.some((b) => b.mode === 'swooping' && !b.gone && overlap(b, abram, 5)) || twigs.some((t) => overlap(t, abram))) {
        struck();
        if (state !== 'running') return;
    }

    if (birds.some((b) => !b.gone && b.mode === 'coming')) return;
    const spec = HOURS[hour];
    // The last few birds grow bold, so an hour does not trail off.
    nextSwoop -= dt * (birds.filter((b) => !b.gone).length <= 4 ? 1.8 : 1);
    if (nextSwoop <= 0) { launchSwoop(); nextSwoop = spec.swoopGap * (0.8 + 0.4 * random()); }
    nextTwig -= dt;
    if (nextTwig <= 0) { dropTwig(); nextTwig = spec.twigGap * (0.8 + 0.4 * random()); }
}

const ease = (p) => p * p * (3 - 2 * p);

function moveBird(b, dt) {
    if (b.mode === 'swooping') { flySwoop(b, dt); return; }
    const home = placeOf(b);
    if (b.mode === 'coming') {
        if (b.wait > 0) { b.wait -= dt; return; }
        b.t += dt;
        const p = Math.min(1, b.t / FLY_IN_MS);
        const q = 1 - p;
        // A curve in from the side, across below the flock, and up to its place.
        const x0 = b.side < 0 ? -60 : WIDTH + 20;
        const x1 = b.side < 0 ? WIDTH * 0.9 : WIDTH * 0.1;
        b.x = q * q * x0 + 2 * q * p * x1 + p * p * home.x;
        b.y = q * q * 300 + 2 * q * p * 340 + p * p * home.y;
        if (p === 1) settle(b);
    } else if (b.mode === 'returning') {
        b.t += dt;
        const p = ease(Math.min(1, b.t / RETURN_MS));
        b.x = b.fromX + (home.x - b.fromX) * p;
        b.y = b.fromY + (home.y - b.fromY) * p;
        if (b.t >= RETURN_MS) settle(b);
    } else {
        Object.assign(b, home);
    }
}

function flySwoop(b, dt) {
    const s = b.swoop;
    const { speed } = HOURS[hour];
    s.t += dt;
    if (b.kind === 'raven') {
        b.y += 0.25 * speed * dt;
        b.x = s.x0 + s.dir * 60 * Math.sin((s.t * speed) / 330);
    } else if (b.kind === 'kite') {
        b.y += 0.23 * speed * dt;
        b.x = s.x0 + s.dir * 170 * Math.sin((s.t * speed) / 640);
    } else if (b.kind === 'falcon') {
        if (s.t < FALCON_HANG) {
            b.y = s.y0 - 8 * Math.sin((s.t / FALCON_HANG) * Math.PI);
        } else {
            const vy = 0.4 * speed;
            // It picks its line once, at where he stands as it drops.
            if (!s.vx) s.vx = clamp(((abram.x + abram.w / 2 - b.x - b.w / 2) * vy) / (abram.y - b.y), -0.3, 0.3) || 1e-6;
            b.y += vy * dt;
            b.x += s.vx * dt;
        }
    } else {
        b.y += 0.2 * speed * dt;
        b.x += clamp(abram.x + abram.w / 2 - b.x - b.w / 2, -0.07 * speed * dt, 0.07 * speed * dt);
    }
    b.x = clamp(b.x, 0, WIDTH - b.w);
    if (b.y > HEIGHT) {
        spoil(b.x + b.w / 2);
        turnBack(b, true);
    }
}

/** Birds on their way out, and rising points. */
function moveShow(dt) {
    for (const f of fleeing) { f.x += f.dir * 0.32 * dt; f.y -= 0.3 * dt; }
    fleeing = fleeing.filter((f) => f.y > -40 && f.x > -60 && f.x < WIDTH + 60);
    for (const n of notes) { n.t += dt; n.y -= 0.03 * dt; }
    notes = notes.filter((n) => n.t < 700);
}
