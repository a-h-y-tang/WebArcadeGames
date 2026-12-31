// Stork in the Heaven: the rules. She falls unless she beats her wings, and beating
// pushes her the way she leans. Each place has nests to choose from: she must come
// down on one gently and upright, before her strength is gone.
//
// Nothing here draws. ui.js calls step(ms); this calls showScreen, hideOverlay,
// updateHud and say, which are in ui.js. Distances are in units of a sky 600 by 500,
// speeds in units per ms, and the axis y goes down.

const WIDTH = 600;
const HEIGHT = 500;

const GRAVITY = 0.00004;   // in the first place
const THRUST = 0.00013;    // what beating her wings gives
const LEAN_SPEED = 0.0026; // radians per ms
const MAX_TILT = Math.PI / 2;
const STRENGTH = 1000;
const TIRING = 0.14;       // strength used in each ms of beating

// The most she may do as she lands.
const MAX_DOWN = 0.06;
const MAX_ACROSS = 0.03;
const MAX_LEAN = 0.25;     // radians: about 14°

// Where she can touch things, from her middle.
const FOOT = 12;
const HEAD = 10;
const SIDE = 11;
const BODY = [[-SIDE, 0], [SIDE, 0], [0, -HEAD], [0, FOOT]];
const NEST_DEPTH = 8;      // how far into a nest her feet can go in one tick and still be landing

const TRIES = 3;
const TRY_POINTS = 100;    // for each try left at the end
const READY_MS = 800;      // the count before she flies
const HOME_MS = 1000;      // the look at a landing
const TUMBLE_MS = 1300;    // and at a mishap
const TICK_MS = 10;        // the longest step taken at once

let state = 'idle';  // idle, playing, paused, cleared or over
let phase = 'ready'; // in play: ready, fly, home or tumble
let won = false;     // she is home in the last place
let level = 1;
let score = 0;
let tries = TRIES;
let best = loadBest();
let reached = loadReached();
const oldBest = loadOldBest();
let field = null;    // this place, as it is laid out now
let stork = null;
let leaning = 0;     // -1, 0 or 1: the way she is being asked to lean
let landing = null;  // what the last landing was worth
let mishap = '';     // what went wrong last: fast, drift, lean, missed or brushed
let clock = 0;       // ms into this phase
let hold = 0;        // ms still to count after a pause, before play goes on
let airTime = 0;     // ms, for the gusts

const place = () => PLACES[level - 1];
const pull = () => GRAVITY * place().pull;
const windNow = () => field.wind + field.gust * Math.sin(airTime / 900);

// Chance, from a seed, so that a game can be played again exactly.
let seed = 1;
function seedRng(n) { seed = (n % 2147483646) + 1; }
function random() {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
}
seedRng(Date.now());

// ---------------------------------------------------------------------------
// The place
// ---------------------------------------------------------------------------

/** The height of a line of points at x, or `none` outside it. */
function heightAt(points, x, none) {
    for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1];
        const [x1, y1] = points[i];
        if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return none;
}

const landAt = (x) => heightAt(field.land, x, HEIGHT);
const roofAt = (x) => heightAt(field.roof, x, 0);

/** Lays out a place, turned left for right if `flip` is true. */
function layOut({ start, land, roof = [], water = [], stands, wind = 0, gust = 0, warm = [] }, flip) {
    const at = (x) => (flip ? WIDTH - x : x);
    const line = (points) => {
        const turned = points.map(([x, y]) => [at(x), y]);
        return flip ? turned.reverse() : turned;
    };
    const ground = line(land);
    return {
        start: { x: at(start[0]), y: start[1] },
        land: ground,
        roof: line(roof),
        water: water.map(([from, to]) => (flip ? [at(to), at(from)] : [from, to])),
        stands: stands.map(([kind, x, w, worth, y]) => ({ kind, x: at(x), w, worth, y: y ?? heightAt(ground, at(x)) })),
        wind: (flip ? -wind : wind) / 1e6,
        gust: gust / 1e6,
        warm: warm.map(([x, w, part]) => ({ x: at(x), w, lift: part * pull() })),
    };
}

/** How far a stand reaches either side of its middle, this far below its top. The picture uses it too. */
function reachAt({ kind, w }, below) {
    switch (kind) {
    case 'palm': return below < 24 ? w / 2 : 5;
    case 'oak': return below < 44 ? w / 2 : 6;
    case 'cedar': return below < 60 ? w / 2 : 7;
    case 'fir': return w / 2 + below * 0.12;
    case 'rock': return w / 2 + below * 0.1;
    case 'tower': return w / 2;
    default: return 0; // a ledge is the land itself
    }
}

function solidAt(x, y) {
    if (y >= landAt(x) || y <= roofAt(x)) return true;
    return field.stands.some((s) => y >= s.y && Math.abs(x - s.x) < reachAt(s, y - s.y));
}

function resetStork() {
    stork = { ...field.start, vx: 0, vy: 0, angle: 0, strength: STRENGTH, beating: false };
    phase = 'ready';
    clock = 0;
    hold = 0;
    airTime = 0;
}

function openPlace(n, flip = random() < 0.5) {
    level = n;
    field = layOut(place(), flip);
    resetStork();
}

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

function startGame(n = 1) {
    score = 0;
    tries = TRIES;
    won = false;
    fly(n);
}

function nextPlace() {
    fly(level + 1);
}

function fly(n) {
    openPlace(n);
    state = 'playing';
    hideOverlay();
    updateHud();
}

function endGame(didWin) {
    state = 'over';
    won = didWin;
    updateHud();
    showScreen(didWin ? 'won' : 'over');
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    if (phase === 'ready') clock = 0;
    else if (phase === 'fly') hold = READY_MS;
    hideOverlay();
    updateHud();
}

/** She is home. It counts at once, in case the page is closed before the card. */
function land(nest) {
    const gentle = Math.round(50 * (1 - stork.vy / MAX_DOWN));
    const strength = Math.floor(stork.strength / 20);
    const base = 50 + level * 10;
    landing = { place: base, strength, gentle, worth: nest.worth, points: (base + strength + gentle) * nest.worth };
    score += landing.points;
    if (level < PLACES.length) {
        reached = Math.max(loadReached(), level + 1);
        store.set(REACHED_KEY, reached);
    } else {
        won = true;
        score += tries * TRY_POINTS;
    }
    Object.assign(stork, { y: nest.y - FOOT, vx: 0, vy: 0, beating: false });
    phase = 'home';
    clock = 0;
    say('Home!');
}

const MISHAPS = {
    fast: 'Too fast coming down',
    drift: 'Drifting too fast',
    lean: 'Leaning too far',
    missed: 'Not on a nest',
    brushed: 'Too close to the side',
};

function comeToGrief(why) {
    mishap = why;
    tries -= 1;
    stork.beating = false;
    phase = 'tumble';
    clock = 0;
    const left = tries === 1 ? '1 try left' : `${tries || 'No'} tries left`;
    say(MISHAPS[why], left);
}

/** What she has touched, and what comes of it. */
function touch() {
    const foot = stork.y + FOOT;
    const nest = field.stands.find((s) => stork.vy >= 0 && Math.abs(stork.x - s.x) <= s.w / 2
        && foot >= s.y && foot <= s.y + NEST_DEPTH);
    if (nest) {
        if (stork.vy > MAX_DOWN) comeToGrief('fast');
        else if (Math.abs(stork.vx) > MAX_ACROSS) comeToGrief('drift');
        else if (Math.abs(stork.angle) > MAX_LEAN) comeToGrief('lean');
        else land(nest);
    } else if (foot >= landAt(stork.x)) {
        comeToGrief('missed');
    } else if (BODY.some(([dx, dy]) => solidAt(stork.x + dx, stork.y + dy))) {
        comeToGrief('brushed');
    }
}

function flyFor(ms) {
    airTime += ms;
    stork.angle = Math.min(MAX_TILT, Math.max(-MAX_TILT, stork.angle + leaning * LEAN_SPEED * ms));

    let ax = windNow();
    let ay = pull();
    for (const { x, w, lift } of field.warm) {
        if (Math.abs(stork.x - x) <= w / 2) ay -= lift;
    }
    if (stork.beating && stork.strength > 0) {
        ax += Math.sin(stork.angle) * THRUST;
        ay -= Math.cos(stork.angle) * THRUST;
        stork.strength = Math.max(0, stork.strength - TIRING * ms);
    }
    // Half the change before the move and half after, so that the length of a tick makes no odds.
    stork.x += (stork.vx + (ax * ms) / 2) * ms;
    stork.y += (stork.vy + (ay * ms) / 2) * ms;
    stork.vx += ax * ms;
    stork.vy += ay * ms;

    if (stork.x < SIDE || stork.x > WIDTH - SIDE) {
        stork.x = Math.min(WIDTH - SIDE, Math.max(SIDE, stork.x));
        stork.vx = 0;
    }
    if (stork.y < HEAD + 1) {
        stork.y = HEAD + 1;
        stork.vy = Math.max(0, stork.vy);
    }
    touch();
}

function tick(ms) {
    if (hold > 0) {
        hold -= ms;
        return;
    }
    if (phase === 'fly') {
        flyFor(ms);
        return;
    }
    clock += ms;
    if (phase === 'ready' && clock >= READY_MS) {
        phase = 'fly';
    } else if (phase === 'home' && clock >= HOME_MS) {
        if (won) {
            endGame(true);
        } else {
            state = 'cleared';
            showScreen('cleared');
        }
    } else if (phase === 'tumble' && clock >= TUMBLE_MS) {
        if (tries > 0) resetStork();
        else endGame(false);
    }
}

/** Moves the game on by this many ms, in ticks short enough that nothing is flown through. */
function step(ms) {
    if (state !== 'playing') return;
    for (let left = ms; left > 0 && state === 'playing'; left -= TICK_MS) tick(Math.min(left, TICK_MS));
    updateHud();
}
