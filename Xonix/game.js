// Proud Waves: the rules. Nothing here draws; ui.js supplies say(), showScreen() and
// updateHud(). Everything moves by whole cells, one tick() at a time.

const TILE = { SEA: 0, LAND: 1, BANK: 2 };
const COLS = 40;
const ROWS = 30;
const TICK = 0.085; // seconds
const START_LIVES = 3;
const TARGET_PERCENT = 75;
const START = { x: 20, y: 0 };
const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

let state = 'idle';     // idle, running, paused, cleared, over
let coast = 1;          // counted from 1
let startedAt = 1;      // the coast this game began on
let reached = loadReached();
let best = loadBest();
let score = 0;
let lives = START_LIVES;
let won = false;

let grid = [];          // grid[y][x] is a TILE
let native = [];        // native[y][x]: was this cell land to begin with?
let groundVersion = 0;  // goes up whenever land is gained or the board changes
let seaCells = 0;       // how much sea there was to claim
let claimed = 0;        // how much of it is land now

let home = START;       // where the builder begins, and returns to
let player = { ...START, fromX: START.x, fromY: START.y };
let waves = [];         // { x, y, dx, dy, fromX, fromY }
let drawing = false;    // is a bank being built?
let heading = null;     // the way the builder is walking, one of WAYS, or null
let turns = [];         // presses not yet taken, at most MAX_TURNS
const MAX_TURNS = 2;

let claimFlash = null;  // { cells, left } while fresh land shines
let lossFlash = 0;      // seconds
const FLASH = 0.5;

// --- the board -------------------------------------------------------------

const inBounds = (x, y) => y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;

/** What is at a cell. Beyond the edge counts as land, which turns the waves back. */
const cell = (x, y) => (inBounds(x, y) ? grid[y][x] : TILE.LAND);

const makeWave = (x, y, dx, dy) => ({ x, y, dx, dy, fromX: x, fromY: y });

const count = (tile) => grid.reduce((n, row) => n + row.filter((t) => t === tile).length, 0);

/** Takes a new board: where the builder starts, and the waves on it. */
function setBoard(newGrid, start, newWaves) {
    grid = newGrid;
    native = grid.map((row) => row.map((t) => t === TILE.LAND));
    groundVersion++;
    home = start;
    waves = newWaves;
    seaCells = count(TILE.SEA) + count(TILE.BANK);
    claimed = 0;
    claimFlash = null;
    lossFlash = 0;
    sendHome();
}

function sendHome() {
    player = { x: home.x, y: home.y, fromX: home.x, fromY: home.y };
    drawing = false;
    heading = null;
    turns = [];
}

function resetCoast() {
    const { land, waves: list } = COASTS[coast - 1];
    const blocks = [[0, COLS - 1, 0, 0], [0, COLS - 1, ROWS - 1, ROWS - 1], [0, 0, 0, ROWS - 1], [COLS - 1, COLS - 1, 0, ROWS - 1], ...land];
    const board = Array.from({ length: ROWS }, () => new Array(COLS).fill(TILE.SEA));
    for (const [x0, x1, y0, y1] of blocks) {
        for (let y = y0; y <= y1; y++) board[y].fill(TILE.LAND, x0, x1 + 1);
    }
    setBoard(board, START, list.map((w) => makeWave(...w)));
}

/** A small board from text, for the tests: # land, . sea, T bank, P builder, w wave. */
function loadMap(text, { dx = 1, dy = 1 } = {}) {
    let start = { x: 0, y: 0 };
    const list = [];
    const board = text.split('\n').map((row, y) => [...row].map((ch, x) => {
        if (ch === 'P') start = { x, y };
        if (ch === 'w') list.push(makeWave(x, y, dx, dy));
        return { '#': TILE.LAND, P: TILE.LAND, T: TILE.BANK }[ch] || TILE.SEA;
    }));
    setBoard(board, start, list);
    updateHud();
}

// --- claiming --------------------------------------------------------------

const claimedPercent = () => (seaCells ? (claimed / seaCells) * 100 : 0);
const coastIsClear = () => claimed * 100 >= seaCells * TARGET_PERCENT;

/** The cells of sea that none of these waves can reach, as [x, y]. */
function cutOff(list) {
    const wet = new Set(list.map((w) => w.y * COLS + w.x));
    for (const key of wet) { // a Set hands out what is added while it is being read
        const [x, y] = [key % COLS, Math.floor(key / COLS)];
        for (const [dx, dy] of Object.values(WAYS)) {
            if (cell(x + dx, y + dy) === TILE.SEA) wet.add((y + dy) * COLS + x + dx);
        }
    }
    const dry = [];
    grid.forEach((row, y) => row.forEach((t, x) => {
        if (t === TILE.SEA && !wet.has(y * COLS + x)) dry.push([x, y]);
    }));
    return dry;
}

/** Turns a bank that has met land into land, with all the sea it cuts off. */
function closeBank() {
    const gained = [];
    grid.forEach((row, y) => row.forEach((t, x) => { if (t === TILE.BANK) gained.push([x, y]); }));
    gained.push(...cutOff(waves));
    for (const [x, y] of gained) grid[y][x] = TILE.LAND;
    drawing = false;
    claimed += gained.length;
    score += gained.length;
    groundVersion++;
    claimFlash = { cells: gained, left: FLASH };
    updateHud();
    if (state === 'running' && coastIsClear()) clearCoast();
}

// --- the builder -----------------------------------------------------------

/** Notes a press. Two quick ones are both kept, so that a corner can be cut fine. */
function press(way) {
    const next = WAYS[way];
    if (next === (turns.length ? turns[turns.length - 1] : heading)) return;
    if (turns.length === MAX_TURNS) turns.pop();
    turns.push(next);
}

/** Would this turn send the builder straight back along the bank just laid? */
const turnsBack = ([dx, dy]) => drawing && heading !== null
    && dx === -heading[0] && dy === -heading[1]
    && cell(player.x + dx, player.y + dy) === TILE.BANK;

function takeTurn() {
    while (turns.length) {
        const way = turns.shift();
        if (turnsBack(way)) continue;
        heading = way;
        return;
    }
}

function movePlayer(dx, dy) {
    const [x, y] = [player.x + dx, player.y + dy];
    if (!inBounds(x, y)) return;
    const ahead = grid[y][x];
    if (ahead === TILE.BANK) { loseLife('bank'); return; }
    if (ahead === TILE.SEA && waves.some((w) => w.x === x && w.y === y)) { loseLife('wave'); return; }
    player.x = x;
    player.y = y;
    if (ahead === TILE.SEA) {
        grid[y][x] = TILE.BANK;
        drawing = true;
    } else if (drawing) {
        closeBank();
    }
}

// --- the waves -------------------------------------------------------------

/** Moves a wave one cell, or leaves it and returns true if it meets the bank. */
function moveWave(w) {
    const isLand = (dx, dy) => cell(w.x + dx, w.y + dy) === TILE.LAND;
    const sideX = isLand(w.dx, 0);
    const sideY = isLand(0, w.dy);
    const corner = !sideX && !sideY && isLand(w.dx, w.dy);
    if (sideX || corner) w.dx = -w.dx;
    if (sideY || corner) w.dy = -w.dy;

    // Land on both sides leaves only the way along the channel.
    const dx = isLand(w.dx, 0) ? 0 : w.dx;
    let dy = isLand(0, w.dy) ? 0 : w.dy;
    if (dx && dy && isLand(dx, dy)) dy = 0;

    if ([[dx, 0], [0, dy], [dx, dy]].some(([ax, ay]) => cell(w.x + ax, w.y + ay) === TILE.BANK)) return true;
    w.x += dx;
    w.y += dy;
    return false;
}

// --- the game --------------------------------------------------------------

/** One step of play: the builder, then the waves. */
function tick() {
    if (state !== 'running') return;
    for (const thing of [player, ...waves]) {
        thing.fromX = thing.x;
        thing.fromY = thing.y;
    }
    takeTurn();
    if (heading) movePlayer(...heading);
    if (state !== 'running') return;
    for (const w of waves) {
        if (moveWave(w)) {
            loseLife('wave');
            return;
        }
    }
}

const LOSS = {
    wave: 'A wave broke the bank',
    bank: 'You walked into your own bank',
};

function loseLife(cause) {
    for (const row of grid) {
        row.forEach((t, x) => { if (t === TILE.BANK) row[x] = TILE.SEA; });
    }
    sendHome();
    lives--;
    lossFlash = FLASH;
    updateHud();
    if (lives > 0) say(`${LOSS[cause]}. ${lives === 1 ? 'One life' : `${lives} lives`} left.`);
    else endGame(false, LOSS[cause]);
}

function endGame(isWon, why) {
    state = 'over';
    won = isWon;
    showScreen(isWon ? 'won' : 'over', why);
}

function clearCoast() {
    lives = Math.min(START_LIVES, lives + 1);
    if (coast === COASTS.length) {
        updateHud();
        endGame(true);
        return;
    }
    state = 'cleared';
    reached = Math.max(reached, coast + 1);
    saveReached(reached);
    updateHud();
    showScreen('cleared');
}

function beginCoast(n) {
    coast = n;
    resetCoast();
    state = 'running';
    updateHud();
    hideOverlay();
    say(`${coast}. ${COASTS[coast - 1].name}`);
}

function startGame(from = 1) {
    startedAt = from;
    score = 0;
    lives = START_LIVES;
    won = false;
    beginCoast(from);
}

const nextCoast = () => beginCoast(coast + 1);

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
