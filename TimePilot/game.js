// Honey out of the Rock: the rules. The bee is always in the middle of the view and
// always flying forward, so to turn it is to turn the world.

const DT = 1 / 120;             // one step of the simulation, in seconds

const LIVES = 3;
const BEE_SPEED = 150;          // units a second; there is no going slower
const TURN = 2.6;               // radians a second
const BEE_R = 11;
const SAFE_TIME = 2.5;          // after setting out, when nothing can touch the bee

const POLLEN_SPEED = 430;
const POLLEN_LIFE = 1.1;
const POLLEN_R = 3;
const POLLEN_GAP = 0.18;
const MAX_POLLEN = 6;
const MUZZLE = 14;              // how far ahead of the bee its pollen starts

const FOE_R = 13;
const FOE_TURN = 1.8;           // less than the bee's, so that it can always shake them off
const FOE_GAP = 0.9;            // seconds between arrivals
const GUST_SPEED = 190;
const GUST_LIFE = 2.6;
const GUST_R = 3;
const GUST_REACH = 320;         // a foe does not blow from further than this...
const GUST_AIM = 0.5;           // ...or when it points further off than this, in radians

const YOUNG_R = 14;
const YOUNG_POINTS = 1000;
const YOUNG_DRIFT = 18;
const YOUNG_GAP = 4;
const YOUNG_ARC = Math.PI * 1.1; // they appear within this, ahead of the bee
const YOUNG_LOST = 800;
const MAX_YOUNG = 3;
const YOUNG_PER_MEADOW = 10;    // or staying and sending nobody away would score best

const FORGET = 120;             // how far past their arrival foes are let go
const BANNER_TIME = 3;
const PUFF_TIME = 0.45;
const EXTRA_BEE_EVERY = 4;      // meadows

/** How much of the world is in view. fitBoard() in ui.js gives it the shape of the board. */
const view = { w: 640, h: 640 };

/** What the player asks for. aim is a heading to turn to, or null. */
const steer = { turn: 0, aim: null, pollen: false };

let state = 'idle';             // idle | running | paused | over | won
let score = 0;
let lives = LIVES;
let meadow = 0;                 // from 0
let driven = 0;                 // foes sent away in this meadow
let brought = 0;                // young bees brought home in this meadow
let reached = loadReached();
let best = loadBest();

let bee = newBee();
let foes = [];                  // { kind, x, y, heading, wait, leaving }
let pollen = [];
let gusts = [];
let young = [];
let puffs = [];                 // rings where something happened; only for show

let pollenWait = 0;
let foeTimer = 0;
let youngTimer = 0;
let banner = 0;                 // seconds left of the meadow's name on the board

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let randomState = 1;
function seedRandom(n) { randomState = (n >>> 0) || 1; }
function random() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** An angle as it is between -π and π. */
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** How far to turn, the short way, to get from one heading to another. */
const turnTo = (from, to) => wrap(to - from);
const toBee = (o) => Math.hypot(o.x - bee.x, o.y - bee.y);
const bearingToBee = (o) => Math.atan2(bee.y - o.y, bee.x - o.x);
const inView = (o, edge = 0) => Math.abs(o.x - bee.x) < view.w / 2 + edge && Math.abs(o.y - bee.y) < view.h / 2 + edge;
/** Foes arrive this far out, which is out of sight even at the corners. */
const arriveAt = () => Math.hypot(view.w, view.h) / 2 + 30;

function removeIf(list, test) {
    for (let i = list.length - 1; i >= 0; i--) if (test(list[i])) list.splice(i, 1);
}

// ---------------------------------------------------------------------------
// From start to finish
// ---------------------------------------------------------------------------

function newBee() { return { x: 0, y: 0, heading: -Math.PI / 2, safe: SAFE_TIME }; }

/** An empty world with a bee just setting out. */
function clearField() {
    bee = newBee();
    foes = [];
    pollen = [];
    gusts = [];
    young = [];
    puffs = [];
    pollenWait = 0;
}

function startGame(number = 0) {
    score = 0;
    lives = LIVES;
    clearField();
    state = 'running';
    enterMeadow(number);
    hideOverlay();
}

function enterMeadow(number) {
    meadow = number;
    driven = 0;
    brought = 0;
    foeTimer = 1;
    youngTimer = 2.5;
    banner = BANNER_TIME;
    if (state === 'running' && meadow >= reached) {
        reached = meadow + 1;
        saveReached(reached);
    }
    showMeadow();
}

/** The bees fly straight on into the next meadow. The foes of this one give up. */
function finishMeadow() {
    gusts.length = 0;
    for (const f of foes) f.leaving = true;
    if (meadow === MEADOWS.length - 1) {
        winGame();
        return;
    }
    if ((meadow + 1) % EXTRA_BEE_EVERY === 0) lives++;
    enterMeadow(meadow + 1);
}

function loseBee() {
    lives--;
    gusts.length = 0;
    puffs.push({ x: bee.x, y: bee.y, age: 0, big: true });
    if (lives <= 0) endGame();
    else bee.safe = SAFE_TIME;
}

function endGame() {
    state = 'over';
    showScreen('over');
}

function winGame() {
    state = 'won';
    showScreen('won');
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

// ---------------------------------------------------------------------------
// Things that appear
// ---------------------------------------------------------------------------

function throwPollen() {
    if (state !== 'running' || pollenWait > 0 || pollen.length >= MAX_POLLEN) return;
    pollenWait = POLLEN_GAP;
    const [c, s] = [Math.cos(bee.heading), Math.sin(bee.heading)];
    pollen.push({ x: bee.x + c * MUZZLE, y: bee.y + s * MUZZLE, vx: c * POLLEN_SPEED, vy: s * POLLEN_SPEED, age: 0 });
}

function blow(foe) {
    const a = bearingToBee(foe);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    gusts.push({ x: foe.x + c * (FOE_R + 5), y: foe.y + s * (FOE_R + 5), vx: c * GUST_SPEED, vy: s * GUST_SPEED, age: 0 });
}

function spawnFoe(bearing = random() * Math.PI * 2) {
    const spec = MEADOWS[meadow];
    const foe = {
        kind: spec.foe,
        x: bee.x + Math.cos(bearing) * arriveAt(),
        y: bee.y + Math.sin(bearing) * arriveAt(),
        heading: wrap(bearing + Math.PI),
        wait: 0.5 + random() * spec.gustGap,
        leaving: false,
    };
    foes.push(foe);
    return foe;
}

/** Ahead of the bee: one behind would have drifted off before the bee came round. */
function spawnYoung() {
    const a = bee.heading + (random() - 0.5) * YOUNG_ARC;
    const far = 200 + random() * 120;
    const one = { x: bee.x + Math.cos(a) * far, y: bee.y + Math.sin(a) * far, age: 0 };
    young.push(one);
    return one;
}

// ---------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------

function step(dt) {
    if (state !== 'running') return;
    bee.safe = Math.max(0, bee.safe - dt);
    banner = Math.max(0, banner - dt);
    pollenWait = Math.max(0, pollenWait - dt);

    flyBee(dt);
    if (steer.pollen) throwPollen();
    moveFoes(dt);
    for (const o of [...pollen, ...gusts]) {
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.age += dt;
    }
    for (const y of young) {
        y.y += YOUNG_DRIFT * dt;
        y.age += dt;
    }
    for (const p of puffs) p.age += dt;
    removeIf(pollen, (p) => p.age > POLLEN_LIFE);
    removeIf(gusts, (g) => g.age > GUST_LIFE);
    removeIf(young, (y) => toBee(y) > YOUNG_LOST);
    removeIf(puffs, (p) => p.age > PUFF_TIME);

    bringHome();
    landPollen();
    if (state === 'running' && bee.safe === 0) meetTrouble();
    if (state === 'running') arrivals(dt);
}

function flyBee(dt) {
    const most = TURN * dt;
    let turn = steer.turn * most;
    if (!steer.turn && steer.aim !== null) turn = clamp(turnTo(bee.heading, steer.aim), -most, most);
    bee.heading = wrap(bee.heading + turn);
    bee.x += Math.cos(bee.heading) * BEE_SPEED * dt;
    bee.y += Math.sin(bee.heading) * BEE_SPEED * dt;
}

/** Foes turn towards the bee, but slowly: they overshoot and have to come round again. */
function moveFoes(dt) {
    const spec = MEADOWS[meadow];
    for (const f of foes) {
        const goal = bearingToBee(f) + (f.leaving ? Math.PI : 0);
        f.heading = wrap(f.heading + clamp(turnTo(f.heading, goal), -FOE_TURN * dt, FOE_TURN * dt));
        const speed = f.leaving ? BEE_SPEED * 1.6 : spec.speed;
        f.x += Math.cos(f.heading) * speed * dt;
        f.y += Math.sin(f.heading) * speed * dt;
        f.wait -= dt;
        if (!f.leaving && f.wait <= 0 && toBee(f) < GUST_REACH && inView(f)
            && Math.abs(turnTo(f.heading, bearingToBee(f))) < GUST_AIM) {
            blow(f);
            f.wait = spec.gustGap * (0.7 + random() * 0.6);
        }
    }
    removeIf(foes, (f) => toBee(f) > arriveAt() + (f.leaving ? 0 : FORGET));
}

function bringHome() {
    removeIf(young, (y) => {
        if (toBee(y) >= YOUNG_R + BEE_R) return false;
        score += YOUNG_POINTS;
        brought++;
        puffs.push({ x: y.x, y: y.y, age: 0, text: `+${YOUNG_POINTS}` });
        return true;
    });
}

function landPollen() {
    const { quota } = MEADOWS[meadow];
    removeIf(pollen, (p) => {
        if (driven >= quota) return false;
        const foe = foes.find((f) => !f.leaving && Math.hypot(p.x - f.x, p.y - f.y) < FOE_R + POLLEN_R);
        if (!foe) return false;
        foe.leaving = true;
        score += FOES[foe.kind].points;
        driven++;
        puffs.push({ x: foe.x, y: foe.y, age: 0 });
        return true;
    });
    if (driven >= quota) finishMeadow();
}

function meetTrouble() {
    const gust = gusts.some((g) => toBee(g) < BEE_R + GUST_R);
    const foe = !gust && foes.find((f) => !f.leaving && toBee(f) < BEE_R + FOE_R);
    if (foe) foe.leaving = true;
    if (gust || foe) loseBee();
}

function arrivals(dt) {
    foeTimer -= dt;
    if (foeTimer <= 0 && foes.filter((f) => !f.leaving).length < MEADOWS[meadow].most) {
        spawnFoe();
        foeTimer = FOE_GAP;
    }
    youngTimer -= dt;
    if (youngTimer <= 0 && young.length < MAX_YOUNG && brought + young.length < YOUNG_PER_MEADOW) {
        spawnYoung();
        youngTimer = YOUNG_GAP;
    }
}
