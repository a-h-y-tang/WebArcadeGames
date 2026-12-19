// ---------------------------------------------------------------------------
// Temple Stones — a falling-block puzzle on an HTML5 canvas, themed on the
// building of Solomon's temple from stones dressed at the quarry (1 Kings 6:7).
// A single classic (non-module) script so the game state is reachable from the
// Playwright tests as globals, mirroring the Snake game in this repo.
// ---------------------------------------------------------------------------

const COLS = 10;
const ROWS = 20;

// The well keeps its 10 × 20 shape on every screen; only the cell size moves.
// fitBoard() picks the largest whole number of pixels per cell that fits.
const MIN_CELL = 11;
const MAX_CELL = 32;
let CELL = 25;

// Pixels per cell in the hold / next previews (narrow screens get the smaller).
const PREVIEW_CELL = 16;
const PREVIEW_CELL_NARROW = 11;
const NEXT_COUNT = 3; // stones visible in the next queue

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nctx = nextCanvas.getContext('2d');
const holdCanvas = document.getElementById('hold-canvas');
const hctx = holdCanvas.getContext('2d');

const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const bestEl = document.getElementById('best');
const courseEl = document.getElementById('course');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const boardWrap = document.querySelector('.board-wrap');
const rotateHint = document.getElementById('rotate-hint');
const gameEl = document.querySelector('.game');
const hudEl = document.querySelector('.hud');
const sideEl = document.querySelector('.side');
const playfieldEl = document.querySelector('.playfield');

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

// Per-piece colors.
const CLR = {
    // gold, lapis, porphyry, olive wood, terracotta, marble, cedar
    I: '#e5b93a', O: '#f3e3b5', T: '#9b6bb3', S: '#8a9a4b',
    Z: '#c2603f', J: '#6b8fb8', L: '#b0743c',
    bg: '#1a140e', grid: '#2a2017', ghost: '#ffffff14',
};

// Points awarded for clearing 1..4 rows, before the level multiplier.
const LINE_POINTS = [0, 100, 300, 500, 800];

// Twenty levels, each a course of the temple from foundation to dedication
// (1 Kings 6–8). A level lasts ten cleared lines.
const COURSES = [
    'Foundation Stones', 'Quarry Gate', 'Cedar Beams', 'Outer Court',
    'Bronze Sea', 'Pillar Jachin', 'Pillar Boaz', 'Great Court',
    'Olive Doors', 'Holy Place', 'Gold Overlay', 'Cherubim Wings',
    'Lampstands', 'Table of Bread', 'Altar of Incense', 'Veil of Blue',
    'Most Holy Place', 'Ark Brought Up', 'Dedication Feast',
    'Glory Fills the House',
];
const MAX_LEVEL = COURSES.length;

const BEST_KEY = 'temple-stones-best';
const OLD_BEST_KEY = 'tetris-best'; // where early versions kept the best score

const FLASH_MS = 180;
const BANNER_MS = 1600;

const START_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ']);

// --- State ---
let board, current, bag, nextQueue, nextType, held, holdUsed;
let score, lines, level, best, state, lastTime, animId;
let flash = { rows: [], until: 0 };
let banner = { text: '', until: 0 };

const now = () => (window.performance ? performance.now() : Date.now());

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
    nextQueue = nextQueue || [];
    while (nextQueue.length < NEXT_COUNT) nextQueue.push(drawFromBag());
    nextType = nextQueue[0];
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
function collides(piece) {
    for (const c of cellsOf(piece)) {
        if (c.x < 0 || c.x >= COLS || c.y >= ROWS) return true;
        if (c.y >= 0 && board[c.y][c.x]) return true;
    }
    return false;
}

function newPiece(type) {
    const matrix = SHAPES[type].map(row => row.slice());
    const x = Math.floor((COLS - matrix[0].length) / 2);
    return { type, matrix, x, y: 0 };
}

function courseName(lvl) {
    return COURSES[Math.min(MAX_LEVEL, Math.max(1, lvl)) - 1];
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function move(dx, dy) {
    const moved = { ...current, x: current.x + dx, y: current.y + dy };
    if (collides(moved)) return false;
    current = moved;
    return true;
}

function rotateCurrent() {
    const rotated = { ...current, matrix: rotateMatrix(current.matrix) };
    for (const kick of [0, -1, 1, -2, 2]) {
        const test = { ...rotated, x: rotated.x + kick };
        if (!collides(test)) {
            current = test;
            draw();
            return true;
        }
    }
    return false;
}

function hardDrop() {
    let dropped = 0;
    while (move(0, 1)) dropped++;
    if (dropped) { score += dropped * 2; updateHud(); }
    lock();
}

// Set the current stone aside, or swap it with the one already held.
// Allowed once per stone, so it cannot be used to stall.
function holdPiece() {
    if (state !== 'running' || !current || holdUsed) return false;
    const incoming = held;
    held = current.type;
    holdUsed = true;
    if (incoming) {
        current = newPiece(incoming);
        if (collides(current)) { endGame(); return true; }
    } else {
        spawn();
    }
    drawHold();
    draw();
    return true;
}

// Write the current piece into the board, clear lines, and spawn the next one.
function lock() {
    for (const c of cellsOf(current)) {
        if (c.y < 0) { endGame(); return; } // locked above the ceiling
        board[c.y][c.x] = current.type;
    }
    clearLines();
    holdUsed = false; // the hold box is free again for the next stone
    spawn();
}

// Remove every completed row; returns the number cleared and updates scoring.
function clearLines() {
    const full = [];
    for (let y = ROWS - 1; y >= 0; y--) if (board[y].every(Boolean)) full.push(y);
    if (full.length === 0) return 0;

    const gone = new Set(full);
    const kept = board.filter((row, y) => !gone.has(y));
    while (kept.length < ROWS) kept.unshift(Array(COLS).fill(0));
    board = kept;

    const cleared = full.length;
    lines += cleared;
    const newLevel = Math.min(MAX_LEVEL, Math.floor(lines / 10) + 1);
    if (newLevel > level) {
        level = newLevel;
        showBanner(`Course ${level} — ${courseName(level)}`);
    }
    score += LINE_POINTS[cleared] * level;
    flash = { rows: full.slice().sort((a, b) => a - b), until: now() + FLASH_MS };
    updateHud();
    return cleared;
}

// Bring the next stone into play (or a specific type, for tests).
function spawn(type) {
    let t = type;
    if (!t) {
        fillQueue();
        t = nextQueue.shift();
        fillQueue();
    }
    current = newPiece(t);
    if (collides(current)) { endGame(); return; }
    drawNext();
}

function dropInterval() {
    return Math.max(60, Math.round(800 * Math.pow(0.85, level - 1)));
}

// Gravity step: fall one row, or lock if blocked.
function tick() {
    if (!move(0, 1)) lock();
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------

function startGame() {
    board = emptyBoard();
    score = 0;
    lines = 0;
    level = 1;
    bag = [];
    nextQueue = [];
    held = null;
    holdUsed = false;
    flash = { rows: [], until: 0 };
    banner = { text: '', until: 0 };
    fillQueue();
    state = 'running';
    lastTime = null;
    updateHud();
    overlay.classList.remove('visible');
    drawHold();
    spawn();
    fitBoard();
    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
}

function resumeGame() {
    state = 'running';
    lastTime = null;
    overlay.classList.remove('visible');
    animId = requestAnimationFrame(loop);
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('Paused', '', 'Press P to resume', 'Resume');
    } else if (state === 'paused') {
        resumeGame();
    }
}

function endGame() {
    state = 'over';
    if (score > best) {
        best = score;
        try { localStorage.setItem(BEST_KEY, best); } catch (e) { /* private mode */ }
    }
    bestEl.textContent = best;
    showOverlay('Game Over', `${score} pts`, 'Press any arrow key or Space to play again', 'Play Again');
    draw();
}

function showOverlay(title, scoreText, sub, btn) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = btn;
    overlay.classList.add('visible');
}

function showBanner(text) {
    banner = { text, until: now() + BANNER_MS };
}

function updateHud() {
    scoreEl.textContent = score;
    linesEl.textContent = lines;
    levelEl.textContent = level;
    bestEl.textContent = best;
    courseEl.textContent = courseName(level);
}

// Timestamp-driven loop (matches the Snake game; no setInterval).
function loop(timestamp) {
    if (state !== 'running') return;
    if (!lastTime) lastTime = timestamp;
    if (timestamp - lastTime >= dropInterval()) {
        lastTime = timestamp;
        tick();
    }
    draw();
    animId = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Layout — size the well to whatever room the page has left
// ---------------------------------------------------------------------------

function narrowLayout() {
    return window.matchMedia('(max-width: 600px)').matches;
}

function previewCell() {
    return narrowLayout() ? PREVIEW_CELL_NARROW : PREVIEW_CELL;
}

// The stone coming up next is drawn full size, the two behind it a little
// smaller, each in a slot of its own so the queue reads as a line.
function nextSlots() {
    const pc = previewCell();
    return Array.from({ length: NEXT_COUNT }, (_, i) => {
        const size = i === 0 ? pc : Math.max(6, Math.round(pc * 0.72));
        return { size, slot: size * 4 };
    });
}

function px(value) {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : 0;
}

function sizeCanvas(c, w, h) {
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    c.style.width = w + 'px';
    c.style.height = h + 'px';
}

// Lay out the previews first: their size does not depend on the well, so the
// side panel can be measured before the well is sized (no circular layout).
function sizePreviews() {
    const slots = nextSlots();
    const span = slots.reduce((t, s) => t + s.slot, 0);
    const first = slots[0].slot;
    sizeCanvas(holdCanvas, first, first);
    if (narrowLayout()) sizeCanvas(nextCanvas, span, first);
    else sizeCanvas(nextCanvas, first, span);
}

/**
 * Picks the biggest cell size whose 10 × 20 well still fits the page, and
 * resizes the canvas to match. Everything that is not the well — body and card
 * padding, the HUD, the side panel when it sits above the well, and the bottom
 * padding the shared touch bar reserves — is measured, not guessed.
 */
function fitBoard() {
    sizePreviews();

    const narrow = narrowLayout();
    const bodyStyle = getComputedStyle(document.body);
    const cardStyle = getComputedStyle(gameEl);
    const hudStyle = getComputedStyle(hudEl);
    const gap = px(getComputedStyle(playfieldEl).rowGap) || 0;

    // Width is measured from the window, never from the card: the card shrinks
    // to fit its contents, so measuring it would just hand back the width the
    // well already has and the well could never grow again.
    const availW = window.innerWidth
        - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight)
        - px(cardStyle.paddingLeft) - px(cardStyle.paddingRight)
        - px(cardStyle.borderLeftWidth) - px(cardStyle.borderRightWidth)
        - (narrow ? 0 : sideEl.offsetWidth + gap)
        - 2 // the canvas's own 1px border on each side
        - 2; // slack for rounding

    const chromeH =
        px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom) +
        px(cardStyle.paddingTop) + px(cardStyle.paddingBottom) +
        px(cardStyle.borderTopWidth) + px(cardStyle.borderBottomWidth) +
        hudEl.offsetHeight + px(hudStyle.marginBottom) +
        rotateHint.offsetHeight + (rotateHint.hidden ? 0 : px(getComputedStyle(rotateHint).marginBottom)) +
        (narrow ? sideEl.offsetHeight + gap : 0) + 2; // 2px canvas border
    const availH = window.innerHeight - chromeH - 4; // a little slack for rounding

    // A phone held sideways leaves the well below its smallest useful size,
    // because the on-screen buttons need half the screen. Say so.
    const touch = !!(window.TouchControls && window.TouchControls.enabled);
    rotateHint.hidden = !(touch && window.innerWidth > window.innerHeight && availH / ROWS < MIN_CELL);

    const fitted = Math.floor(Math.min(availW / COLS, availH / ROWS));
    const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, fitted));
    const wantW = cell * COLS;

    if (cell !== CELL || canvas.width !== wantW) {
        CELL = cell;
        sizeCanvas(canvas, wantW, cell * ROWS);
    }
    // The overlay sizes its text from the well, so it never spills out of it.
    boardWrap.style.setProperty('--board-w', wantW + 'px');
    boardWrap.classList.toggle('tiny', cell < 15);
    draw();
    drawNext();
    drawHold();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function drawCell(context, x, y, color, size) {
    const px0 = x * size;
    const py0 = y * size;
    const r = Math.max(2, size / 6);
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(px0 + 1, py0 + 1, size - 2, size - 2, r);
    context.fill();
    // subtle top highlight — the dressed face of the stone
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.beginPath();
    context.roundRect(px0 + 1, py0 + 1, size - 2, (size - 2) / 3, r);
    context.fill();
}

function draw() {
    ctx.fillStyle = CLR.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // grid
    ctx.strokeStyle = CLR.grid;
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * CELL, 0);
        ctx.lineTo(x * CELL, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * CELL);
        ctx.lineTo(canvas.width, y * CELL);
        ctx.stroke();
    }

    // locked stack
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            if (board[y][x]) drawCell(ctx, x, y, CLR[board[y][x]], CELL);
        }
    }

    // ghost piece (landing preview)
    if (current) {
        const ghost = { ...current };
        while (true) {
            const next = { ...ghost, y: ghost.y + 1 };
            if (collides(next)) break;
            ghost.y = next.y;
        }
        for (const c of cellsOf(ghost)) {
            if (c.y >= 0) {
                ctx.fillStyle = CLR.ghost;
                ctx.beginPath();
                ctx.roundRect(c.x * CELL + 1, c.y * CELL + 1, CELL - 2, CELL - 2, Math.max(2, CELL / 6));
                ctx.fill();
            }
        }
        // active piece
        for (const c of cellsOf(current)) {
            if (c.y >= 0) drawCell(ctx, c.x, c.y, CLR[current.type], CELL);
        }
    }

    drawFlash();
    drawBanner();
}

// A course being set in place: the cleared rows flash for a moment.
function drawFlash() {
    const left = flash.until - now();
    if (left <= 0 || !flash.rows.length) return;
    ctx.fillStyle = `rgba(253, 230, 138, ${(left / FLASH_MS) * 0.6})`;
    for (const y of flash.rows) ctx.fillRect(0, y * CELL, canvas.width, CELL);
}

// The new level's course name, announced across the well.
function drawBanner() {
    const left = banner.until - now();
    if (left <= 0 || !banner.text) return;
    const fade = Math.min(1, left / 400);
    const h = Math.max(26, CELL * 1.6);
    const y = canvas.height / 2 - h / 2;
    ctx.fillStyle = `rgba(13, 17, 23, ${0.78 * fade})`;
    ctx.fillRect(0, y, canvas.width, h);
    ctx.fillStyle = `rgba(229, 185, 58, ${fade})`;
    ctx.fillRect(0, y, canvas.width, 2);
    ctx.fillRect(0, y + h - 2, canvas.width, 2);
    ctx.font = `600 ${Math.max(9, Math.round(CELL * 0.52))}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(253, 230, 138, ${fade})`;
    ctx.fillText(banner.text, canvas.width / 2, y + h / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

// Draws one shape centred inside a slot of the given canvas.
function drawShapeIn(context, type, slotX, slotY, slot, size) {
    const m = SHAPES[type];
    const w = m[0].length;
    const h = m.length;
    // Trim the empty rows/columns so every shape looks centred.
    let minX = w, maxX = -1, minY = h, maxY = -1;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (m[y][x]) {
                minX = Math.min(minX, x); maxX = Math.max(maxX, x);
                minY = Math.min(minY, y); maxY = Math.max(maxY, y);
            }
        }
    }
    const offX = slotX + (slot - (maxX - minX + 1) * size) / 2 - minX * size;
    const offY = slotY + (slot - (maxY - minY + 1) * size) / 2 - minY * size;
    context.save();
    context.translate(offX, offY);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (m[y][x]) drawCell(context, x, y, CLR[type], size);
        }
    }
    context.restore();
}

function drawNext() {
    nctx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (!nextQueue || !nextQueue.length) return;
    const slots = nextSlots();
    const horizontal = narrowLayout();
    const across = slots[0].slot; // the canvas is one full slot wide (or tall)
    let along = 0;
    nextQueue.slice(0, NEXT_COUNT).forEach((type, i) => {
        const { size, slot } = slots[i];
        const pad = (across - slot) / 2; // centre the smaller slots
        drawShapeIn(nctx, type,
            horizontal ? along : pad,
            horizontal ? pad : along,
            slot, size);
        along += slot;
    });
}

function drawHold() {
    hctx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
    if (!held) return;
    const pc = previewCell();
    drawShapeIn(hctx, held, 0, 0, pc * 4, pc);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

document.addEventListener('keydown', e => {
    if (e.key === 'p' || e.key === 'P') {
        togglePause();
        return;
    }

    if (state !== 'running') {
        if (START_KEYS.has(e.key)) {
            startGame();
            e.preventDefault();
        }
        return;
    }

    switch (e.key) {
        case 'ArrowLeft':  move(-1, 0); draw(); e.preventDefault(); break;
        case 'ArrowRight': move(1, 0);  draw(); e.preventDefault(); break;
        case 'ArrowDown':  if (move(0, 1)) { score += 1; updateHud(); } draw(); e.preventDefault(); break;
        case 'ArrowUp':    rotateCurrent(); e.preventDefault(); break;
        case ' ':          hardDrop(); draw(); e.preventDefault(); break;
        case 'c':
        case 'C':          holdPiece(); e.preventDefault(); break;
    }
});

btnStart.addEventListener('click', () => {
    if (state === 'paused') resumeGame();
    else startGame();
});

// Switching tabs or apps should not cost a game.
document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'running') togglePause();
});

window.addEventListener('resize', fitBoard);
window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
window.addEventListener('load', fitBoard);
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitBoard);

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

function loadBest() {
    let stored = null;
    try {
        stored = localStorage.getItem(BEST_KEY);
        if (stored === null) {
            // Carry over a best score saved by an earlier version of the game.
            const old = localStorage.getItem(OLD_BEST_KEY);
            if (old !== null) {
                stored = old;
                localStorage.setItem(BEST_KEY, old);
            }
        }
    } catch (e) { /* private mode */ }
    return parseInt(stored || '0', 10) || 0;
}

best = loadBest();
board = emptyBoard();
current = null;
bag = [];
nextQueue = [];
nextType = null;
held = null;
holdUsed = false;
score = 0;
lines = 0;
level = 1;
state = 'idle';
updateHud();
fitBoard();
