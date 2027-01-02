// Clefts of the Rock: the rules. All state is here, and only `step(dt)` and
// `moveHand()` move the game on.
//
// The rock is a grid of clefts. Each hand holds one, and each press moves one hand
// one cleft. The hands are never more than a row apart, so the only way up is to
// take turns. Calls showScreen, hideOverlay, updateHud and say in ui.js.

// --- The rock ---------------------------------------------------------------
const COLS = 7;
const ROWS_FIRST = 20;            // rows up to the first summit
const ROWS_MORE = 5;              // and how many more each mountain has

// --- The view, in rows ------------------------------------------------------
const VIEW_ROWS = 22 / 3;         // rows of rock above the ground strip
const CAM_LAG = 2;                // rows kept in view below the climber
const CAM_SPEED = 6;              // how fast the view catches up
const SKY_ROWS = 1;               // room above the summit

// --- Clefts that come loose -------------------------------------------------
const LOOSE_WARNING = 0.7;        // seconds from the first pebble until it is filled
const LOOSE_SHUT = 3;             // seconds before the stones have rolled out again
const LOOSE_INTERVAL = { first: 1.6, less: 0.06 }; // seconds, and how many less on each mountain

// --- Falling stones ---------------------------------------------------------
const STONE_INTERVAL = { first: 2.2, less: 0.09 };
const FIRST_STONE = 2.5;
const STONE_SPEED = 4;            // rows a second on the first mountain
const STONE_SPEED_MORE = 0.25;
const STONE_FROM = 7;             // rows above the summit
const STONE_HIT = 0.7;            // rows
const MARK_ROWS = 6;              // how far above the view a stone is already marked

// --- The climber ------------------------------------------------------------
const START_LIVES = 3;
const SLIP_ROWS = 3;
const SAFE_TIME = 1.5;            // seconds after a slip when nothing can hurt
const REFUSAL_TIME = 1;           // seconds a refused press is explained

// --- Points -----------------------------------------------------------------
const ROW_POINTS = 10;
const SUMMIT_POINTS = 500;        // times the number of the mountain
const PAR_PER_ROW = 2;            // seconds; what is left of them at the summit pays
const SECOND_POINTS = 10;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle';               // idle | running | paused | cleared | over
let won = false;
let level = 1;                    // the mountain, from 1
let reached = loadReached();
let score = 0;
let best = loadBest();
let lives = START_LIVES;

let roofRow = ROWS_FIRST;         // the row of the summit; row 0 is the foot
let wall = [];                    // wall[row][col] = { state: open | closing | closed | bare, timer }
let stones = [];                  // { col, row, spin }
let leftHand = { col: 3, row: 0 };
let rightHand = { col: 4, row: 0 };
let maxHeight = 0;
let climbTime = 0;
let timeBonus = 0;                // what the last summit paid for time in hand

let camRow = 0;                   // the lowest row in view
let invuln = 0;
let looseTimer = 0;
let stoneTimer = 0;
let refusal = null;               // { which, why, timer }: the last press that could not be
let notice = null;                // { text, timer }: words over the rock

// The tests turn these off to have the rock to themselves.
let stonesFall = true;
let cleftsLoosen = true;

// --- Chance, which the tests can repeat -------------------------------------
let seed = 0;
function setSeed(n) { seed = n >>> 0; }
function rng() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const randInt = (n) => Math.floor(rng() * n);
setSeed(Math.random() * 4294967296);

// ---------------------------------------------------------------------------
// The rock
// ---------------------------------------------------------------------------

const mountain = () => MOUNTAINS[level - 1];
const rowsOf = (n) => ROWS_FIRST + (n - 1) * ROWS_MORE;

function buildWall() {
    const { face } = mountain();
    wall = Array.from({ length: roofRow + 1 }, (_, row) => {
        // `face` is written top row first and repeats upwards from the third row.
        const line = row < 2 || row === roofRow ? '' : face[face.length - 1 - ((row - 2) % face.length)];
        return Array.from({ length: COLS }, (_c, col) => ({ state: line[col] === '#' ? 'bare' : 'open', timer: 0 }));
    });
}

const onRock = (row, col) => row >= 0 && row <= roofRow && col >= 0 && col < COLS;

function openCleft({ row, col }) {
    Object.assign(wall[row][col], { state: 'open', timer: 0 });
}

/** Starts a cleft coming loose. The summit never does, so the last hold is sure. */
function loosen(row, col) {
    if (!onRock(row, col) || row === roofRow || wall[row][col].state !== 'open') return false;
    Object.assign(wall[row][col], { state: 'closing', timer: LOOSE_WARNING });
    return true;
}

// ---------------------------------------------------------------------------
// The climber
// ---------------------------------------------------------------------------

const handRow = () => Math.min(leftHand.row, rightHand.row);

/** Why the hands could not be at `left` and `right` after `moved`, one of them, has moved; '' if they could. */
function blockOf(left, right, moved) {
    if (!onRock(moved.row, moved.col)) return 'edge';
    if (left.col === right.col && left.row === right.row) return 'taken';
    if (left.col > right.col) return 'cross';
    if (right.col - left.col > 1 || Math.abs(left.row - right.row) > 1) return 'reach';
    return wall[moved.row][moved.col].state === 'open' ? '' : 'shut';
}

/** Moves one hand one cleft, if it can. Every move in the game comes through here. */
function moveHand(which, dx, dy) {
    if (state !== 'running') return false;
    const hand = which === 'left' ? leftHand : rightHand;
    const to = { col: hand.col + dx, row: hand.row + dy };
    const why = which === 'left' ? blockOf(to, rightHand, to) : blockOf(leftHand, to, to);
    if (why) {
        refusal = { which, why, timer: REFUSAL_TIME };
        return false;
    }
    refusal = null;
    Object.assign(hand, to);
    countHeight();
    checkSummit();
    return true;
}

/** Ground climbed before pays nothing, and a row counts once both hands are up. */
function countHeight() {
    const height = handRow();
    if (height <= maxHeight) return;
    score += (height - maxHeight) * ROW_POINTS;
    maxHeight = height;
    updateHud();
}

/** The nearest two clefts side by side, at least `SLIP_ROWS` down if the foot allows. */
function landing() {
    for (let row = Math.max(0, handRow() - SLIP_ROWS); ; row--) {
        let found = -1;
        for (let col = 0; col < COLS - 1; col++) {
            if (wall[row][col].state === 'bare' || wall[row][col + 1].state === 'bare') continue;
            if (found < 0 || Math.abs(col - leftHand.col) < Math.abs(found - leftHand.col)) found = col;
        }
        if (found >= 0) return { row, col: found }; // the foot is all clefts, so there always is one
    }
}

/** A slip: a life, and some rows. `cause` is 'stone' or 'loose'. */
function knock(cause) {
    if (state !== 'running' || invuln > 0) return;
    lives--;
    const { row, col } = landing();
    leftHand = { row, col };
    rightHand = { row, col: col + 1 };
    openCleft(leftHand);
    openCleft(rightHand);
    invuln = SAFE_TIME;
    refusal = null;
    updateHud();
    const what = cause === 'stone' ? 'Struck by a stone!' : 'The hold came loose!';
    notice = { text: what, timer: 1.6 };
    say(`${what} ${lives === 1 ? '1 life' : `${lives} lives`} left.`);
    if (lives <= 0) endGame();
}

// ---------------------------------------------------------------------------
// Danger
// ---------------------------------------------------------------------------

const intervalNow = ({ first, less }) => first - (level - 1) * less;
const looseInterval = () => intervalNow(LOOSE_INTERVAL);
const stoneInterval = () => intervalNow(STONE_INTERVAL);
const stoneSpeed = () => STONE_SPEED + (level - 1) * STONE_SPEED_MORE;

const cameraTarget = () => Math.max(0, Math.min((leftHand.row + rightHand.row) / 2 - CAM_LAG, roofRow + SKY_ROWS - VIEW_ROWS + 1));
/** The highest row that is wholly in view. */
const topOfView = () => camRow + VIEW_ROWS - 1;

function dropStone(col) {
    const stone = { col, row: roofRow + STONE_FROM, spin: rng() * Math.PI };
    stones.push(stone);
    return stone;
}

const strikes = (stone, hand) => stone.col === hand.col && Math.abs(stone.row - hand.row) < STONE_HIT;

function updateStones(dt) {
    for (const stone of stones) stone.row -= stoneSpeed() * dt;
    const hit = invuln > 0 ? null : stones.find((s) => strikes(s, leftHand) || strikes(s, rightHand));
    stones = stones.filter((s) => s !== hit && s.row > -2);
    if (hit) knock('stone');

    if (!stonesFall) return;
    stoneTimer -= dt;
    if (stoneTimer <= 0) {
        stoneTimer = stoneInterval();
        dropStone(randInt(COLS));
    }
}

const isHeld = (row, col) => [leftHand, rightHand].some((h) => h.row === row && h.col === col);

function updateClefts(dt) {
    let slipped = false;
    wall.forEach((cells, row) => cells.forEach((cleft, col) => {
        if (cleft.state !== 'closing' && cleft.state !== 'closed') return;
        cleft.timer -= dt;
        if (cleft.timer > 0) return;
        if (cleft.state === 'closed') openCleft({ row, col });
        else if (!isHeld(row, col)) Object.assign(cleft, { state: 'closed', timer: LOOSE_SHUT });
        else if (invuln > 0) openCleft({ row, col }); // never hang from a cleft full of stones
        else {
            Object.assign(cleft, { state: 'closed', timer: LOOSE_SHUT });
            slipped = true;
        }
    }));
    if (slipped) knock('loose');

    if (!cleftsLoosen || state !== 'running') return;
    looseTimer -= dt;
    if (looseTimer <= 0) {
        looseTimer = looseInterval();
        const bottom = Math.floor(camRow);
        const top = Math.min(roofRow - 1, bottom + Math.ceil(VIEW_ROWS));
        loosen(bottom + randInt(top - bottom + 1), randInt(COLS));
    }
}

const fade = (note, dt) => (note && note.timer > dt ? { ...note, timer: note.timer - dt } : null);

function step(dt) {
    if (state !== 'running') return;
    climbTime += dt;
    invuln = Math.max(0, invuln - dt);
    refusal = fade(refusal, dt);
    notice = fade(notice, dt);
    updateClefts(dt);
    if (state !== 'running') return;
    updateStones(dt);
    camRow += (cameraTarget() - camRow) * Math.min(1, dt * CAM_SPEED);
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

/** Puts the climber at the foot of a mountain. */
function loadMountain(n) {
    level = n;
    roofRow = rowsOf(n);
    buildWall();
    stones = [];
    leftHand = { col: 3, row: 0 };
    rightHand = { col: 4, row: 0 };
    maxHeight = 0;
    climbTime = 0;
    camRow = 0;
    invuln = 0;
    refusal = null;
    notice = null;
    looseTimer = looseInterval();
    stoneTimer = FIRST_STONE;
}

function begin(n) {
    loadMountain(n);
    state = 'running';
    updateHud();
    hideOverlay();
    say(`${n}. ${mountain().name}. ${roofRow} rows to the summit.`);
}

function startGame(n) {
    score = 0;
    lives = START_LIVES;
    won = false;
    stonesFall = true;
    cleftsLoosen = true;
    begin(n);
}

function checkSummit() {
    if (handRow() < roofRow) return;
    timeBonus = Math.max(0, Math.floor(roofRow * PAR_PER_ROW - climbTime)) * SECOND_POINTS;
    score += SUMMIT_POINTS * level + timeBonus;
    keepBest();
    if (level === MOUNTAINS.length) {
        won = true;
        endGame();
        return;
    }
    if (lives < START_LIVES) lives++;
    reached = Math.max(reached, loadReached(), level + 1);
    store.set(REACHED_KEY, String(reached));
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

const nextMountain = () => begin(level + 1);

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function keepBest() {
    best = Math.max(best, score, loadBest());
    store.set(BEST_KEY, String(best));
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
