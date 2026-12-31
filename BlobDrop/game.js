// Dew of Hermon: the rules. Nothing here draws or touches the page, except
// through updateHud(), showScreen(), hideOverlay(), showBanner() and the
// effects in draw.js.

const COLS = 6;
const ROWS = 12;
const COLORS = 4;
const GROUND = 5;          // in the grid, dry ground; 1 to 4 are drops and 0 is empty
const JOIN = 4;            // this many alike and touching are gathered
const LIVES = 3;
const SPAWN_COL = 2;

const POINTS = 10;         // for each drop or patch of ground, times the chain
const PLACE_POINTS = 250;
const LIFE_POINTS = 1000;  // for each life left at the very end

// Seconds.
const FIRST_REPEAT = 0.18; // a held key waits this long, then repeats
const NEXT_REPEAT = 0.05;
const GATHER_TIME = 0.34;
const SETTLE_TIME = 0.04;  // for a loose drop to fall one row

let grid = emptyGrid();    // grid[row][col], row 0 at the top
let pair = null;           // { r, c, orient, colors: [a, b] } while one is falling
let nextColors = [1, 1];
let state = 'idle';        // idle | playing | paused | cleared | lost | over | won
let phase = 'falling';     // while playing: falling | settling | gathering
let gathering = [];        // the cells about to go, as { r, c }
let chain = 0;             // steps in the chain now under way
let chainCells = 0;        // cells gone in it so far
let score = 0;
let gathered = 0;          // drops gathered in this place
let lives = LIVES;
let level = 1;             // the place, from 1
let firstPlace = 1;        // where this run began
let best = loadBest();
let reached = loadReached();
let autoStep = true;       // tests turn the clock off and call step() themselves

let fallTimer = 0;
let phaseTimer = 0;

const placeAt = (n) => PLACES[n - 1];

function emptyGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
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
const randomColors = () => [0, 1].map(() => 1 + Math.floor(random() * COLORS));

// ---------------------------------------------------------------------------
// Setting out the board
// ---------------------------------------------------------------------------

/** Sets out bottom-aligned rows of text: r y g b are drops, # dry ground, . empty. */
function loadBoard(rows) {
    grid = emptyGrid();
    rows.forEach((row, i) => [...row].forEach((ch, c) => {
        grid[ROWS - rows.length + i][c] = '.rygb#'.indexOf(ch);
    }));
}

function loadPlace(n) {
    level = n;
    gathered = 0;
    pair = null;
    phase = 'falling';
    gathering = [];
    loadBoard(placeAt(n).ground);
}

const dewLeft = () => Math.max(0, placeAt(level).goal - gathered);

// ---------------------------------------------------------------------------
// The falling pair
// ---------------------------------------------------------------------------

// Where the second drop lies from the first: above, right, below, left.
const AROUND = [[-1, 0], [0, 1], [1, 0], [0, -1]];

/** The two drops of a pair; it turns about the first, which is at (r, c). */
function pairCells(p = pair) {
    const [dr, dc] = AROUND[p.orient];
    return [
        { r: p.r, c: p.c, color: p.colors[0] },
        { r: p.r + dr, c: p.c + dc, color: p.colors[1] },
    ];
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

/**
 * Turns a quarter, 1 clockwise or -1, stepping aside, up or down if there is no
 * room. In a slot one column wide the two drops change places instead.
 */
function rotate(dir) {
    if (!canSteer()) return false;
    const orient = (pair.orient + dir + 4) % 4;
    const standing = [0, 2].includes(pair.orient);
    for (const [dr, dc] of standing ? [[0, 0], [0, -1], [0, 1]] : [[0, 0], [-1, 0], [1, 0]]) {
        if (shift({ orient, r: pair.r + dr, c: pair.c + dc })) return true;
    }
    const [, { r, c }] = pairCells();
    return shift({ orient: (pair.orient + 2) % 4, r, c });
}

/** Lowers the pair one row, or lands it if it is resting on something. */
function lower() {
    if (!canSteer()) return;
    fallTimer = 0;
    if (!shift({ r: pair.r + 1 })) land();
}

/** Where each drop would come to rest if the pair were dropped now. */
function landingCells(p = pair) {
    const cells = pairCells(p);
    return cells.map((cell, i) => {
        let { r } = cell;
        while (r + 1 < ROWS && !grid[r + 1][cell.c]) r++;
        const other = cells[1 - i];
        if (other.c === cell.c && other.r > cell.r) r--; // the lower one gets there first
        return { ...cell, r };
    });
}

function hardDrop() {
    if (!canSteer()) return;
    while (shift({ r: pair.r + 1 })) { /* falls to the bottom */ }
    land();
}

function land() {
    for (const { r, c, color } of pairCells()) grid[r][c] = color;
    pair = null;
    keys.down = false; // the next pair waits for a fresh press
    chain = 0;
    chainCells = 0;
    phase = 'settling';
    phaseTimer = 0;
}

function spawn() {
    pair = { r: 1, c: SPAWN_COL, orient: 0, colors: nextColors };
    nextColors = randomColors();
    phase = 'falling';
    fallTimer = 0;
    if (!fits(pair)) {
        pair = null;
        loseLife();
    }
}

// ---------------------------------------------------------------------------
// Gathering and falling
// ---------------------------------------------------------------------------

/** The cells above, right, below and left of one, where they are on the board. */
function neighbours({ r, c }) {
    return AROUND.map(([dr, dc]) => ({ r: r + dr, c: c + dc }))
        .filter((n) => n.r >= 0 && n.r < ROWS && n.c >= 0 && n.c < COLS);
}

/** Every group of four or more alike that touch side to side, as lists of { r, c }. */
function findGroups(g) {
    const seen = new Set();
    const groups = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const color = g[r][c];
            if (!color || color === GROUND || seen.has(r * COLS + c)) continue;
            const group = [{ r, c }];
            seen.add(r * COLS + c);
            for (const cell of group) { // grows as it goes
                for (const n of neighbours(cell)) {
                    if (g[n.r][n.c] !== color || seen.has(n.r * COLS + n.c)) continue;
                    seen.add(n.r * COLS + n.c);
                    group.push(n);
                }
            }
            if (group.length >= JOIN) groups.push(group);
        }
    }
    return groups;
}

/** The dry ground touching any of these cells, each patch once. */
function groundBeside(cells) {
    const found = new Map();
    for (const n of cells.flatMap(neighbours)) {
        if (grid[n.r][n.c] === GROUND) found.set(n.r * COLS + n.c, n);
    }
    return [...found.values()];
}

/** With everything at rest: gathers what is joined, or ends the turn. */
function resolve() {
    const drops = findGroups(grid).flat();
    if (drops.length) {
        chain++;
        gathering = [...drops, ...groundBeside(drops)];
        phase = 'gathering';
        phaseTimer = GATHER_TIME;
    } else if (dewLeft() === 0) {
        winPlace();
    } else {
        spawn();
    }
}

function clearGathered() {
    // A chain is worth all its cells times its length, so each step also
    // raises what the steps before it were worth.
    const before = chainCells * POINTS * (chain - 1);
    chainCells += gathering.length;
    const points = chainCells * POINTS * chain - before;
    for (const { r, c } of gathering) {
        if (grid[r][c] !== GROUND) gathered++;
        sparkle(r, c, grid[r][c]);
        grid[r][c] = 0;
    }
    score += points;
    showPoints(gathering, points, chain);
    gathering = [];
    phase = 'settling';
    phaseTimer = SETTLE_TIME;
    updateHud();
}

/** Lets everything with a gap beneath it fall one row. Returns whether anything did. */
function settleRow() {
    let moved = false;
    // From the bottom up, so that whatever is above a falling drop can follow it.
    for (let r = ROWS - 2; r >= 0; r--) {
        for (let c = 0; c < COLS; c++) {
            if (!grid[r][c] || grid[r + 1][c]) continue;
            grid[r + 1][c] = grid[r][c];
            grid[r][c] = 0;
            moved = true;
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
    firstPlace = place;
    startPlace(place);
}

function startPlace(place) {
    loadPlace(place);
    nextColors = randomColors();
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

/** Runs the keys held down for dt seconds. */
function repeatKeys(dt) {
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
}

/** Moves the game on by dt seconds, however often it is called. */
function step(dt) {
    if (state !== 'playing') return;
    if (phase === 'falling') {
        repeatKeys(dt);
        if (!canSteer()) return; // a held Down has landed it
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
    if (phase === 'gathering') clearGathered();
    else if (settleRow()) phaseTimer += SETTLE_TIME;
    else resolve();
}
