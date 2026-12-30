// Spring Up, O Well: the state of a game, and step(), which moves it on. Nothing
// here draws or reads the page, so the tests can drive it directly.

const LIVES = 3;
const LIFE_POINTS = 500;    // for each strength left at the last well
const LANE_POINTS = 5;      // for each lane without thorns when a well is clear
const SPRING_POINTS = 100;  // for a spring left unused
const TRIM_POINTS = 2;      // for each splash that cuts thorns back

const MAX_SPLASHES = 4;
const SPLASH_MS = 600;      // from the rim to the bottom
const POUR_WAIT = 130;      // ms between splashes while the key is held
const FIRST_REPEAT = 170;   // ms a move key is held before it repeats
const MOVE_REPEAT = 65;     // ms from lane to lane after that

const RIM_WAIT = 350;       // ms a creature stops in each lane at the rim
const GECKO_WAIT = 700;     // ms a gecko climbs between changes of lane
const GECKO_HOP = 350;
const FROG_WAIT = 1000;
const FROG_LEAP_MS = 260;
const FROG_LEAP = 0.25;
const THORN_TOP = 0.7;
const THORN_CUT = 0.14;

const REACH = 0.5;          // how far from its lane, in lanes, a splash catches a creature
const TOUCH = 0.3;          // how near a creature at the rim has to be to strike
const GRACE_MS = 1500;      // after being struck
const RISE_MS = 700;        // for the water to rise to the rim
const MAX_STEP = 16;        // a slow frame is cut up, so nothing skips past anything

let state = 'idle';         // idle, running, paused, cleared, over, won
let well = 0;               // from 0
let score = 0;
let lives = LIVES;
let best = loadBest();
let reached = loadReached(); // wells open, from 1

let keeper, creatures, splashes;
let thorns;                 // the height of the thorns in each lane, 0 for none
let queue;                  // the kinds still to come
let nextOut;                // ms to the next of them
let lastLane;               // where the last one came out
let springReady;            // the water has not yet risen in this well
let water;                  // its height as it rises, from 0 to 1, or null
let clock;                  // ms into this well
let grace, pourWait, moveWait;
let unhurt;                 // not struck in this well
let rested;                 // the well just cleared gave a strength back
let notes;                  // points shown where they were won; for show only
let drops;                  // where a splash landed; for show only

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
const randomBelow = (n) => Math.floor(random() * n);

// ---------------------------------------------------------------------------
// Lanes
// ---------------------------------------------------------------------------

const laneCount = () => WELLS[well].lanes;

/** The lane next to this one, or null past the end of an open well. */
function laneBeside(lane, dir) {
    const n = laneCount();
    if (!WELLS[well].open) return (lane + dir + n) % n;
    return lane + dir >= 0 && lane + dir < n ? lane + dir : null;
}

/** The way from one lane to another: its size in lanes, its sign the direction. */
function gap(from, to) {
    if (WELLS[well].open) return to - from;
    const n = laneCount();
    const d = (((to - from) % n) + n) % n;
    return d > n / 2 ? d - n : d;
}

/** Where a creature is, in lanes, with a fraction while it is between two. */
const placeOf = (c) => c.lane + c.dir * c.hop;

/** How large things at a depth look, from the bottom of the well to 1 at the rim. */
function scaleAt(depth) {
    const { far } = WELLS[well];
    return far + (1 - far) * Math.max(0, depth) ** 1.3;
}

/** A point of the rim, seen at a depth. */
function cornerAt(index, depth) {
    const { rim, eye } = WELLS[well];
    const [x, y] = rim[((index % rim.length) + rim.length) % rim.length];
    const s = scaleAt(depth);
    return { x: eye[0] + (x - eye[0]) * s, y: eye[1] + (y - eye[1]) * s };
}

/** The middle of a lane at a depth. From one lane to the next it goes by the corner between them. */
function pointAt(place, depth) {
    const middle = (lane) => {
        const a = cornerAt(lane, depth);
        const b = cornerAt(lane + 1, depth);
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const lane = Math.floor(place);
    if (place === lane) return middle(lane);
    const p = place - lane;
    const corner = cornerAt(lane + 1, depth);
    const from = p < 0.5 ? middle(lane) : middle(lane + 1);
    const near = Math.abs(1 - 2 * p); // 1 in the middle of a lane, 0 at the corner
    return { x: corner.x + (from.x - corner.x) * near, y: corner.y + (from.y - corner.y) * near };
}

/** The lane nearest to a point of the canvas. */
function laneAt(x, y) {
    let near = 0;
    let least = Infinity;
    for (let lane = 0; lane < laneCount(); lane++) {
        const a = pointAt(lane, 0);
        const b = pointAt(lane, 1);
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const p = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
        const d = Math.hypot(a.x + dx * p - x, a.y + dy * p - y);
        if (d < least) { least = d; near = lane; }
    }
    return near;
}

// ---------------------------------------------------------------------------
// Input, as the engine sees it. ui.js fills these in.
// ---------------------------------------------------------------------------

const keys = {};
const holds = new Map();    // fingers and mouse on the well: pointer id -> { x, y }

/** -1, 0 or 1. */
function steering() {
    let dir = 0;
    if (keys.ArrowLeft || keys.a) dir--;
    if (keys.ArrowRight || keys.d) dir++;
    if (dir || !holds.size) return dir;
    const { x, y } = [...holds.values()].pop();
    return Math.sign(gap(keeper.lane, laneAt(x, y)));
}

function letGo() {
    for (const k of Object.keys(keys)) keys[k] = false;
    holds.clear();
}

/** Moves one lane at once. A key has to stay down a moment before it repeats. */
function nudge(dir, wait = FIRST_REPEAT) {
    if (state !== 'running') return;
    const lane = laneBeside(keeper.lane, dir);
    if (lane !== null) keeper.lane = lane;
    moveWait = wait;
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function loadWell(index) {
    well = index;
    const { send, gap: wait, lanes, open } = WELLS[well];
    keeper = { lane: open ? Math.floor(lanes / 2) : 0 };
    creatures = [];
    splashes = [];
    notes = [];
    drops = [];
    thorns = Array(lanes).fill(0);
    queue = Object.keys(send).flatMap((kind) => Array(send[kind]).fill(kind));
    for (let i = queue.length - 1; i > 0; i--) {
        const j = randomBelow(i + 1);
        [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    nextOut = wait / 2;
    lastLane = -1;
    springReady = true;
    water = null;
    clock = 0;
    grace = 0;
    pourWait = 0;
    moveWait = 0;
    unhurt = true;
    rested = false;
}

function startGame(index) {
    score = 0;
    lives = LIVES;
    enterWell(index);
}

function nextWell() {
    if (state === 'cleared') enterWell(well + 1);
}

function enterWell(index) {
    loadWell(index);
    state = 'running';
    hideOverlay();
    updateHud();
    announce(`Well ${well + 1}. ${WELLS[well].name}. ${WELLS[well].tip}.`);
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

const cleanLanes = () => thorns.filter((h) => h === 0).length;

function wellDone() {
    score += cleanLanes() * LANE_POINTS + (springReady ? SPRING_POINTS : 0);
    rested = unhurt && lives < LIVES;
    if (rested) lives++;
    const last = well === WELLS.length - 1;
    if (last) score += lives * LIFE_POINTS;
    // Read again: another tab may have opened more wells since.
    reached = Math.max(loadReached(), reached, last ? 1 : well + 2);
    saveReached(reached);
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

function spawn(kind, lane, depth = 0) {
    creatures.push({
        kind,
        lane,
        depth,
        dir: 0,                 // the way it is changing lanes, or 0
        hop: 0,                 // how far it has got, from 0 to 1
        wait: { gecko: GECKO_WAIT, frog: FROG_WAIT }[kind] || 0,
        leap: 0,                // ms left of a frog's leap
        atRim: false,
    });
}

/** The next in the queue comes out at the bottom, not where the last one did. */
function sendNext() {
    let kind = queue.pop();
    let lane = randomBelow(laneCount());
    if (lane === lastLane) lane = (lane + 1) % laneCount();
    if (kind === 'brier' && thorns[lane] > 0) kind = 'beetle'; // the lane is taken
    lastLane = lane;
    spawn(kind, lane);
}

function pour() {
    if (state !== 'running' || pourWait > 0 || splashes.length >= MAX_SPLASHES) return;
    const s = { lane: keeper.lane, depth: 1 };
    pourWait = POUR_WAIT;
    if (!land(s, 1)) splashes.push(s);
}

function win(points, place, depth) {
    score += points;
    notes.push({ text: `+${points}`, ...pointAt(place, depth), t: 0 });
    updateHud();
}

/**
 * Looks for what a splash has met on its way down from `from`: the nearest
 * creature, or thorns if they stand higher. True if it is spent.
 */
function land(s, from) {
    let met = null;
    for (const c of creatures) {
        if (Math.abs(gap(placeOf(c), s.lane)) > REACH) continue;
        // A little over, for a creature that climbed past it in this same moment.
        if (c.depth > from + 0.02 || c.depth < s.depth) continue;
        if (!met || c.depth > met.depth) met = c;
    }
    const height = thorns[s.lane];
    if (met && met.depth >= height) {
        washOut(met);
    } else if (height > 0 && s.depth <= height) {
        thorns[s.lane] = height > THORN_CUT ? height - THORN_CUT : 0;
        win(TRIM_POINTS, s.lane, height);
    } else {
        return false;
    }
    drops.push({ lane: s.lane, depth: Math.max(s.depth, met ? met.depth : height), t: 0 });
    return true;
}

function washOut(c) {
    creatures.splice(creatures.indexOf(c), 1);
    const { points } = KINDS[c.kind];
    win(c.atRim ? 2 * points : points, placeOf(c), c.depth);
    if (c.kind === 'clod') crumble(c);
}

/** A clod breaks into two beetles, one to each side where there is a side. */
function crumble({ lane, depth }) {
    for (const dir of [-1, 1]) {
        const beside = laneBeside(lane, dir);
        spawn('beetle', beside === null ? lane : beside, depth);
    }
}

function springUp() {
    if (state !== 'running' || !springReady) return;
    springReady = false;
    water = 0;
    updateHud();
    announce('The well springs up.');
}

function struck() {
    lives--;
    unhurt = false;
    grace = GRACE_MS;
    splashes = [];
    // Everything slips back to the bottom, not all to the same depth.
    for (const c of creatures) {
        Object.assign(c, { atRim: false, dir: 0, hop: 0, leap: 0 });
        c.depth = Math.min(c.depth, 0.3 * random());
    }
    updateHud();
    if (lives <= 0) endGame();
    else announce(`Struck. Strength ${lives}.`);
}

function step(dt) {
    for (let left = dt; left > 0 && state === 'running'; left -= MAX_STEP) tick(Math.min(MAX_STEP, left));
}

function tick(dt) {
    clock += dt;
    grace = Math.max(0, grace - dt);
    pourWait = Math.max(0, pourWait - dt);
    moveWait = Math.max(0, moveWait - dt);

    const dir = steering();
    if (dir && moveWait === 0) nudge(dir, MOVE_REPEAT);
    if (keys[' '] || holds.size) pour();

    splashes = splashes.filter((s) => {
        const from = s.depth;
        s.depth -= dt / SPLASH_MS;
        return !land(s, from) && s.depth > 0;
    });

    for (const c of [...creatures]) move(c, dt);
    if (water !== null) rise(dt);
    moveShow(dt);

    const near = (c) => c.atRim && Math.abs(gap(placeOf(c), keeper.lane)) < TOUCH;
    if (grace === 0 && water === null) {
        const c = creatures.find(near);
        if (c) {
            creatures.splice(creatures.indexOf(c), 1);
            struck();
            if (state !== 'running') return;
        }
    }

    if (queue.length) {
        nextOut -= creatures.length ? dt : dt * 3; // an empty well does not keep the player waiting
        if (nextOut <= 0) {
            sendNext();
            nextOut = WELLS[well].gap * (0.8 + 0.4 * random());
        }
    } else if (!creatures.length && water === null) {
        wellDone();
    }
}

function move(c, dt) {
    const { pace, hop } = WELLS[well];
    if (c.dir) {
        c.hop += dt / (c.atRim ? hop : GECKO_HOP);
        if (c.hop >= 1) {
            c.lane = laneBeside(c.lane, c.dir);
            c.dir = 0;
            c.hop = 0;
            c.wait = c.atRim ? RIM_WAIT : GECKO_WAIT;
        }
    }
    if (c.atRim) {
        if (c.dir) return;
        c.wait -= dt;
        if (c.wait <= 0) c.dir = Math.sign(gap(c.lane, keeper.lane));
        return;
    }

    if (c.kind === 'frog') {
        if (c.leap > 0) {
            c.depth += (FROG_LEAP * Math.min(dt, c.leap)) / FROG_LEAP_MS;
            c.leap -= dt;
        } else {
            c.wait -= dt * pace;
            if (c.wait <= 0) { c.leap = FROG_LEAP_MS; c.wait = FROG_WAIT; }
        }
    } else {
        c.depth += (dt * pace) / KINDS[c.kind].climb;
    }

    if (c.kind === 'gecko' && !c.dir) {
        c.wait -= dt;
        if (c.wait <= 0) {
            const dir = random() < 0.5 ? -1 : 1;
            c.dir = laneBeside(c.lane, dir) === null ? -dir : dir;
        }
    }
    if (c.kind === 'brier') {
        thorns[c.lane] = Math.max(thorns[c.lane], Math.min(THORN_TOP, c.depth));
        if (c.depth >= THORN_TOP) creatures.splice(creatures.indexOf(c), 1);
    }
    if (c.depth >= 1 - 1e-6) {
        c.depth = 1;
        c.atRim = true;
        c.wait = RIM_WAIT;
        if (c.kind === 'clod') {
            creatures.splice(creatures.indexOf(c), 1);
            crumble(c);
        }
    }
}

/** The water rises, and whatever it reaches is carried off. */
function rise(dt) {
    water = Math.min(1, water + dt / RISE_MS);
    creatures = creatures.filter((c) => c.depth > water);
    thorns = thorns.map((h) => (h <= water ? 0 : h));
    if (water === 1) water = null;
}

function moveShow(dt) {
    for (const n of notes) { n.t += dt; n.y -= 0.03 * dt; }
    notes = notes.filter((n) => n.t < 700);
    for (const d of drops) d.t += dt;
    drops = drops.filter((d) => d.t < 250);
}
