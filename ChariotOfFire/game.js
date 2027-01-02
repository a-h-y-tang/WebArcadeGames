// Chariot of Fire: the rules. Everything that can change is in this file, and step(dt)
// moves it all on. See DESIGN.md for what the numbers mean in play.

// --- the city ---------------------------------------------------------------

const CITY_W = 200;       // how wide the city is
const MAX_ALT = 90;       // as high as the chariot can go; 0 is the ground
const VIEW_DEPTH = 520;   // how far ahead can be seen
const CULL_Z = -60;       // what is further behind than this is gone
const SCROLL_BASE = 110;  // units a second through the first city
const SCROLL_STEP = 6;    // and this much faster for each one after

// --- the chariot ------------------------------------------------------------

const HALF_SPAN = 10;     // for walls and the edges of the city
const HALF_THICK = 6;     // in height, for everything else
const STEER_SPEED = 120;
const CLIMB_SPEED = 55;
const START_LIVES = 3;
const EXTRA_LIFE_EVERY = 4; // cities
const INVULN = 1.5;       // seconds of safety after a crash

const OIL_MAX = 100;
const OIL_RATE = 5.5;     // a second
const OIL_PER_JAR = 30;

// --- fire, ours (flames) and theirs (embers) ----------------------------------

const FLAME_SPEED = 420;
const MAX_FLAMES = 3;
const FIRE_COOLDOWN = 0.18;
const FLAME_Z0 = 8;       // where a flame starts
const HIT_Z = 16;         // how near in depth is a hit
const HIT_PAD = 4;        // and how near the edge of a thing

const EMBER_SPEED = 220;
const EMBER_HIT = 12;     // how near to the chariot an ember must land
const FIRE_FAR = 320;     // embers are thrown only from between these two distances:
const FIRE_NEAR = 70;     // any nearer and there would be no time to dodge
const RIDER_SPEED = 70;   // on top of the scroll
const IDOL_HITS = 6;
const ALTAR_PERIOD = 1.6; // seconds from one ember to the next
const IDOL_PERIOD = 1.1;

// --- points -----------------------------------------------------------------

const POINTS = { jar: 150, altar: 200, rider: 300, idol: 2000 };
const CITY_BONUS = 1000;
const OIL_BONUS = 10;     // for each measure left

const BOOM_TIME = 0.55;
const NOTE_TIME = 1.4;

// --- state ------------------------------------------------------------------

let state = 'idle';       // idle | playing | paused | cleared | over
let won = false;
let score = 0;
let best = loadBest();
let level = 1;
let reached = loadReached();
let lives = START_LIVES;
let oil = OIL_MAX;
let objects = [];         // what stands in the city, from far to near
let flames = [];          // { x, alt, z }
let embers = [];          // { x, alt, z, vx, valt }
let booms = [];           // { x, alt, z, t }, only for show
let note = null;          // { text, t }: a word on what just went wrong
let scrollSpeed = scrollSpeedFor(1);
let distance = 0;         // how far into the city the chariot is
let cooldown = 0;
let invuln = 0;
let toppled = false;      // the idol of this city
let oilBonus = 0;         // what the oil left in the last city paid

const chariot = { x: CITY_W / 2, alt: MAX_ALT / 2 };
const keys = { left: false, right: false, up: false, down: false, fire: false };
let steer = null;         // { x, alt }: where a finger on the board points, if there is one

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const city = () => CITIES[level - 1];

// --- the city's things --------------------------------------------------------

const SIZES = {
    jar: { half: 14, high: 30 },
    altar: { half: 13, high: 24 },
    rider: { half: 15 },
    idol: { half: 45, high: 70 },
    wall: { half: CITY_W, high: MAX_ALT },
};

/** One thing in the city, from its entry in a plan and its distance z. */
function makeObject({ kind, x = CITY_W / 2, alt = 0, z, openX, openAlt }) {
    const o = { kind, x, alt, z, low: 0, ...SIZES[kind] };
    if (kind === 'rider') Object.assign(o, { low: alt - 13, high: alt + 13 });
    if (kind === 'altar') o.cool = ALTAR_PERIOD * 0.6;
    if (kind === 'idol') Object.assign(o, { hp: IDOL_HITS, cool: IDOL_PERIOD * 0.5 });
    if (kind === 'wall') Object.assign(o, { openX, openAlt });
    return o;
}

/** Everything in city n, from near to far. */
function buildCity(n) {
    let z = 0;
    return CITIES[n - 1].plan.map((entry) => makeObject({ ...entry, z: (z += entry.gap) }));
}

function scrollSpeedFor(n) {
    return SCROLL_BASE + (n - 1) * SCROLL_STEP;
}

/** The nearest wall that can be seen and has not been passed. */
const nextGate = () => objects.findLast((o) => o.kind === 'wall' && o.z > -HIT_Z && o.z < VIEW_DEPTH);

// --- the ride ----------------------------------------------------------------

function toMiddle() {
    chariot.x = CITY_W / 2;
    chariot.alt = MAX_ALT / 2;
    steer = null;
}

function loadCity(n) {
    level = n;
    objects = buildCity(n).reverse();
    flames = [];
    embers = [];
    booms = [];
    note = null;
    oil = OIL_MAX;
    scrollSpeed = scrollSpeedFor(n);
    distance = 0;
    cooldown = 0;
    invuln = 0;
    toppled = false;
    toMiddle();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    loadCity(n);
    state = 'playing';
    hideOverlay();
    updateHud();
}

function nextCity() {
    loadCity(level + 1);
    state = 'playing';
    hideOverlay();
    updateHud();
}

function keepBest() {
    best = Math.max(best, loadBest(), score); // another tab may have done better
    if (best > 0) store.set(BEST_KEY, String(best));
}

function crash(why) {
    boom(chariot.x, chariot.alt, 0);
    lives -= 1;
    if (lives <= 0) {
        endGame();
        return;
    }
    flames = [];
    embers = [];
    oil = OIL_MAX;
    cooldown = 0;
    invuln = INVULN;
    note = { text: why, t: NOTE_TIME };
    toMiddle();
}

function finishCity() {
    oilBonus = Math.floor(oil) * OIL_BONUS;
    score += CITY_BONUS + oilBonus;
    if (level === CITIES.length) {
        won = true;
        endGame();
        return;
    }
    if (level % EXTRA_LIFE_EVERY === 0) lives += 1;
    reached = Math.max(reached, loadReached(), level + 1);
    store.set(REACHED_KEY, String(reached));
    keepBest();
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideOverlay();
}

// --- our fire ------------------------------------------------------------------

function fire() {
    if (state !== 'playing' || cooldown > 0 || flames.length >= MAX_FLAMES) return;
    flames.push({ x: chariot.x, alt: chariot.alt, z: FLAME_Z0 });
    cooldown = FIRE_COOLDOWN;
}

function boom(x, alt, z) {
    booms.push({ x, alt, z, t: 0 });
}

/** A flame has hit this thing. */
function strike(o) {
    boom(o.x, (o.low + o.high) / 2, o.z);
    if (o.kind === 'idol') {
        o.hp -= 1;
        if (o.hp > 0) return;
        toppled = true;
    }
    if (o.kind === 'jar') oil = Math.min(OIL_MAX, oil + OIL_PER_JAR);
    score += POINTS[o.kind];
    objects = objects.filter((other) => other !== o);
}

/** A flame hits only what is at its own height: that is the whole game. */
const burns = (f, o) => o.kind !== 'wall'
    && Math.abs(o.z - f.z) <= HIT_Z
    && Math.abs(o.x - f.x) <= o.half + HIT_PAD
    && f.alt >= o.low - HIT_PAD && f.alt <= o.high + HIT_PAD;

function moveFlames(dt) {
    flames = flames.filter((f) => {
        f.z += FLAME_SPEED * dt;
        const hit = objects.find((o) => burns(f, o));
        if (hit) strike(hit);
        return !hit && f.z <= VIEW_DEPTH;
    });
}

// --- their fire ------------------------------------------------------------------

/** Aimed at where the chariot is now, so that moving on is enough to dodge it. */
function throwEmber(o) {
    const alt = Math.min(MAX_ALT, (o.low + o.high) / 2 + 4);
    const seconds = o.z / EMBER_SPEED;
    embers.push({ x: o.x, alt, z: o.z, vx: (chariot.x - o.x) / seconds, valt: (chariot.alt - alt) / seconds });
}

function throwEmbers(dt) {
    for (const o of objects) {
        if (o.cool === undefined || o.z < FIRE_NEAR || o.z > FIRE_FAR) continue;
        o.cool -= dt;
        if (o.cool > 0) continue;
        o.cool = o.kind === 'idol' ? IDOL_PERIOD : ALTAR_PERIOD;
        throwEmber(o);
    }
}

/** Moves the embers, and says whether one has hit the chariot. */
function moveEmbers(dt) {
    let hit = false;
    embers = embers.filter((e) => {
        e.z -= EMBER_SPEED * dt;
        e.x += e.vx * dt;
        e.alt += e.valt * dt;
        if (e.z > 0) return true;
        hit = hit || (Math.abs(e.x - chariot.x) <= EMBER_HIT && Math.abs(e.alt - chariot.alt) <= EMBER_HIT);
        return false;
    });
    return hit;
}

// --- running into things ------------------------------------------------------------

/** The chariot has to fit through whole, but may touch the ground and the top of the sky. */
function fitsGate(o) {
    const bottom = Math.max(0, chariot.alt - HALF_SPAN);
    const top = Math.min(MAX_ALT, chariot.alt + HALF_SPAN);
    return chariot.x - HALF_SPAN >= o.openX[0] && chariot.x + HALF_SPAN <= o.openX[1]
        && bottom >= o.openAlt[0] && top <= o.openAlt[1];
}

function touches(o) {
    if (Math.abs(o.z) > HIT_Z) return false;
    if (o.kind === 'wall') return !fitsGate(o);
    return Math.abs(chariot.x - o.x) <= o.half + HALF_SPAN
        && chariot.alt - HALF_THICK <= o.high && chariot.alt + HALF_THICK >= o.low;
}

const CRASHES = {
    jar: 'Into a jar', altar: 'Into an altar', rider: 'Into a chariot', wall: 'Missed the gate', idol: 'Into the idol',
};

// --- time --------------------------------------------------------------------------

const approach = (from, to, by) => from + clamp(to - from, -by, by);

function moveChariot(dt) {
    const across = keys.right - keys.left;
    const climb = keys.up - keys.down;
    if (steer && !across && !climb) {
        chariot.x = approach(chariot.x, steer.x, STEER_SPEED * dt);
        chariot.alt = approach(chariot.alt, steer.alt, CLIMB_SPEED * dt);
    } else {
        chariot.x += across * STEER_SPEED * dt;
        chariot.alt += climb * CLIMB_SPEED * dt;
    }
    chariot.x = clamp(chariot.x, HALF_SPAN, CITY_W - HALF_SPAN);
    chariot.alt = clamp(chariot.alt, 0, MAX_ALT);
}

function moveCity(dt) {
    const dz = scrollSpeed * dt;
    distance += dz;
    for (const o of objects) o.z -= dz + (o.kind === 'rider' ? RIDER_SPEED * dt : 0);
    for (const b of booms) {
        b.z -= dz;
        b.t += dt;
    }
    booms = booms.filter((b) => b.t <= BOOM_TIME);
}

/** What the chariot has come to grief on in this step, or undefined. */
function mishap(emberHit) {
    if (oil <= 0) return 'Out of oil';
    if (invuln > 0) return undefined;
    if (emberHit) return 'Hit by fire';
    const o = objects.find(touches);
    return o && CRASHES[o.kind];
}

function step(dt) {
    if (state !== 'playing') return;
    moveCity(dt);
    moveChariot(dt);
    cooldown = Math.max(0, cooldown - dt);
    if (keys.fire) fire();
    oil = Math.max(0, oil - OIL_RATE * dt);
    moveFlames(dt);
    throwEmbers(dt);
    const why = mishap(moveEmbers(dt));
    if (why) {
        crash(why);
    } else {
        invuln = Math.max(0, invuln - dt);
        if (note && (note.t -= dt) <= 0) note = null;
        objects = objects.filter((o) => o.z > CULL_Z);
        if (!objects.length) finishCity();
    }
    updateHud();
}
