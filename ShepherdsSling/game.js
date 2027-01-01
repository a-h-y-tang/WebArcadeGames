// Shepherd's Sling: the rules. folds.js holds the folds, scores.js what the browser
// remembers, draw.js the picture, and ui.js the menus and input.
//
// These are classic scripts, so the Playwright tests can reach every name here.
// All motion is per second and goes through step(dt), so a test can play the
// game without waiting for the clock. Everything is placed by its middle.

const VIEW_W = 640;
const VIEW_H = 480;

const BASKET_X = 598;
const BASKET_W = 44;
const BASKET_H = 48;
const BASKET_TOP = 72;
const BASKET_BOTTOM = 408;
const BASKET_SPEED = 185;
const FOLD_X = BASKET_X - BASKET_W / 2; // a beast that gets this far is at the fold

const STONE_W = 26;
const STONE_H = 4;
const STONE_SPEED = 460;
const MAX_STONES = 3;
const SLING_AGAIN = 0.3;     // seconds between stones while the key is held

const KINDS = {
    wolf: { w: 36, h: 58, balloons: 1, pace: 1, points: 100, throws: true }, // points for each balloon
    bear: { w: 44, h: 62, balloons: 2, pace: 0.75, points: 100, throws: true },
    lion: { w: 42, h: 58, balloons: 1, pace: 1.5, points: 200, throws: false },
};
const HIGHEST = 80;          // the heights beasts come in at
const LOWEST = 396;
const SWAY_RATE = 1.3;       // radians a second
const FIRST_BEAST = 1.4;     // seconds before a fold's first beast

const ROCK_R = 7;
const ROCK_SPEED = 235;
const THROW_FROM = 90;       // no rocks from beasts further left, half off the board,
const THROW_UNTIL = 380;     // nor from further right, too near to dodge

const BOULDER_W = 46;
const BOULDER_H = 24;
const BOULDER_SWEEP = 74;    // it clears a wider path than it looks
const BOULDER_Y = 236;
const BOULDER_DRIFT = 52;
const BOULDER_FALL = 260;

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;
const HURT_TIME = 1.3;

const ROCK_POINTS = 25;
const SWEEP_POINTS = 200;
const FOLD_POINTS = 500;
const UNHURT_POINTS = 500;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
let random = Math.random; // the tests put a seeded one here
const between = (lo, hi) => lo + random() * (hi - lo);

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle'; // idle, playing, paused, cleared or over
let won = false;
let score = 0;
let lives = START_LIVES;
let level = 1;
let best = loadBest();
let reached = loadReached();

let toCome = 0;              // beasts of this fold not yet in sight
let order = [];              // the kinds of all its beasts, shuffled; the last comes first
let nextIn = 0;              // seconds until the next
let hurtFor = 0;             // seconds of the pause left after losing a life
let hurtBy = '';             // 'rock' or 'fold'
let unhurt = true;           // no life lost in this fold
let slingIn = 0;             // seconds until a held key slings again
let boulderSent = false;
let clock = 0;               // seconds of play, for the picture

const basket = { x: BASKET_X, y: 240 };
const beasts = [];           // { kind, x, y, level, w, h, speed, balloons, throwIn, age }
const stones = [];           // { x, y }
const rocks = [];            // { x, y }
const effects = [];          // things only to look at: { kind, x, y, age, life, ... }
let boulder = null;          // { x, y, falling }
const keys = { up: false, down: false, sling: false };
let aim = null;              // the height a mouse or finger asks for

const fold = () => FOLDS[level - 1];
const beastsLeft = () => toCome + beasts.length;

/** Whether two boxes, given by their middles, touch. */
const touching = (a, aw, ah, b, bw, bh) => Math.abs(a.x - b.x) * 2 < aw + bw && Math.abs(a.y - b.y) * 2 < ah + bh;

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function emptySky() {
    beasts.length = stones.length = rocks.length = 0;
    boulder = null;
}

function loadFold(n) {
    level = clamp(n, 1, FOLDS.length);
    emptySky();
    effects.length = 0;
    toCome = fold().count;
    order = deal();
    nextIn = FIRST_BEAST;
    hurtFor = slingIn = 0;
    unhurt = true;
    boulderSent = false;
    basket.y = VIEW_H / 2;
    aim = null;
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    enterFold(n);
}

function enterFold(n) {
    loadFold(n);
    state = 'playing';
    updateHud();
    hideOverlay();
}

function nextFold() {
    if (state === 'cleared') enterFold(level + 1);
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

function clearFold() {
    score += FOLD_POINTS + (unhurt ? UNHURT_POINTS : 0);
    if (level === FOLDS.length) {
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

/** A life gone. The beasts in the sky count as gone too, so a fold can always be finished. */
function loseLife(by) {
    emptySky();
    unhurt = false;
    hurtBy = by;
    lives -= 1;
    if (lives <= 0) endGame();
    else hurtFor = HURT_TIME;
}

/** Points gained, floating up from where they were. */
function award(points, x, y) {
    score += points;
    effects.push({ kind: 'text', text: `+${points}`, x, y, age: 0, life: 1 });
}

// ---------------------------------------------------------------------------
// The basket and the sling
// ---------------------------------------------------------------------------

function sling() {
    if (state !== 'playing' || hurtFor > 0 || stones.length >= MAX_STONES) return false;
    stones.push({ x: FOLD_X - STONE_W / 2, y: basket.y });
    slingIn = SLING_AGAIN;
    return true;
}

function moveBasket(dt) {
    const reach = BASKET_SPEED * dt;
    let by = 0;
    if (keys.up || keys.down) {
        aim = null;
        by = ((keys.down ? 1 : 0) - (keys.up ? 1 : 0)) * reach;
    } else if (aim !== null) {
        by = clamp(aim - basket.y, -reach, reach);
    }
    basket.y = clamp(basket.y + by, BASKET_TOP, BASKET_BOTTOM);
}

// ---------------------------------------------------------------------------
// Beasts, rocks and the boulder
// ---------------------------------------------------------------------------

function addBeast(kind, x, y) {
    const { w, h, pace, balloons } = KINDS[kind];
    const beast = { kind, x, y, level: y, w, h, balloons, speed: fold().speed * pace, throwIn: between(...fold().throws), age: 0 };
    beasts.push(beast);
    return beast;
}

const addRock = (x, y) => rocks.push({ x, y });

/** The fold's exact share of each kind, in a new order each time. */
function deal() {
    const { count, bears, lions } = fold();
    const some = (kind, share) => Array(Math.round(count * share)).fill(kind);
    const special = [...some('bear', bears), ...some('lion', lions)];
    const all = [...special, ...Array(count - special.length).fill('wolf')];
    for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [all[i], all[j]] = [all[j], all[i]];
    }
    return all;
}

function bringBeasts(dt) {
    if (toCome > 0) {
        nextIn -= dt;
        if (nextIn <= 0) {
            const { sway, every } = fold();
            toCome -= 1;
            const kind = order[toCome];
            addBeast(kind, -KINDS[kind].w, between(HIGHEST + sway, LOWEST - sway));
            nextIn = every * between(0.8, 1.2);
        }
    }
    if (!boulderSent && toCome <= fold().count / 2) {
        boulderSent = true;
        boulder = { x: -BOULDER_W, y: BOULDER_Y, falling: false };
    }
}

function moveBeasts(dt) {
    const { sway, throws } = fold();
    for (const b of beasts) {
        b.age += dt;
        b.x += b.speed * dt;
        b.y = b.level + sway * Math.sin(b.age * SWAY_RATE);
        if (!KINDS[b.kind].throws || b.x < THROW_FROM || b.x > THROW_UNTIL) continue;
        b.throwIn -= dt;
        if (b.throwIn <= 0) {
            b.throwIn = between(...throws);
            addRock(b.x + b.w / 2, b.y + 12);
        }
    }
}

function moveRocks(dt) {
    for (const r of rocks) r.x += ROCK_SPEED * dt;
    drop(rocks, (r) => r.x - ROCK_R > VIEW_W);
}

/** Takes out of a list, in place, everything that `gone` says yes to. */
function drop(list, gone) {
    for (let i = list.length - 1; i >= 0; i--) if (gone(list[i])) list.splice(i, 1);
}

/** A beast without its balloons: it drops to the grass and runs home. */
function sendHome(b, points) {
    award(points, b.x, b.y);
    beasts.splice(beasts.indexOf(b), 1);
    effects.push({ kind: 'home', beast: b.kind, x: b.x, y: b.y, age: 0, life: 2.4 });
}

function moveBoulder(dt) {
    if (!boulder) return;
    if (!boulder.falling) {
        boulder.x += BOULDER_DRIFT * dt;
        if (boulder.x - BOULDER_W / 2 > VIEW_W) boulder = null;
        return;
    }
    boulder.y += BOULDER_FALL * dt;
    for (const b of [...beasts]) {
        if (touching(b, b.w, b.h, boulder, BOULDER_SWEEP, BOULDER_H)) sendHome(b, SWEEP_POINTS);
    }
    if (boulder.y - BOULDER_H / 2 > VIEW_H) boulder = null;
}

// ---------------------------------------------------------------------------
// What a stone reaches
// ---------------------------------------------------------------------------

function hitBeast(b) {
    const { points } = KINDS[b.kind];
    b.balloons -= 1;
    effects.push({ kind: 'pop', x: b.x, y: b.y - b.h / 2 + 15, age: 0, life: 0.35 });
    if (b.balloons > 0) award(points, b.x, b.y);
    else sendHome(b, points);
}

function hitRock(r) {
    rocks.splice(rocks.indexOf(r), 1);
    award(ROCK_POINTS, r.x, r.y);
}

/** What this stone touches, nearest to the basket first. */
function reachedBy(stone) {
    const near = (o, w, h) => touching(o, w, h, stone, STONE_W, STONE_H);
    const found = [
        ...beasts.filter((b) => b.x + b.w / 2 > 0 && near(b, b.w, b.h)).map((b) => ({ x: b.x, hit: () => hitBeast(b) })),
        ...rocks.filter((r) => near(r, ROCK_R * 2, ROCK_R * 2)).map((r) => ({ x: r.x, hit: () => hitRock(r) })),
    ];
    if (boulder && !boulder.falling && near(boulder, BOULDER_W, BOULDER_H)) {
        found.push({ x: boulder.x, hit: () => { boulder.falling = true; } });
    }
    return found.sort((a, b) => b.x - a.x)[0];
}

function moveStones(dt) {
    drop(stones, (stone) => {
        stone.x -= STONE_SPEED * dt;
        const first = reachedBy(stone);
        if (first) first.hit();
        return Boolean(first) || stone.x + STONE_W / 2 < 0;
    });
}

// ---------------------------------------------------------------------------
// A step
// ---------------------------------------------------------------------------

function updateEffects(dt) {
    for (const e of effects) e.age += dt;
    drop(effects, (e) => e.age >= e.life);
}

function mishap() {
    if (rocks.some((r) => touching(r, ROCK_R * 2, ROCK_R * 2, basket, BASKET_W, BASKET_H))) return 'rock';
    return beasts.some((b) => b.x + b.w / 2 >= FOLD_X) ? 'fold' : '';
}

function step(dt) {
    dt = Math.min(dt, 0.05); // a long gap must not carry anything through anything
    if (state !== 'paused') updateEffects(dt); // the last beast lands behind the card
    if (state !== 'playing') return;
    clock += dt;

    if (hurtFor > 0) {
        hurtFor -= dt;
        if (hurtFor <= 0) basket.y = VIEW_H / 2;
        return;
    }

    moveBasket(dt);
    slingIn -= dt;
    if (keys.sling && slingIn <= 0) sling();
    bringBeasts(dt);
    moveBeasts(dt);
    moveRocks(dt);
    moveBoulder(dt);
    moveStones(dt); // last, so a stone can save the fold at the last moment

    const by = mishap();
    if (by) loseLife(by);
    else if (beastsLeft() === 0) clearFold();
    updateHud();
}

loadFold(level);
