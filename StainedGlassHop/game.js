// Stained Glass Hop: the rules. Everything moves in step(dt), in seconds, and
// nothing here draws. draw.js and ui.js read this state.

const ROWS = 7;
const BOARD_W = 620;
const BOARD_H = 540;

// One pane is the top of a block, seen from above at an angle.
const HALF_W = 40;                  // half the width of a pane
const HALF_H = 20;                  // half its height
const BLOCK_H = 44;                 // how far the block goes down
const ROW_H = HALF_H + BLOCK_H;
const TOP_X = BOARD_W / 2;
const TOP_Y = 76;

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;         // windows

const HOP_S = 0.17;                 // the chorister's hop, in seconds
const MOVER_HOP_S = 0.24;
const DROP_S = 0.9;                 // from the first shadow to the landing
const FALL_S = 0.8;
const BUMP_S = 0.8;
const RIDE_S = 1.1;
const GRACE_S = 2;                  // nothing hurts for this long after a new start
const CAT_SLOWER = 1.25;            // the cat's pace, in stone hops
const DRAUGHT_S = 6;                // from one draught going to the next coming
const CAT_S = 6;                    // the same for the cat

const COAT_POINTS = 25;
const DRAUGHT_POINTS = 300;
const DRAUGHTS_PAID = 3;            // in a window: more keep coming, so they stop paying
const CAT_POINTS = 500;
const WINDOW_POINTS = 500;
const DOVE_POINTS = 100;            // for each dove left
const DAYLIGHT_S = 120;
const DAYLIGHT_POINTS = 5;          // for each second left

// Which way each hop goes, as [rows, places].
const HOPS = { upLeft: [-1, -1], upRight: [-1, 0], downLeft: [1, 0], downRight: [1, 1] };

let state = 'idle';                 // idle | playing | paused | cleared | over
let won = false;
let level = 1;                      // the window in play, from 1
let win = WINDOWS[0];
let score = 0;
let lives = START_LIVES;
let best = loadBest();
let reached = loadReached();

let panes = [];                     // panes[r][c]: null for a gap, or { lit, paid }
let doves = [];                     // [row, place] of those still waiting
let hopper;                         // the chorister; see standOn()
let movers = [];                    // stones, draughts and the cat; see addMover()
let effects = [];                   // points floating up
let timers = {};                    // seconds until the next of each kind may come
let clock = 0;                      // seconds spent on this window
let grace = 0;                      // seconds for which nothing hurts
let draughtsCaught = 0;
let daylightBonus = 0;
let dovesBonus = 0;

let random = Math.random;           // the tests put a seeded one here

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const pickFrom = (list) => list[Math.floor(random() * list.length)];

// ---------------------------------------------------------------------------
// The window
// ---------------------------------------------------------------------------

/** The middle of a pane, or of the empty place where one would be. */
const centre = (r, c) => ({ x: TOP_X + (2 * c - r) * HALF_W, y: TOP_Y + r * ROW_H });

const hasPane = (r, c) => Boolean(panes[r] && panes[r][c]);

const neighbour = (r, c, dir) => ({ r: r + HOPS[dir][0], c: c + HOPS[dir][1] });

const neighbours = (r, c) => Object.keys(HOPS).map((dir) => neighbour(r, c, dir)).filter((p) => hasPane(p.r, p.c));

const samePlace = (a, b) => a.r === b.r && a.c === b.c;

const doveAt = (p) => doves.some(([r, c]) => r === p.r && c === p.c);

const allPanes = () => panes.flat().filter(Boolean);
const paneCount = () => allPanes().length;
const litCount = () => allPanes().filter((p) => p.lit === win.coats).length;

/** How many hops every pane is from this one: a Map from "r,c" to a number. */
function distancesFrom(r, c) {
    const far = new Map([[`${r},${c}`, 0]]);
    const queue = [{ r, c }];
    for (const p of queue) {
        for (const q of neighbours(p.r, p.c)) {
            if (far.has(`${q.r},${q.c}`)) continue;
            far.set(`${q.r},${q.c}`, far.get(`${p.r},${p.c}`) + 1);
            queue.push(q);
        }
    }
    return far;
}

function loadWindow(n) {
    level = n;
    win = WINDOWS[n - 1];
    panes = win.shape.map((row) => [...row].map((ch) => (ch === '#' ? { lit: 0, paid: 0 } : null)));
    panes[0][0] = { lit: win.coats, paid: win.coats }; // he stands on it
    doves = win.doves.map((d) => [...d]);
    effects = [];
    clock = 0;
    draughtsCaught = 0;
    beginAtTop();
}

function beginAtTop() {
    standOn(0, 0);
    movers = [];
    timers = { stone: win.every, draught: DRAUGHT_S, cat: CAT_S };
    grace = GRACE_S;
}

// ---------------------------------------------------------------------------
// The game as a whole
// ---------------------------------------------------------------------------

function enterWindow(n) {
    loadWindow(n);
    state = 'playing';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    enterWindow(n);
}

function nextWindow() {
    if (state === 'cleared') enterWindow(level + 1);
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    keepBest(); // a phone may close a page in the background without a word
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideOverlay();
}

function keepBest() {
    best = Math.max(score, loadBest()); // another tab may have done better
    store.set(BEST_KEY, best);
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function clearWindow() {
    daylightBonus = Math.ceil(Math.max(0, DAYLIGHT_S - clock)) * DAYLIGHT_POINTS;
    dovesBonus = doves.length * DOVE_POINTS;
    score += WINDOW_POINTS + daylightBonus + dovesBonus;
    if (level === WINDOWS.length) {
        won = true;
        endGame();
        return;
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives = Math.min(MAX_LIVES, lives + 1);
    reached = Math.max(level + 1, loadReached()); // another tab may be further on
    store.set(REACHED_KEY, reached);
    keepBest();
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function award(points, r, c) {
    score += points;
    effects.push({ text: `+${points}`, age: 0, ...centre(r, c) });
}

// ---------------------------------------------------------------------------
// The chorister
// ---------------------------------------------------------------------------

/** mode: stand, hop, fall (off the window), bump (caught) or ride (on a dove). */
function standOn(r, c) {
    hopper = { r, c, from: { r, c }, mode: 'stand', air: 0, total: 0, next: null };
}

/** A press of one of the four hops. During a hop it waits for the landing. */
function press(dir) {
    if (state !== 'playing') return;
    if (hopper.mode === 'hop') hopper.next = dir;
    if (hopper.mode !== 'stand') return;
    const to = neighbour(hopper.r, hopper.c, dir);
    let mode = 'hop';
    if (!hasPane(to.r, to.c)) mode = doveAt(to) ? 'ride' : 'fall';
    hopper = { ...hopper, ...to, from: { r: hopper.r, c: hopper.c }, next: null };
    setMode(mode, { hop: HOP_S, ride: RIDE_S, fall: FALL_S }[mode]);
    if (mode === 'ride') takeDove(to);
}

function setMode(mode, seconds) {
    Object.assign(hopper, { mode, air: seconds, total: seconds });
}

function takeDove(place) {
    doves = doves.filter(([r, c]) => r !== place.r || c !== place.c);
    const cat = movers.find((m) => m.kind === 'cat' && !m.gone);
    if (!cat) return;
    award(CAT_POINTS, cat.r, cat.c);
    leap(cat, place);
    cat.gone = true;
}

function moveHopper(dt) {
    if (hopper.mode === 'stand') return;
    hopper.air -= dt;
    if (hopper.air > 0) return;
    const { mode, next } = hopper;
    if (mode === 'fall' || mode === 'bump') {
        loseLife();
    } else if (mode === 'ride') {
        standOn(0, 0);
        grace = Math.max(grace, GRACE_S / 2);
    } else {
        standOn(hopper.r, hopper.c);
        lightPane(hopper.r, hopper.c);
        if (state !== 'playing') return;
        updateTouching(); // what is on this pane counts before he hops on
        if (next) press(next);
    }
}

function lightPane(r, c) {
    const pane = panes[r][c];
    if (pane.lit === win.coats) {
        if (win.fades) pane.lit = 0;
        return;
    }
    pane.lit += 1;
    if (pane.lit > pane.paid) { // lighting it again after a draught earns nothing
        pane.paid = pane.lit;
        award(COAT_POINTS, r, c);
    }
    if (litCount() === paneCount()) clearWindow();
}

function loseLife() {
    lives -= 1;
    if (lives <= 0) endGame();
    else beginAtTop();
}

// ---------------------------------------------------------------------------
// Stones, draughts and the cat
// ---------------------------------------------------------------------------

/**
 * Puts one on a pane. `drop` seconds of falling come first, if any. After that it
 * stands for `wait` seconds, hops for MOVER_HOP_S, and so on until it is gone.
 */
function addMover(kind, r, c, drop = 0) {
    const mover = { kind, r, c, from: { r, c }, dropping: drop > 0, air: drop, total: drop, wait: paceOf(kind), gone: false };
    movers.push(mover);
    return mover;
}

const paceOf = (kind) => win.pace * (kind === 'cat' ? CAT_SLOWER : 1) - MOVER_HOP_S;

/** Lets one in from above, never where the chorister is or is about to be. */
function addNew(kind) {
    let places;
    if (kind === 'cat') { // as far from him as can be
        const far = distancesFrom(hopper.r, hopper.c);
        const most = Math.max(...far.values());
        places = [...far].filter(([, d]) => d === most).map(([key]) => key.split(',').map(Number));
    } else {
        places = [[0, 0], [1, 0], [1, 1]].filter(([r, c]) => hasPane(r, c) && !samePlace({ r, c }, hopper));
    }
    addMover(kind, ...pickFrom(places), DROP_S);
}

function updateTimers(dt) {
    const most = { stone: win.stones, draught: win.draughts ? 1 : 0, cat: win.cat ? 1 : 0 };
    for (const kind of Object.keys(timers)) {
        if (movers.filter((m) => m.kind === kind && !m.gone).length >= most[kind]) continue;
        timers[kind] -= dt;
        // Not while he is off the window: he may be about to land anywhere.
        if (timers[kind] > 0 || !hasPane(hopper.r, hopper.c)) continue;
        addNew(kind);
        timers[kind] = { stone: win.every, draught: DRAUGHT_S, cat: CAT_S }[kind];
    }
}

/** Starts a hop from where it stands. */
function leap(mover, to) {
    Object.assign(mover, { from: { r: mover.r, c: mover.c }, r: to.r, c: to.c, dropping: false, air: MOVER_HOP_S, total: MOVER_HOP_S });
}

function moveMover(mover, dt) {
    if (mover.air > 0) {
        mover.air -= dt;
        if (mover.air > 0) return;
        Object.assign(mover, { air: 0, dropping: false, wait: paceOf(mover.kind) });
        if (mover.kind === 'draught' && hasPane(mover.r, mover.c)) {
            const pane = panes[mover.r][mover.c];
            pane.lit = Math.max(0, pane.lit - 1);
        }
        return;
    }
    mover.wait -= dt;
    if (mover.wait > 0) return;
    if (mover.kind === 'cat') {
        const to = catStep(mover);
        if (to) leap(mover, to);
        return;
    }
    const below = ['downLeft', 'downRight'].map((dir) => neighbour(mover.r, mover.c, dir));
    const on = below.filter((p) => hasPane(p.r, p.c));
    mover.gone = !on.length; // no pane below: over the edge
    leap(mover, pickFrom(on.length ? on : below));
}

/** The next pane on a shortest way to the chorister, if there is one to take. */
function catStep(cat) {
    if (!hasPane(hopper.r, hopper.c)) return null;
    const far = distancesFrom(hopper.r, hopper.c);
    const near = neighbours(cat.r, cat.c).map((p) => ({ ...p, d: far.get(`${p.r},${p.c}`) }));
    const nearest = Math.min(...near.map((p) => p.d));
    if (nearest >= far.get(`${cat.r},${cat.c}`)) return null; // it is there already
    return pickFrom(near.filter((p) => p.d === nearest));
}

/** Whether these two are on one pane, or passing each other between two. */
function meets(mover) {
    if (mover.gone || mover.dropping) return false;
    const flying = hopper.mode === 'hop';
    if (flying !== mover.air > 0) return false;
    return flying
        ? samePlace(hopper, mover.from) && samePlace(mover, hopper.from)
        : samePlace(hopper, mover);
}

const touching = () => ['stand', 'hop'].includes(hopper.mode) && movers.some(meets);

function updateTouching() {
    if (!touching()) return;
    for (const draught of movers.filter((m) => m.kind === 'draught' && meets(m))) {
        draught.gone = true;
        draught.air = 0;
        draughtsCaught += 1;
        if (draughtsCaught <= DRAUGHTS_PAID) award(DRAUGHT_POINTS, draught.r, draught.c);
    }
    if (grace <= 0 && touching()) setMode('bump', BUMP_S);
}

// ---------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------

function step(dt) {
    if (state !== 'playing') return;
    clock += dt;
    grace = Math.max(0, grace - dt);
    for (const e of effects) e.age += dt;
    effects = effects.filter((e) => e.age < 1);

    moveHopper(dt);
    if (state === 'playing' && hopper.mode !== 'bump') {
        updateTimers(dt);
        for (const m of movers) moveMover(m, dt);
        updateTouching();
        movers = movers.filter((m) => !m.gone || m.air > 0);
    }
    updateHud();
}

loadWindow(1);
