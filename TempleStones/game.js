// Temple Stones: the rules. A falling-block puzzle themed on the building of
// Solomon's temple from stones dressed at the quarry (1 Kings 6:7).
//
// The scripts are classic (non-module) ones sharing one global scope, loaded in
// the order courses, scores, game, draw, ui, so index.html runs straight from
// the file system and the tests can reach the state.

const COLS = 10;
const ROWS = 20;
const NEXT_COUNT = 3; // stones visible in the next queue

// Tetromino shapes as square 0/1 matrices (spawn orientation).
const SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
};

const TYPES = Object.keys(SHAPES);

// Points awarded for clearing 1..4 rows, before the level multiplier.
const LINE_POINTS = [0, 100, 300, 500, 800];

// A stone that has landed can still be slid or turned for LOCK_MS. Each slide or
// turn starts that time again, but only MAX_RESETS times until it falls further.
const LOCK_MS = 500;
const MAX_RESETS = 15;
const MAX_STEP = 250; // the most time one frame may move the game on, in ms

const FLASH_MS = 180;
const BANNER_MS = 1600;

// --- State ---
let board, current, bag, nextQueue, held, holdUsed;
let score, lines, level, start, best, state, lastTime, animId;
let fallTime, lockTime, resets, landed, lowest; // the stone in play
let stoneCount = 0; // goes up with every stone brought into play
let flash = { rows: [], until: 0 };
let banner = { text: '', until: 0 };

const now = () => performance.now();

// ---------------------------------------------------------------------------
// Board & piece helpers
// ---------------------------------------------------------------------------

function emptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

// Seven-bag randomiser: every shape appears once per bag, so no droughts.
function drawFromBag() {
    if (!bag || bag.length === 0) {
        bag = TYPES.slice();
        for (let i = bag.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [bag[i], bag[j]] = [bag[j], bag[i]];
        }
    }
    return bag.pop();
}

function fillQueue() {
    while (nextQueue.length < NEXT_COUNT) nextQueue.push(drawFromBag());
}

// Rotate a square matrix 90° clockwise.
function rotateMatrix(m) {
    const n = m.length;
    const out = Array.from({ length: n }, () => Array(n).fill(0));
    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            out[x][n - 1 - y] = m[y][x];
        }
    }
    return out;
}

// Absolute filled cells of a piece on the board.
function cellsOf(piece) {
    const cells = [];
    const m = piece.matrix;
    for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m[y].length; x++) {
            if (m[y][x]) cells.push({ x: piece.x + x, y: piece.y + y });
        }
    }
    return cells;
}

// A piece collides if any cell leaves the well or overlaps a locked cell.
// Cells above the ceiling (y < 0) are allowed so pieces can spawn/rotate there.
function collides(piece, grid = board) {
    return cellsOf(piece).some((c) => c.x < 0 || c.x >= COLS || c.y >= ROWS
        || (c.y >= 0 && Boolean(grid[c.y][c.x])));
}

/** A stone as it enters the well; `turns` counts its quarter turns clockwise. */
function newPiece(type) {
    const matrix = SHAPES[type].map((row) => row.slice());
    const x = Math.floor((COLS - matrix[0].length) / 2);
    return { type, matrix, x, y: 0, turns: 0 };
}

function turned(piece, times) {
    let { matrix } = piece;
    for (let i = 0; i < times; i++) matrix = rotateMatrix(matrix);
    return { ...piece, matrix, turns: (piece.turns + times) % 4 };
}

const grounded = () => collides({ ...current, y: current.y + 1 });

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function bringIn(piece) {
    current = piece;
    stoneCount++;
    fallTime = lockTime = resets = 0;
    landed = false;
    lowest = 0;
}

function move(dx, dy) {
    const moved = { ...current, x: current.x + dx, y: current.y + dy };
    if (collides(moved)) return false;
    current = moved;
    const bottom = Math.max(...cellsOf(current).map((c) => c.y));
    if (bottom > lowest) {
        // Further down than it has been: it has not landed here yet.
        lowest = bottom;
        lockTime = resets = 0;
        landed = false;
    }
    return true;
}

/** The player slid or turned a stone that has landed: a little more time, up to a point. */
function extendLanding() {
    if (!landed || resets >= MAX_RESETS) return;
    resets++;
    lockTime = 0;
}

function shift(dx) {
    landed = landed || grounded();
    if (!move(dx, 0)) return false;
    extendLanding();
    return true;
}

/** Turns the stone clockwise (1) or back (-1), nudging it off a wall or the floor if it must. */
function rotateCurrent(way = 1) {
    landed = landed || grounded();
    const next = turned(current, way === 1 ? 1 : 3);
    // Lifting stops with the resets, or a stone could be kept off the floor for ever.
    const lifts = resets < MAX_RESETS ? [0, -1, -2] : [0];
    for (const dy of lifts) {
        for (const dx of [0, -1, 1, -2, 2]) {
            const piece = { ...next, x: next.x + dx, y: next.y + dy };
            if (collides(piece)) continue;
            current = piece;
            extendLanding();
            return true;
        }
    }
    return false;
}

function softDrop() {
    if (!move(0, 1)) return false;
    fallTime = 0;
    score += 1;
    updateHud();
    return true;
}

function hardDrop() {
    let dropped = 0;
    while (move(0, 1)) dropped++;
    score += dropped * 2;
    updateHud();
    lock();
}

// Set the current stone aside, or swap it with the one already held.
// Allowed once per stone, so it cannot be used to stall.
function holdPiece() {
    if (state !== 'running' || holdUsed) return false;
    const incoming = held;
    held = current.type;
    holdUsed = true;
    spawn(incoming);
    drawHold();
    return true;
}

// Write the current piece into the board, clear lines, and spawn the next one.
function lock() {
    const cells = cellsOf(current);
    if (cells.some((c) => c.y < 0)) { endGame(); return; } // locked above the ceiling
    for (const c of cells) board[c.y][c.x] = current.type;
    clearLines();
    holdUsed = false; // the hold box is free again for the next stone
    spawn();
}

const levelFor = (rows) => Math.min(MAX_LEVEL, start + Math.floor(rows / ROWS_PER_COURSE));

/** Whether every course from the first one played to the twentieth is laid. */
const houseFinished = (rows = lines) => start + Math.floor(rows / ROWS_PER_COURSE) > MAX_LEVEL;

// Remove every completed row; returns the number cleared and updates scoring.
function clearLines() {
    const full = [];
    for (let y = 0; y < ROWS; y++) if (board[y].every(Boolean)) full.push(y);
    if (full.length === 0) return 0;

    const kept = board.filter((row, y) => !full.includes(y));
    while (kept.length < ROWS) kept.unshift(Array(COLS).fill(0));
    board = kept;

    const cleared = full.length;
    const wasFinished = houseFinished();
    lines += cleared;
    const newLevel = levelFor(lines);
    if (newLevel > level) {
        level = newLevel;
        addReached(level);
        announce(`Course ${level}`, courseName(level));
    } else if (houseFinished() && !wasFinished) {
        announce('The house is finished');
    }
    score += LINE_POINTS[cleared] * level;
    flash = { rows: full, until: now() + FLASH_MS };
    updateHud();
    return cleared;
}

/** Shows a line or two of news across the well, and reads it out. */
function announce(...parts) {
    banner = { text: parts.join(' — '), parts, until: now() + BANNER_MS };
    say(banner.text);
}

// Bring the next stone into play (or a specific type: one held, or a test's).
function spawn(type) {
    if (!type) {
        fillQueue();
        type = nextQueue.shift();
        fillQueue();
    }
    bringIn(newPiece(type));
    if (collides(current)) { endGame(); return; }
    drawNext();
    saveGame();
}

function dropInterval() {
    return Math.max(60, Math.round(800 * Math.pow(0.85, level - 1)));
}

/** Moves the game on by some milliseconds: the stone falls, or settles where it has landed. */
function step(ms) {
    if (state !== 'running') return;
    const dt = Math.min(ms, MAX_STEP); // after a long gap, do not catch up
    if (grounded()) {
        landed = true;
        fallTime = 0;
        lockTime += dt;
        if (lockTime >= LOCK_MS) lock();
        return;
    }
    fallTime += dt;
    while (fallTime >= dropInterval() && move(0, 1)) fallTime -= dropInterval();
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------

function run() {
    state = 'running';
    lastTime = null;
    hideOverlay();
    updateHud();
    fitBoard();
    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
}

/** An empty well at a course, before any stone. */
function clearGame(from) {
    board = emptyBoard();
    current = null;
    bag = [];
    nextQueue = [];
    held = null;
    holdUsed = false;
    score = 0;
    lines = 0;
    start = level = from;
    flash = { rows: [], until: 0 };
    banner = { text: '', until: 0 };
}

function startGame(from = 1) {
    clearGame(from);
    best = bestScore();
    run();
    spawn();
}

/** Takes up a game that loadGame() has checked. */
function continueGame(saved) {
    clearGame(saved.start);
    ({ board, held, holdUsed, bag, score, lines } = saved);
    nextQueue = saved.queue;
    level = levelFor(lines);
    bringIn(saved.stone);
    best = bestScore();
    run();
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    saveGame();
    showPaused();
}

function togglePause() {
    if (state === 'paused') run();
    else pauseGame();
}

function endGame() {
    state = 'over';
    store.remove(GAME_KEY);
    const place = addScore(score, level);
    best = bestScore();
    updateHud();
    draw();
    showGameOver(place);
}

// Timestamp-driven loop (no setInterval).
function loop(timestamp) {
    if (state !== 'running') return;
    if (lastTime !== null) step(timestamp - lastTime);
    lastTime = timestamp;
    draw();
    if (state === 'running') animId = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Carrying on later
// ---------------------------------------------------------------------------

function saveGame() {
    if (state !== 'running' && state !== 'paused') return;
    const { type, x, y, turns } = current;
    save(GAME_KEY, {
        board: board.map((row) => row.map((cell) => cell || '.').join('')),
        stone: { type, x, y, turns },
        queue: nextQueue, bag, held, holdUsed, score, lines, start,
    });
}

/** The game left unfinished, ready to continue, or null if there is none that makes sense. */
function loadGame() {
    const g = load(GAME_KEY);
    if (!g || typeof g !== 'object') return null;
    const areTypes = (list) => Array.isArray(list) && list.every((t) => TYPES.includes(t));
    const { stone } = g;
    const sound = isCount(g.score) && isCount(g.lines)
        && isCount(g.start) && g.start >= 1 && g.start <= MAX_LEVEL
        && areTypes(g.queue) && g.queue.length === NEXT_COUNT
        && areTypes(g.bag) && g.bag.length < TYPES.length
        && (g.held === null || TYPES.includes(g.held))
        && Array.isArray(g.board) && g.board.length === ROWS
        // No row can be full: it would have been cleared.
        && g.board.every((row) => typeof row === 'string' && /^[.IOTSZJL]{10}$/.test(row) && row.includes('.'))
        && stone && TYPES.includes(stone.type) && isCount(stone.turns) && stone.turns < 4
        && Number.isInteger(stone.x) && Number.isInteger(stone.y) && stone.y >= -4;
    if (!sound) return null;
    const grid = g.board.map((row) => [...row].map((cell) => (cell === '.' ? 0 : cell)));
    const piece = { ...turned(newPiece(stone.type), stone.turns), x: stone.x, y: stone.y };
    if (collides(piece, grid)) return null;
    return {
        board: grid, stone: piece, queue: g.queue, bag: g.bag, held: g.held,
        holdUsed: g.holdUsed === true, score: g.score, lines: g.lines, start: g.start,
    };
}
