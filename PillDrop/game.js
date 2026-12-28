// Balm in Gilead: the rules. Nothing here draws or touches the page, except
// through updateHud(), showScreen(), showBanner() and the effects in draw.js.

const COLS = 8;
const ROWS = 16;
const COLORS = 3;
const MATCH = 4;
const LIVES = 3;

const BALM_POINTS = 10;
const HURT_POINTS = 100;   // times the length of the chain
const PLACE_POINTS = 1000;
const LIFE_POINTS = 1000;  // for each life left at the very end

// Seconds.
const FIRST_REPEAT = 0.18; // a held key waits this long, then repeats
const NEXT_REPEAT = 0.05;
const CLEAR_TIME = 0.32;
const SETTLE_TIME = 0.045; // for loose balm to fall one row

/**
 * grid[row][col] is null or a cell:
 *   { kind: 'balm', color, pair }   pair is shared by two halves still joined
 *   { kind: 'hurt', color, deep }
 *   { kind: 'stone' }
 */
let grid = emptyGrid();
let pair = null;           // { r, c, orient, colors: [a, b] } while one is falling
let nextColors = [0, 0];
let state = 'idle';        // idle | playing | paused | cleared | lost | over | won
let phase = 'falling';     // while playing: falling | clearing | settling
let clearing = [];         // the cells about to clear, as { r, c }
let chain = 0;
let score = 0;
let lives = LIVES;
let level = 1;             // the place, from 1
let best = loadBest();
let reached = loadReached();
let autoStep = true;       // tests turn the clock off and call step() themselves

let fallTimer = 0;
let phaseTimer = 0;
let pairId = 0;

const placeAt = (n) => PLACES[n - 1];

function emptyGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

// ---------------------------------------------------------------------------
// Chance: seeded, so that a test can replay a game
// ---------------------------------------------------------------------------

let seedState = 1;
function setSeed(n) { seedState = n >>> 0; }

function random() { // mulberry32
    seedState = (seedState + 0x6D2B79F5) >>> 0;
    let t = seedState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randomColor = () => Math.floor(random() * COLORS);

// ---------------------------------------------------------------------------
// Setting out a place
// ---------------------------------------------------------------------------

/** A colour that does not make three in a line with the hurts above and to the left. */
function hurtColor(r, c) {
    const barred = [];
    for (const [dr, dc] of [[0, -1], [-1, 0]]) {
        const near = grid[r + dr]?.[c + dc];
        const far = grid[r + 2 * dr]?.[c + 2 * dc];
        if (near && far && near.color === far.color) barred.push(near.color);
    }
    const allowed = [0, 1, 2].filter((color) => !barred.includes(color)); // two barred at most
    return allowed[Math.floor(random() * allowed.length)];
}

function loadPlace(n) {
    level = n;
    grid = emptyGrid();
    pair = null;
    phase = 'falling';
    clearing = [];
    const { map } = placeAt(n);
    map.forEach((row, i) => {
        const r = ROWS - map.length + i;
        [...row].forEach((ch, c) => {
            if (ch === '#') grid[r][c] = { kind: 'stone' };
            else if (ch !== '.') grid[r][c] = { kind: 'hurt', color: hurtColor(r, c), deep: ch === 'O' };
        });
    });
}

/** For tests: sets out an exact board; see tests/helpers.js for the letters. */
function loadBoard(rows) {
    grid = emptyGrid();
    rows.forEach((row, i) => [...row].forEach((ch, c) => {
        const r = ROWS - rows.length + i;
        if (ch === '#') grid[r][c] = { kind: 'stone' };
        else if ('rby'.includes(ch)) grid[r][c] = { kind: 'balm', color: 'rby'.indexOf(ch), pair: ++pairId };
        else if ('RBY'.includes(ch)) grid[r][c] = { kind: 'hurt', color: 'RBY'.indexOf(ch), deep: false };
        else if ('123'.includes(ch)) grid[r][c] = { kind: 'hurt', color: '123'.indexOf(ch), deep: true };
    }));
    updateHud();
}

function hurtCount() {
    return grid.flat().filter((cell) => cell && cell.kind === 'hurt').length;
}

// ---------------------------------------------------------------------------
// The falling pair
// ---------------------------------------------------------------------------

/**
 * The two halves of a pair, colors[0] first. Lying down it takes up (r, c) and
 * (r, c + 1); standing, (r, c) and (r - 1, c). Each turn is a quarter clockwise.
 */
function pairCells(p = pair) {
    const [a, b] = p.colors;
    const { r, c } = p;
    return [
        [{ r, c, color: a }, { r, c: c + 1, color: b }],
        [{ r: r - 1, c, color: a }, { r, c, color: b }],
        [{ r, c: c + 1, color: a }, { r, c, color: b }],
        [{ r, c, color: a }, { r: r - 1, c, color: b }],
    ][p.orient];
}

function fits(p) {
    return pairCells(p).every(({ r, c }) => r >= 0 && r < ROWS && c >= 0 && c < COLS && !grid[r][c]);
}

const canSteer = () => state === 'playing' && phase === 'falling' && pair !== null;

/** Moves the falling pair if there is room for the change. */
function shift(change) {
    const moved = { ...pair, ...change };
    if (!fits(moved)) return false;
    pair = moved;
    return true;
}

function move(dir) {
    return canSteer() && shift({ c: pair.c + dir });
}

/** Turns a quarter, 1 clockwise or -1, stepping aside or down if there is no room. */
function rotate(dir) {
    if (!canSteer()) return false;
    const orient = (pair.orient + dir + 4) % 4;
    for (const [dr, dc] of [[0, 0], [0, 1], [0, -1], [1, 0]]) {
        if (shift({ orient, r: pair.r + dr, c: pair.c + dc })) return true;
    }
    return shift({ orient: (pair.orient + 2) % 4 }); // a slot one wide: end over end
}

/** Lowers the pair one row, or lands it if it is resting on something. */
function lower() {
    if (!canSteer()) return;
    fallTimer = 0;
    if (!shift({ r: pair.r + 1 })) land();
}

/** Where the halves would come to rest if dropped now. */
function landingCells(p = pair) {
    let low = p;
    while (fits({ ...low, r: low.r + 1 })) low = { ...low, r: low.r + 1 };
    return pairCells(low);
}

function hardDrop() {
    if (!canSteer()) return;
    while (shift({ r: pair.r + 1 })) { /* falls to the bottom */ }
    land();
}

function land() {
    pairId++;
    for (const { r, c, color } of pairCells()) grid[r][c] = { kind: 'balm', color, pair: pairId };
    pair = null;
    keys.down = false; // the next pair waits for a fresh press
    chain = 0;
    resolve();
}

function spawn() {
    pair = { r: 0, c: 3, orient: 0, colors: nextColors };
    nextColors = [randomColor(), randomColor()];
    phase = 'falling';
    fallTimer = 0;
    if (!fits(pair)) {
        pair = null;
        loseLife();
    }
}

// ---------------------------------------------------------------------------
// Matching, clearing and falling
// ---------------------------------------------------------------------------

/** Every cell in a line of four or more alike, across or down, once each. */
function findMatches() {
    const found = new Set();
    const scan = (length, at) => {
        let run = [];
        for (let i = 0; i <= length; i++) {
            const spot = i < length ? at(i) : null;
            const color = spot && grid[spot.r][spot.c]?.color;
            const alike = run.length && spot && color !== undefined
                && color === grid[run[0].r][run[0].c].color;
            if (alike) {
                run.push(spot);
                continue;
            }
            if (run.length >= MATCH) run.forEach(({ r, c }) => found.add(r * COLS + c));
            run = spot && color !== undefined && color !== null ? [spot] : [];
        }
    };
    for (let r = 0; r < ROWS; r++) scan(COLS, (c) => ({ r, c }));
    for (let c = 0; c < COLS; c++) scan(ROWS, (r) => ({ r, c }));
    return [...found].map((i) => ({ r: Math.floor(i / COLS), c: i % COLS }));
}

/** Clears what matches; when nothing does, brings in the next pair. */
function resolve() {
    clearing = findMatches();
    if (clearing.length) {
        chain++;
        phase = 'clearing';
        phaseTimer = CLEAR_TIME;
    } else if (hurtCount() === 0) {
        winPlace();
    } else {
        spawn();
    }
    updateHud();
}

function clearMatches() {
    let points = 0;
    for (const { r, c } of clearing) {
        const cell = grid[r][c];
        const hurt = cell.kind === 'hurt';
        points += hurt ? HURT_POINTS * chain : BALM_POINTS;
        grid[r][c] = hurt && cell.deep ? { ...cell, deep: false } : null;
        sparkle(r, c, cell.color, hurt);
    }
    score += points;
    showPoints(clearing, points, chain);
    clearing = [];
    phase = 'settling';
    phaseTimer = SETTLE_TIME;
    updateHud();
}

/** Lets loose balm fall one row; halves still joined fall together or not at all. */
function settleRow() {
    let moved = false;
    const drop = (r, c) => {
        grid[r + 1][c] = grid[r][c];
        grid[r][c] = null;
        moved = true;
    };
    // From the bottom up, so that whatever is above a falling half can follow it.
    for (let r = ROWS - 2; r >= 0; r--) {
        for (let c = 0; c < COLS; c++) {
            const cell = grid[r][c];
            if (!cell || cell.kind !== 'balm') continue;
            const right = c + 1 < COLS ? grid[r][c + 1] : null;
            if (right && right.kind === 'balm' && right.pair === cell.pair) {
                if (!grid[r + 1][c] && !grid[r + 1][c + 1]) {
                    drop(r, c);
                    drop(r, c + 1);
                }
                c++; // the other half has been dealt with
            } else if (!grid[r + 1][c]) {
                drop(r, c);
            }
        }
    }
    return moved;
}

// ---------------------------------------------------------------------------
// A run
// ---------------------------------------------------------------------------

function startGame(place) {
    score = 0;
    lives = LIVES;
    startPlace(place);
}

function startPlace(place) {
    loadPlace(place);
    nextColors = [randomColor(), randomColor()];
    chain = 0;
    releaseKeys();
    clearEffects();
    state = 'playing';
    spawn();
    hideOverlay();
    showBanner();
    updateHud();
}

function saveBest() {
    // Read again first: another tab may have done better since this one opened.
    best = Math.max(best, loadBest());
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, String(best));
}

function finish(result) {
    state = result;
    releaseKeys();
    saveBest();
    updateHud();
    showScreen(result);
}

function winPlace() {
    score += PLACE_POINTS;
    if (level < PLACES.length) {
        // Kept now, so that closing the page here does not lose it.
        reached = Math.max(reached, loadReached(), level + 1);
        store.set(REACHED_KEY, String(reached));
        finish('cleared');
    } else {
        score += LIFE_POINTS * lives;
        finish('won');
    }
}

function loseLife() {
    lives--;
    finish(lives > 0 ? 'lost' : 'over');
}

function togglePause() {
    if (state === 'playing') {
        state = 'paused';
        releaseKeys();
        showScreen('paused');
    } else if (state === 'paused') {
        state = 'playing';
        hideOverlay();
    }
}

// ---------------------------------------------------------------------------
// Held keys and the clock
// ---------------------------------------------------------------------------

const keys = { dir: 0, dirTimer: 0, down: false, downTimer: 0 };

function pressDir(dir) {
    keys.dir = dir;
    keys.dirTimer = FIRST_REPEAT;
    move(dir);
}

function pressDown() {
    keys.down = true;
    keys.downTimer = FIRST_REPEAT;
    lower();
}

function releaseKeys() {
    keys.dir = 0;
    keys.down = false;
}

/** Moves the game on by dt seconds, however often it is called. */
function step(dt) {
    if (state !== 'playing') return;
    if (phase === 'falling') {
        if (keys.dir) {
            keys.dirTimer -= dt;
            while (keys.dirTimer <= 0) {
                keys.dirTimer += NEXT_REPEAT;
                move(keys.dir);
            }
        }
        if (keys.down) {
            keys.downTimer -= dt;
            while (keys.down && keys.downTimer <= 0) {
                keys.downTimer += NEXT_REPEAT;
                lower();
            }
        }
        if (phase !== 'falling' || state !== 'playing') return;
        fallTimer += dt;
        const { fall } = placeAt(level);
        if (fallTimer >= fall) {
            const over = fallTimer - fall;
            lower();
            fallTimer = over;
        }
        return;
    }
    phaseTimer -= dt;
    if (phaseTimer > 0) return;
    if (phase === 'clearing') clearMatches();
    else if (settleRow()) phaseTimer += SETTLE_TIME;
    else resolve();
}
