// Threefold Cord: the rules. works.js holds the works and their tracks, scores.js what
// the browser remembers, draw.js the picture, and ui.js the menus and input.
//
// These are classic scripts, so the Playwright tests can reach every name here.
// All motion is per second and goes through step(dt), so a test can play the
// game without waiting for the clock.

const R = 13;                // the radius of a ball of yarn
const D = R * 2;             // how far apart they are held along the track
const THROW_SPEED = 520;
const CATCH_SPEED = 300;     // the yarn behind a gap closes it at this speed
const HURRY_SPEED = 130;     // a line cut short comes on again at this one
const MUZZLE = 22;           // how far from the middle a thrown ball starts
const RELOAD = 0.25;
const OPENING_BALLS = 14;    // on the track when a work begins
const OPENING = (OPENING_BALLS - 1) * D;

const CORD = 3;              // this many alike make a cord
const BALL_POINTS = 10;
const WORK_POINTS = 100;     // times the number of the work
const LIFE_POINTS = 500;     // for each life left at the very end
const GOLD_REST = 3;         // seconds the line rests for a cord with gold thread
const DAY = 150;             // seconds in one work before the line starts to quicken
const DUSK_RATE = 0.01;      // and by how much a second

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;
const FALL_TIME = 1.8;       // seconds the line rolls into the basket after a life is lost
const FALL_SPEED = 700;

const TURN_SLOW = 0.4;       // radians a second as an arrow key goes down,
const TURN_FAST = 3.4;       // and once it has been held
const TURN_RISE = 6;         // how fast one becomes the other

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
let random = Math.random; // the tests put a seeded one here
const pickFrom = (list) => list[Math.floor(random() * list.length)];

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle'; // idle, running, paused, cleared or over
let won = false;
let score = 0;
let lives = START_LIVES;
let level = 1;
let best = loadBest();
let reached = loadReached();

let track = [];              // points one unit apart: see buildTrack()
let LEN = 0;                 // its length; the basket is there
let scoreBrought = 0;        // the score this work began with
let spent = 0;               // seconds in this work
let restFor = 0;             // seconds the line still rests
let fallFor = 0;             // seconds it still rolls into the basket
let reload = 0;              // seconds until the next throw

const line = [];             // { color, dist, gold, loose }, the leader first
const queue = [];            // { color, gold }, still to come on
const shots = [];            // { x, y, vx, vy, color }
const effects = [];          // things only to look at: { kind, x, y, age, life, ... }
const spindle = { angle: -Math.PI / 2, turning: 0, now: 0, next: 0 };
const keys = { left: false, right: false };

const work = () => WORKS[level - 1];
const yarnLeft = () => line.length + queue.length;

const pathPoint = (d) => track[clamp(Math.round(d), 0, LEN)];

/** The way forward along the track at distance `d`, as a unit vector. */
function pathDir(d) {
    const a = pathPoint(d - 4);
    const b = pathPoint(d + 4);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function loadWork(n) {
    level = clamp(n, 1, WORKS.length);
    track = buildTrack(work().track);
    LEN = track.length - 1;
    line.length = shots.length = effects.length = 0;
    queue.splice(0, queue.length, ...deal());
    for (let i = 0; i < OPENING_BALLS; i++) {
        line.push({ ...queue.shift(), dist: OPENING - i * D, loose: 0 });
    }
    scoreBrought = score;
    spent = restFor = fallFor = reload = 0;
    spindle.now = pickColor();
    spindle.next = pickColor();
}

/** The yarn of a work: every colour, and never three alike together. */
function deal() {
    const { count, colors, gold } = work();
    const all = [];
    for (let i = 0; i < count; i++) {
        const allowed = [...Array(colors).keys()].filter((c) => (i < colors
            ? !all.some((b) => b.color === c) // the first few are one of each
            : all[i - 1].color !== c || all[i - 2].color !== c));
        all.push({ color: pickFrom(allowed), gold: false });
    }
    // Spread through the line, one in each equal part of it.
    for (let i = 0; i < gold; i++) all[Math.floor(((i + random()) * count) / gold)].gold = true;
    return all;
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    enterWork(n);
}

function enterWork(n) {
    loadWork(n);
    state = 'running';
    updateHud();
    hideOverlay();
}

function nextWork() {
    if (state === 'cleared') enterWork(level + 1);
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

function keepBest() {
    best = Math.max(best, loadBest(), score); // another tab may have saved a better one
    store.set(BEST_KEY, best);
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function clearWork() {
    score += WORK_POINTS * level;
    if (level === WORKS.length) {
        score += LIFE_POINTS * lives;
        won = true;
        endGame();
        return;
    }
    reached = Math.max(reached, loadReached(), level + 1);
    store.set(REACHED_KEY, reached);
    if (level % EXTRA_LIFE_EVERY === 0) lives = Math.min(MAX_LIVES, lives + 1);
    state = 'cleared';
    keepBest();
    updateHud();
    showScreen('cleared');
}

/** The leader is in the basket: the rest rolls in after it, and then the work begins again. */
function loseLife() {
    lives -= 1;
    fallFor = FALL_TIME;
    shots.length = 0;
}

function rollAway(dt) {
    for (const b of line) b.dist += FALL_SPEED * dt;
    while (line.length && line[0].dist >= LEN) line.shift();
    fallFor -= dt;
    if (fallFor > 0) return;
    if (lives <= 0) {
        endGame();
        return;
    }
    score = scoreBrought; // so failing cannot be used to collect points
    loadWork(level);
}

// ---------------------------------------------------------------------------
// The spindle
// ---------------------------------------------------------------------------

/** A colour still in play, or any of the work's if there is none. */
function pickColor() {
    const inPlay = [...new Set([...line, ...queue].map((b) => b.color))];
    return pickFrom(inPlay.length ? inPlay : [...Array(work().colors).keys()]);
}

/** Changes loaded yarn whose colour has gone from the work. */
function changeDeadYarn() {
    if (!yarnLeft()) return;
    const inPlay = new Set([...line, ...queue].map((b) => b.color));
    if (!inPlay.has(spindle.now)) spindle.now = pickColor();
    if (!inPlay.has(spindle.next)) spindle.next = pickColor();
}

function aimAt(x, y) {
    if (x !== CENTER.x || y !== CENTER.y) spindle.angle = Math.atan2(y - CENTER.y, x - CENTER.x);
}

function throwYarn() {
    if (state !== 'running' || fallFor > 0 || reload > 0) return false;
    const [cos, sin] = [Math.cos(spindle.angle), Math.sin(spindle.angle)];
    shots.push({
        x: CENTER.x + cos * MUZZLE,
        y: CENTER.y + sin * MUZZLE,
        vx: cos * THROW_SPEED,
        vy: sin * THROW_SPEED,
        color: spindle.now,
    });
    spindle.now = spindle.next;
    spindle.next = pickColor();
    reload = RELOAD;
    return true;
}

function swapYarn() {
    if (state !== 'running') return;
    [spindle.now, spindle.next] = [spindle.next, spindle.now];
}

/** Turning by keys starts slowly, for small corrections, and gathers speed. */
function turnSpindle(dt) {
    const way = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (!way) {
        spindle.turning = 0;
        return;
    }
    spindle.turning = Math.min(TURN_FAST, Math.max(TURN_SLOW, spindle.turning) + TURN_RISE * dt);
    spindle.angle += way * spindle.turning * dt;
}

/** Whether a ball can be seen on the track, and so be hit. */
const onTrack = (b) => b.dist >= 0 && onBoard(pathPoint(b.dist));
const onBoard = ({ x, y }) => x > -R && x < VIEW_W + R && y > -R && y < VIEW_H + R;

/** Where a throw at this angle would meet the line if it stood still. `hit` is -1 for nowhere. */
function castRay(angle) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    let far = Infinity;
    let hit = -1;
    line.forEach((b, i) => {
        if (!onTrack(b)) return;
        const p = pathPoint(b.dist);
        const along = (p.x - CENTER.x) * cos + (p.y - CENTER.y) * sin;
        const aside = (p.x - CENTER.x) * sin - (p.y - CENTER.y) * cos;
        if (along < 0 || Math.abs(aside) >= D) return;
        const reach = along - Math.sqrt(D * D - aside * aside);
        if (reach < far) [far, hit] = [reach, i];
    });
    if (hit < 0) far = VIEW_W;
    return { x: CENTER.x + cos * far, y: CENTER.y + sin * far, far, hit };
}

// ---------------------------------------------------------------------------
// The line
// ---------------------------------------------------------------------------

/** Whether the balls at `i` and `i + 1` touch. */
const touches = (i) => line[i].dist - line[i + 1].dist < D + 0.5;

function crawlSpeed() {
    if (restFor > 0) return 0;
    if (line[0].dist < OPENING) return HURRY_SPEED;
    return work().speed * (1 + Math.max(0, spent - DAY) * DUSK_RATE);
}

/**
 * The leader crawls. Each other ball is held just behind the one ahead or, across a
 * gap, catches up. Loose yarn that catches up on its own colour may make a cord.
 */
function advanceLine(dt) {
    if (!line.length) return;
    line[0].dist += crawlSpeed() * dt;
    line[0].loose = 0; // nothing ahead to meet
    for (let i = 1; i < line.length; i++) {
        line[i].dist = Math.min(line[i - 1].dist - D, line[i].dist + CATCH_SPEED * dt);
    }
    // Only now is every ball in its place, and a run can be counted.
    for (let i = 1; i < line.length; i++) {
        const b = line[i];
        if (!b.loose || !touches(i - 1)) continue;
        const chain = b.loose + 1;
        b.loose = 0;
        if (b.color === line[i - 1].color && twistAt(i, chain)) return; // any others next step
    }
}

function feedLine() {
    while (queue.length && (!line.length || line[line.length - 1].dist >= D)) {
        const dist = line.length ? line[line.length - 1].dist - D : 0;
        line.push({ ...queue.shift(), dist, loose: 0 });
    }
}

function pushBack() {
    for (let i = 1; i < line.length; i++) {
        line[i].dist = Math.min(line[i].dist, line[i - 1].dist - D);
    }
}

/** Sets a flying ball into the line if it touches it. Says whether it did. */
function joinLine(shot) {
    let hit = -1;
    let near = D;
    line.forEach((b, i) => {
        if (!onTrack(b)) return;
        const p = pathPoint(b.dist);
        const away = Math.hypot(p.x - shot.x, p.y - shot.y);
        if (away <= near) [near, hit] = [away, i];
    });
    if (hit < 0) return false;

    const { dist, loose } = line[hit];
    const p = pathPoint(dist);
    const dir = pathDir(dist);
    const ahead = (shot.x - p.x) * dir.x + (shot.y - p.y) * dir.y > 0;
    const ball = { color: shot.color, dist: dist - D, gold: false, loose: 0 };
    let at = hit + 1;
    if (ahead) {
        at = hit;
        // As far forward as there is room, but never into the basket.
        const room = hit === 0 ? LEN - 1 : line[hit - 1].dist - D;
        ball.dist = Math.max(dist, Math.min(dist + D, room));
        ball.loose = loose; // on the front of a closing part, it carries the chain on
        line[hit].loose = 0;
    }
    line.splice(at, 0, ball);
    pushBack();
    twistAt(at, 1);
    return true;
}

/** Twists the run of one colour that touches ball `at` into a cord, if it is long enough. */
function twistAt(at, chain) {
    const { color } = line[at];
    let first = at;
    let last = at;
    while (first > 0 && line[first - 1].color === color && touches(first - 1)) first -= 1;
    while (last < line.length - 1 && line[last + 1].color === color && touches(last)) last += 1;
    if (last - first + 1 < CORD) return false;

    const cord = line.splice(first, last - first + 1);
    if (first > 0 && first < line.length) line[first].loose = Math.max(chain, line[first].loose);
    const gold = cord.some((b) => b.gold);
    if (gold) restFor = GOLD_REST;
    const points = cord.length * BALL_POINTS * chain * (gold ? 2 : 1);
    score += points;
    showCord(cord, points, chain, gold);
    changeDeadYarn();
    return true;
}

function showCord(cord, points, chain, gold) {
    const at = cord.map((b) => pathPoint(b.dist));
    const middle = at[Math.floor(at.length / 2)];
    effects.push({ kind: 'cord', color: cord[0].color, points: at, age: 0, life: 0.6 });
    effects.push({ kind: 'text', text: `+${points}${chain > 1 ? ` ×${chain}` : ''}`, gold, x: middle.x, y: middle.y, age: 0, life: 1.1 });
}

function moveShots(dt) {
    drop(shots, (shot) => {
        // In short hops, so a quick ball cannot pass through the line.
        const hops = Math.max(1, Math.ceil((THROW_SPEED * dt) / (R / 2)));
        for (let i = 0; i < hops; i++) {
            shot.x += (shot.vx * dt) / hops;
            shot.y += (shot.vy * dt) / hops;
            if (joinLine(shot)) return true;
        }
        return !onBoard(shot);
    });
}

/** Takes out of a list, in place, everything that `gone` says yes to. */
function drop(list, gone) {
    for (let i = list.length - 1; i >= 0; i--) if (gone(list[i])) list.splice(i, 1);
}

// ---------------------------------------------------------------------------
// A step
// ---------------------------------------------------------------------------

function updateEffects(dt) {
    for (const e of effects) e.age += dt;
    drop(effects, (e) => e.age >= e.life);
}

/** The clocks of a work: the day, the rest after gold thread, and the next throw. */
function passTime(dt) {
    const dusk = spent < DAY && spent + dt >= DAY;
    spent += dt;
    restFor = Math.max(0, restFor - dt);
    reload = Math.max(0, reload - dt);
    if (dusk) effects.push({ kind: 'text', text: 'The day wears on', x: CENTER.x, y: CENTER.y - 40, age: 0, life: 3 });
}

function step(dt) {
    dt = Math.min(dt, 0.05); // a long gap must not carry anything through anything
    if (state !== 'paused') updateEffects(dt); // the last cord fades behind the card
    if (state !== 'running') return;

    if (fallFor > 0) {
        rollAway(dt);
    } else {
        turnSpindle(dt);
        advanceLine(dt);
        feedLine();
        moveShots(dt); // after the line, so a throw can save it at the last moment
        passTime(dt);
        if (line.length && line[0].dist >= LEN) loseLife();
        // A ball still in the air may yet land.
        else if (!yarnLeft() && !shots.length) clearWork();
    }
    updateHud();
}

loadWork(level);
