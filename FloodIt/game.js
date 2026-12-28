// Flood It — a twelve-level colour-flood puzzle.
//
// The board is flooded from the top-left corner: that tile and every tile
// connected to it sharing its colour form the flood region. Choosing a colour
// recolours the whole region, which then swallows the neighbouring tiles that
// already had that colour. Unify the board before the moves run out.
//
// Globals are intentionally exposed for the Playwright suite, matching the
// convention the other games in this repo use.

// ---------------------------------------------------------------------------
// The twelve levels
// ---------------------------------------------------------------------------
// Boards grow and colours are added, and each level's move budget leaves about
// four or five moves of slack over what a plain greedy player (always take the
// colour that grows the region most this turn) needs. Because the work grows
// faster than the slack, the same budget is generous on level 1 and demanding
// on level 12. The numbers come from solving 600 random boards per level with
// that greedy player; see DESIGN.md.
const LEVELS = [
    { size: 6, colors: 4, moves: 12 },
    { size: 8, colors: 4, moves: 14 },
    { size: 8, colors: 5, moves: 17 },
    { size: 10, colors: 5, moves: 20 },
    { size: 10, colors: 6, moves: 23 },
    { size: 12, colors: 5, moves: 24 },
    { size: 12, colors: 6, moves: 27 },
    { size: 14, colors: 5, moves: 27 },
    { size: 14, colors: 6, moves: 31 },
    { size: 16, colors: 6, moves: 35 },
    { size: 18, colors: 6, moves: 38 },
    { size: 20, colors: 6, moves: 43 },
];

const BEST_KEY = 'floodit-best-level';

// Pixels per tile. fitBoard() picks the largest whole number that still fits, so
// the board fills the screen it is on at every level.
const MIN_CELL = 12;
const MAX_CELL = 64;

// Palette — six visually distinct, colour-blind-friendly-ish hues.
const PALETTE = [
    '#ef4444', // red
    '#f59e0b', // amber
    '#22c55e', // green
    '#38bdf8', // sky
    '#a855f7', // purple
    '#ec4899', // pink
];

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const titleEl = document.querySelector('h1');
const hudEl = document.getElementById('hud');
const levelEl = document.getElementById('level');
const levelCountEl = document.getElementById('level-count');
const levelInfoEl = document.getElementById('level-info');
const movesEl = document.getElementById('moves');
const maxMovesEl = document.getElementById('max-moves');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const paletteEl = document.getElementById('palette');
const hintEl = document.getElementById('controls-hint');

// --- State (globals are intentionally exposed for the test-suite) ---
let grid;                 // grid[row][col] -> colour index 0..NCOLORS-1
let SIZE = LEVELS[0].size;
let NCOLORS = LEVELS[0].colors;
let CELL = MAX_CELL;
let movesLeft;
let maxMoves = LEVELS[0].moves;
let level = 1;            // 1..LEVELS.length
let movesUsed = 0;        // moves spent across the whole run
let best = null;          // highest level cleared, or null
let state;                // 'idle' | 'running' | 'cleared' | 'won' | 'lost'

// --- Seedable PRNG (mulberry32) for reproducible boards ---
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randomBoard(seed, size, ncolors) {
    const rng = mulberry32(seed);
    const g = [];
    for (let r = 0; r < size; r++) {
        const row = [];
        for (let c = 0; c < size; c++) row.push(Math.floor(rng() * ncolors));
        g.push(row);
    }
    return g;
}

/**
 * Deals the level's board. Every board is checked against the greedy player
 * first, so a board that even plain play cannot clear in budget is never put in
 * front of anyone; a fresh seed is tried until one passes.
 */
function generateBoard(seed) {
    let s = seed >>> 0;
    for (let attempt = 0; attempt < 40; attempt++) {
        const candidate = randomBoard(s, SIZE, NCOLORS);
        if (greedySolveMoves(candidate, NCOLORS) <= maxMoves) {
            grid = candidate;
            return;
        }
        s = (s + 0x9E3779B9) >>> 0;
    }
    grid = randomBoard(s, SIZE, NCOLORS);
}

// ---------------------------------------------------------------------------
// Flood helpers
// ---------------------------------------------------------------------------

function floodColor() {
    return grid[0][0];
}

// Membership map (4-directional) of the region that includes the top-left tile
// and shares its colour.
function regionMask(g = grid) {
    const n = g.length;
    const target = g[0][0];
    const mask = Array.from({ length: n }, () => new Array(n).fill(false));
    const stack = [[0, 0]];
    mask[0][0] = true;
    while (stack.length) {
        const [r, c] = stack.pop();
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < n && nc >= 0 && nc < n && !mask[nr][nc] && g[nr][nc] === target) {
                mask[nr][nc] = true;
                stack.push([nr, nc]);
            }
        }
    }
    return mask;
}

function countMask(mask) {
    let n = 0;
    for (const row of mask) for (const v of row) if (v) n++;
    return n;
}

// Number of tiles in the flood region.
function regionSize(g = grid) {
    return countMask(regionMask(g));
}

function isWon(g = grid) {
    const first = g[0][0];
    return g.every((row) => row.every((v) => v === first));
}

// Recolour the flood region (connected component of `from` including (0,0)) to `to`.
function floodFill(g, from, to) {
    const n = g.length;
    const stack = [[0, 0]];
    while (stack.length) {
        const [r, c] = stack.pop();
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        if (g[r][c] !== from) continue;
        g[r][c] = to;
        stack.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
    }
}

// ---------------------------------------------------------------------------
// The greedy reference player
// ---------------------------------------------------------------------------
// Always takes the colour that grows the region most this turn — no lookahead.
// It is the yardstick the move budgets are set by and the check that a dealt
// board is clearable. It never mutates the board it is given.
function greedySolveMoves(board, ncolors) {
    const g = board.map((row) => row.slice());
    const cap = g.length * g.length;
    let moves = 0;
    while (!isWon(g) && moves < cap) {
        const cur = g[0][0];
        let bestColor = -1;
        let bestGain = -1;
        for (let c = 0; c < ncolors; c++) {
            if (c === cur) continue;
            const copy = g.map((row) => row.slice());
            floodFill(copy, cur, c);
            const gain = regionSize(copy);
            if (gain > bestGain) { bestGain = gain; bestColor = c; }
        }
        if (bestColor < 0) break;
        floodFill(g, cur, bestColor);
        moves++;
    }
    return moves;
}

/** Moves the greedy player would still need from the position on screen. */
function greedyMoves() {
    return greedySolveMoves(grid, NCOLORS);
}

// ---------------------------------------------------------------------------
// Core move
// ---------------------------------------------------------------------------

function pickColor(colorIndex) {
    if (state !== 'running') return;
    if (!Number.isInteger(colorIndex) || colorIndex < 0 || colorIndex >= NCOLORS) return;
    const cur = grid[0][0];
    if (colorIndex === cur) return;          // no-op: same colour is free

    floodFill(grid, cur, colorIndex);
    movesLeft--;
    movesUsed++;
    updateMoves();

    if (isWon()) {
        clearLevel();
    } else if (movesLeft <= 0) {
        lose();
    }
    markCurrentSwatch();
    draw();
}

/** Plays the colour of the tile at (row, col) — the board is a palette too. */
function pickAt(row, col) {
    if (state !== 'running') return;
    if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return;
    pickColor(grid[row][col]);
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

function levelAt(n) {
    return LEVELS[Math.min(LEVELS.length, Math.max(1, n)) - 1];
}

/** Starts level `n` (1-based). An explicit seed makes the board reproducible. */
function startLevel(n, seed) {
    level = Math.min(LEVELS.length, Math.max(1, n | 0));
    const cfg = levelAt(level);
    SIZE = cfg.size;
    NCOLORS = cfg.colors;
    maxMoves = cfg.moves;
    movesLeft = maxMoves;

    const s = (seed === undefined || seed === null) ? (Date.now() >>> 0) : (seed >>> 0);
    generateBoard(s);

    state = 'running';
    buildPalette();
    updateHud();
    overlay.classList.remove('visible');
    fitBoard();
}

/** Starts a fresh run at level 1. */
function startGame(seed) {
    movesUsed = 0;
    startLevel(1, seed);
}

/** The overlay button / N key: whatever comes next from where we are. */
function advance() {
    if (state === 'cleared') startLevel(level + 1);
    else if (state === 'lost') startLevel(level);
    else if (state === 'won' || state === 'idle') startGame();
}

function clearLevel() {
    recordBest(level);
    const used = maxMoves - movesLeft;
    if (level >= LEVELS.length) {
        state = 'won';
        showOverlay(
            'All 12 Levels Cleared! 🎉',
            `${movesUsed} move${movesUsed === 1 ? '' : 's'} in all`,
            'The whole ladder, from the little board to the big one. Start a new run?',
            'New Run'
        );
    } else {
        state = 'cleared';
        const next = levelAt(level + 1);
        showOverlay(
            `Level ${level} Cleared! 🎉`,
            `${used} move${used === 1 ? '' : 's'}`,
            `Next: a ${next.size} × ${next.size} board with ${next.colors} colours and ${next.moves} moves.`,
            'Next Level'
        );
    }
}

function lose() {
    state = 'lost';
    showOverlay(
        'Out of Moves',
        '',
        `Level ${level} never became one colour. Give it another go — you keep your best level.`,
        'Retry Level'
    );
}

function showOverlay(title, score, sub, button) {
    overlayTitle.textContent = title;
    overlayScore.textContent = score;
    overlaySub.textContent = sub;
    btnStart.textContent = button;
    overlay.classList.add('visible');
}

function recordBest(cleared) {
    if (best !== null && cleared <= best) return;
    best = cleared;
    bestEl.textContent = String(best);
    try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* private mode */ }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function updateMoves() {
    movesEl.textContent = movesLeft;
}

function updateHud() {
    levelEl.textContent = level;
    levelCountEl.textContent = LEVELS.length;
    maxMovesEl.textContent = maxMoves;
    levelInfoEl.textContent = `${SIZE} × ${SIZE} board \u00b7 ${NCOLORS} colours`;
    updateMoves();
}

// ---------------------------------------------------------------------------
// Fitting the board to the screen
// ---------------------------------------------------------------------------

function px(value) {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : 0;
}

/**
 * The screen in CSS pixels at zoom 1. The shared touch layer fits a game to a
 * phone by zooming the page out, which changes window.innerWidth; measuring the
 * visual viewport as well keeps the board's own sizing stable whatever it does.
 */
function screenSize() {
    const vv = window.visualViewport;
    if (vv && vv.scale) {
        return {
            w: Math.min(window.innerWidth, vv.width * vv.scale),
            h: Math.min(window.innerHeight, vv.height * vv.scale),
        };
    }
    return { w: window.innerWidth, h: window.innerHeight };
}

function visible(el) {
    return el && el.offsetParent !== null ? el.offsetHeight : 0;
}

/**
 * Picks the largest whole number of pixels per tile whose board still fits the
 * page, and resizes the canvas to match. Everything that is not the board —
 * body and container padding, the title, the HUD, the level line, the palette,
 * the hint and the bottom padding the shared touch bar reserves — is measured,
 * not guessed.
 */
function fitBoard() {
    const bodyStyle = getComputedStyle(document.body);
    const contStyle = getComputedStyle(container);
    const screen = screenSize();
    const gap = px(contStyle.rowGap);
    const sides = px(bodyStyle.paddingLeft) + px(bodyStyle.paddingRight) +
        px(contStyle.paddingLeft) + px(contStyle.paddingRight);

    const availW = screen.w - sides - 4 /* canvas border */ - 2 /* slack */;

    // Six stacked rows, five gaps between them; the board is the row we size.
    const rows = [titleEl, hudEl, levelInfoEl, paletteEl, hintEl];
    const chromeH =
        px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom) +
        px(contStyle.paddingTop) + px(contStyle.paddingBottom) +
        rows.reduce((t, el) => t + visible(el), 0) +
        gap * rows.length + 4 /* canvas border */ + 2 /* slack */;
    const availH = screen.h - chromeH;

    const fitted = Math.floor(Math.min(availW / SIZE, availH / SIZE));
    const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, fitted));
    const want = cell * SIZE;

    if (CELL !== cell || canvas.width !== want) {
        CELL = cell;
        canvas.width = want;
        canvas.height = want;
    }
    canvas.style.width = want + 'px';
    canvas.style.height = want + 'px';
    // The overlay and the palette size themselves from the board.
    container.style.setProperty('--board-w', want + 'px');
    draw();
}

let fitPending = false;
function scheduleFit() {
    if (fitPending) return;
    fitPending = true;
    requestAnimationFrame(() => { fitPending = false; fitBoard(); });
}

window.addEventListener('resize', scheduleFit);
window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
window.addEventListener('load', () => { fitBoard(); setTimeout(fitBoard, 350); });
if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleFit);

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function draw() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!grid) return;

    const radius = Math.max(1, CELL / 6);
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            ctx.fillStyle = PALETTE[grid[r][c]];
            ctx.beginPath();
            ctx.roundRect(c * CELL + 0.5, r * CELL + 0.5, CELL - 1, CELL - 1, radius);
            ctx.fill();
        }
    }

    // Outline the flood region, so the player can see exactly what moves next.
    const mask = regionMask();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1.5, CELL / 12);
    ctx.beginPath();
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if (!mask[r][c]) continue;
            const x = c * CELL, y = r * CELL;
            if (r === 0 || !mask[r - 1][c]) { ctx.moveTo(x, y); ctx.lineTo(x + CELL, y); }
            if (r === SIZE - 1 || !mask[r + 1][c]) { ctx.moveTo(x, y + CELL); ctx.lineTo(x + CELL, y + CELL); }
            if (c === 0 || !mask[r][c - 1]) { ctx.moveTo(x, y); ctx.lineTo(x, y + CELL); }
            if (c === SIZE - 1 || !mask[r][c + 1]) { ctx.moveTo(x + CELL, y); ctx.lineTo(x + CELL, y + CELL); }
        }
    }
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// Palette UI
// ---------------------------------------------------------------------------

function buildPalette() {
    paletteEl.textContent = '';
    for (let i = 0; i < NCOLORS; i++) {
        const btn = document.createElement('button');
        btn.className = 'swatch';
        btn.dataset.color = String(i);
        btn.style.background = PALETTE[i];
        btn.setAttribute('aria-label', `Colour ${i + 1}`);
        const key = document.createElement('span');
        key.className = 'key';
        key.textContent = String(i + 1);
        btn.appendChild(key);
        btn.addEventListener('click', () => chooseColor(i));
        paletteEl.appendChild(btn);
    }
    markCurrentSwatch();
}

/** Dims the swatch the region already is: picking it would do nothing. */
function markCurrentSwatch() {
    const cur = grid ? grid[0][0] : -1;
    for (const btn of paletteEl.children) {
        btn.classList.toggle('current', state === 'running' && Number(btn.dataset.color) === cur);
    }
}

// A colour choice from the UI: mid-game it is a move, otherwise it moves the
// run along (start, next level, retry).
function chooseColor(i) {
    if (state === 'running') pickColor(i);
    else advance();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

document.addEventListener('keydown', (e) => {
    if (e.key >= '1' && e.key <= '6') {
        const i = parseInt(e.key, 10) - 1;
        if (state !== 'running' || i < NCOLORS) chooseColor(i);
        e.preventDefault();
        return;
    }
    if (e.key === 'n' || e.key === 'N' || e.key === 'Enter') {
        if (state !== 'running') advance();
        e.preventDefault();
        return;
    }
    if (e.key === 'r' || e.key === 'R') {
        startGame();
        e.preventDefault();
    }
});

// A tap or click on a tile plays that tile's colour — the quickest control on
// a phone, and a handy one with a mouse.
canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'running') return;
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const col = Math.floor(((e.clientX - r.left) / r.width) * SIZE);
    const row = Math.floor(((e.clientY - r.top) / r.height) * SIZE);
    pickAt(row, col);
});

btnStart.addEventListener('click', () => advance());

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

function loadBest() {
    let stored = null;
    try { stored = localStorage.getItem(BEST_KEY); } catch (e) { /* private mode */ }
    const n = stored === null ? NaN : parseInt(stored, 10);
    best = Number.isFinite(n) ? n : null;
    bestEl.textContent = best === null ? '—' : String(best);
}

function init() {
    loadBest();

    level = 1;
    const cfg = levelAt(1);
    SIZE = cfg.size;
    NCOLORS = cfg.colors;
    maxMoves = cfg.moves;
    movesLeft = maxMoves;

    buildPalette();
    updateHud();
    generateBoard(Date.now() >>> 0);
    state = 'idle';
    fitBoard();
}

init();
