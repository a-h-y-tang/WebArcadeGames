// ---------------------------------------------------------------------------
// Hitori — shade cells until no number repeats in a line.
//
// The rules, the solver and the puzzles are in logic.js. This file holds the
// player's marks, input, saving and drawing. Both are classic scripts, so the
// Playwright suite reaches everything as plain globals. Nothing is animated:
// the board is redrawn only when something changes.
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);

// --- DOM ---
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const container = $('container');
const statusEl = $('status');
const overlay = $('overlay');

// --- State (module scope, read by the tests) ---
let puzzleIndex = 0;
let grid;                  // the current puzzle's numbers
let N;                     // its size
let shade;                 // N×N of WHITE / BLACK / CIRCLE — the player's marks
let solved = false;
let history = [];          // earlier copies of `shade`, newest last
let circleMode = false;    // a plain click circles instead of shading
let cursor = { r: 0, c: 0, on: false };   // keyboard cursor, hidden until used
let hintStep = null;       // the last hint, while it is on show
let hintsUsed = 0;         // on this puzzle, this visit
const done = new Set();    // indexes of puzzles ever solved
const marks = {};          // puzzle index -> saved marks, one digit per cell

// --- Layout, in CSS pixels ---
const MARGIN = 6;
const MAX_BOARD = 620;
let boardSize = 420;
let cell;

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------
const SAVE_KEY = 'hitori-save';

function save() {
    marks[puzzleIndex] = shade.flat().join('');
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ index: puzzleIndex, done: [...done], marks }));
    } catch (_) { /* storage is full or blocked: play on without saving */ }
}

function restore() {
    let data = null;
    try {
        data = JSON.parse(localStorage.getItem(SAVE_KEY));
    } catch (_) { /* blocked, or not JSON */ }
    if (!data || typeof data !== 'object') return 0;
    const known = (i) => Number.isInteger(i) && i >= 0 && i < PUZZLES.length;
    if (Array.isArray(data.done)) data.done.filter(known).forEach((i) => done.add(i));
    PUZZLES.forEach((p, i) => {
        const text = data.marks && data.marks[i];
        if (typeof text === 'string' && /^[012]+$/.test(text) && text.length === p.grid.length ** 2) marks[i] = text;
    });
    return known(data.index) ? data.index : 0;
}

// ---------------------------------------------------------------------------
// Board actions
// ---------------------------------------------------------------------------
function loadPuzzle(index) {
    puzzleIndex = (index + PUZZLES.length) % PUZZLES.length;
    grid = PUZZLES[puzzleIndex].grid;
    N = grid.length;
    const text = marks[puzzleIndex];
    shade = blankShade(N).map((row, r) => row.map((v, c) => (text ? Number(text[r * N + c]) : v)));
    solved = isSolved(grid, shade);
    history = [];
    hintStep = null;
    hintsUsed = 0;
    cursor = { r: 0, c: 0, on: cursor.on };
    overlay.classList.remove('visible');
    save();
    fitBoard();
}

/** Makes one change to the marks: remembers the old ones, checks, saves, draws. */
function change(edit) {
    history.push(shade.map((row) => row.slice()));
    edit();
    hintStep = null;
    afterChange();
}

function afterChange() {
    solved = isSolved(grid, shade);
    if (solved) {
        done.add(puzzleIndex);
        showSolved();
    }
    save();
    render();
}

function mark(r, c, value) {
    if (solved || r < 0 || c < 0 || r >= N || c >= N) return;
    change(() => { shade[r][c] = shade[r][c] === value ? WHITE : value; });
}

const toggleCell = (r, c) => mark(r, c, BLACK);
const toggleCircle = (r, c) => mark(r, c, CIRCLE);

function undo() {
    if (solved || !history.length) return;
    shade = history.pop();
    hintStep = null;
    afterChange();
}

function resetPuzzle() {
    overlay.classList.remove('visible');
    if (shade.flat().every((v) => v === WHITE)) return;
    if (solved) {
        // A finished board starts afresh: undoing back into it makes no sense.
        shade = blankShade(N);
        history = [];
        hintStep = null;
        hintsUsed = 0;
        afterChange();
    } else {
        change(() => { shade = blankShade(N); });
    }
}

/** The next puzzle still to be solved. If all are done, the next one, to play again. */
function nextPuzzle() {
    for (let i = 1; i < PUZZLES.length; i++) {
        const at = (puzzleIndex + i) % PUZZLES.length;
        if (!done.has(at)) { loadPuzzle(at); return; }
    }
    loadPuzzle(puzzleIndex + 1);
    if (solved) resetPuzzle();
}

function setCircleMode(on) {
    circleMode = on;
    $('btn-circle').setAttribute('aria-pressed', String(on));
}

/** Clears a wrong mark if there is one, otherwise makes the next provable mark. */
function hint() {
    if (solved) return;
    const answer = PUZZLES[puzzleIndex].solution;
    let step = null;
    for (let r = 0; r < N && !step; r++) {
        for (let c = 0; c < N && !step; c++) {
            if (shade[r][c] !== WHITE && (shade[r][c] === BLACK) !== (answer[r][c] === BLACK)) {
                step = { r, c, value: WHITE, from: [], why: 'That mark was a mistake, so it is cleared.' };
            }
        }
    }
    if (!step) {
        // Cells beside a shaded one are plainly white. Skip those, so that a
        // hint always says something worth knowing.
        const known = shade.map((row) => row.slice());
        while ((step = nextStep(grid, known)) && step.rule === 'beside') known[step.r][step.c] = step.value;
    }
    if (!step) return;
    hintsUsed++;
    change(() => { shade[step.r][step.c] = step.value; });
    hintStep = step;
    render();
}

// ---------------------------------------------------------------------------
// Words around the board
// ---------------------------------------------------------------------------
function statusText() {
    if (solved) return 'Solved!';
    if (hintStep) return `Row ${hintStep.r + 1}, column ${hintStep.c + 1}. ${hintStep.why}`;
    if (adjacentBlacks(shade).size) return 'Shaded cells must not touch side to side.';
    const lost = cutOff(shade).size;
    if (lost) return `${lost} white cell${lost === 1 ? ' is' : 's are'} cut off from the rest.`;
    return `${duplicateWhites(grid, shade).size} repeated numbers left.`;
}

function renderText() {
    $('puzzle-label').textContent = `Puzzle ${puzzleIndex + 1} / ${PUZZLES.length}`;
    $('puzzle-note').textContent = `${N} × ${N} · ${PUZZLES[puzzleIndex].level}${done.has(puzzleIndex) ? ' ✓' : ''}`;
    statusEl.textContent = statusText();
    statusEl.classList.toggle('solved', solved);
    $('btn-undo').disabled = solved || !history.length;
    $('btn-hint').disabled = solved;
    $('btn-circle').disabled = solved;

    const what = ['white', 'shaded', 'circled'][shade[cursor.r][cursor.c]];
    canvas.setAttribute('aria-label', cursor.on
        ? `Row ${cursor.r + 1}, column ${cursor.c + 1}: ${grid[cursor.r][cursor.c]}, ${what}`
        : `Hitori board, ${N} by ${N}`);
}

function showSolved() {
    const all = done.size === PUZZLES.length;
    $('overlay-title').textContent = all ? 'All twelve solved!' : 'Solved!';
    const how = hintsUsed ? `with ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'}` : 'without a hint';
    $('overlay-sub').textContent = `Puzzle ${puzzleIndex + 1}, ${how}.` +
        (all ? '' : ` ${done.size} of ${PUZZLES.length} done.`);
    $('btn-new').textContent = all ? 'Play them again' : 'Next puzzle';
    overlay.classList.add('visible');
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function cellCentre(r, c) {
    return { x: MARGIN + (c + 0.5) * cell, y: MARGIN + (r + 0.5) * cell };
}

function render() {
    ctx.clearRect(0, 0, boardSize, boardSize);
    const repeats = duplicateWhites(grid, shade);
    const touching = adjacentBlacks(shade);
    const lost = cutOff(shade);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.floor(cell * 0.48)}px "Segoe UI", system-ui, sans-serif`;

    const ring = (r, c, colour, inset, width) => {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.strokeRect(MARGIN + c * cell + inset, MARGIN + r * cell + inset, cell - 2 * inset, cell - 2 * inset);
    };

    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            const key = keyOf(r, c);
            const black = shade[r][c] === BLACK;
            const { x, y } = cellCentre(r, c);

            ctx.fillStyle = black ? '#1c222b' : lost.has(key) ? '#a9c4e8' : '#f3ede0';
            ctx.fillRect(x - cell / 2, y - cell / 2, cell, cell);
            ring(r, c, '#8a8577', 0, 1);

            if (shade[r][c] === CIRCLE) {
                ctx.strokeStyle = '#2f7d4f';
                ctx.lineWidth = Math.max(1.5, cell * 0.045);
                ctx.beginPath();
                ctx.arc(x, y, cell * 0.37, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.fillStyle = black ? '#6b7482' : repeats.has(key) ? '#b3261e' : '#1a1a1a';
            ctx.fillText(String(grid[r][c]), x, y + cell * 0.03);

            if (touching.has(key)) ring(r, c, '#e5534b', 3, 3);
        }
    }

    ctx.strokeStyle = '#c9c3b3';
    ctx.lineWidth = 2;
    ctx.strokeRect(MARGIN, MARGIN, cell * N, cell * N);

    if (hintStep) {
        for (const [r, c] of hintStep.from) ring(r, c, '#d8902a', 2.5, 2);
        ring(hintStep.r, hintStep.c, '#d8902a', 2.5, 5);
    }
    if (cursor.on && !solved) ring(cursor.r, cursor.c, '#3b82f6', 1, 3);
    renderText();
}

/** Sizes the board to the largest square that leaves everything else in view. */
function fitBoard() {
    const wide = innerWidth > innerHeight && innerHeight < 620;
    container.classList.toggle('wide', wide);
    const pad = parseFloat(getComputedStyle(document.body).paddingLeft) * 2;
    let room = Math.min(innerWidth - pad, MAX_BOARD);
    if (wide) {
        room = Math.min(innerHeight - pad, innerWidth - pad - $('panel-width').offsetWidth);
    } else {
        // The fixed rows around the board. #rules counts only as its closed summary.
        const gap = parseFloat(getComputedStyle(container).rowGap);
        const rows = [document.querySelector('h1'), $('hud'), statusEl, $('controls'), document.querySelector('#rules summary')];
        const used = rows.reduce((sum, el) => sum + (el.offsetHeight ? el.offsetHeight + gap : 0), 0);
        room = Math.min(room, innerHeight - pad - used);
    }
    boardSize = Math.max(200, Math.floor(room));
    cell = (boardSize - 2 * MARGIN) / N;
    container.style.setProperty('--board', boardSize + 'px');

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(boardSize * dpr);
    canvas.height = canvas.width;
    ctx.setTransform(canvas.width / boardSize, 0, 0, canvas.width / boardSize, 0, 0);
    render();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

/** The [row, col] at a point given in CSS pixels from the canvas corner, or null. */
function cellAt(x, y) {
    const c = Math.floor((x - MARGIN) / cell);
    const r = Math.floor((y - MARGIN) / cell);
    return r < 0 || c < 0 || r >= N || c >= N ? null : [r, c];
}

function onPointer(e, action) {
    const box = canvas.getBoundingClientRect();
    const at = cellAt(e.clientX - box.left, e.clientY - box.top);
    cursor.on = false;
    if (!at) return;
    cursor.r = at[0];
    cursor.c = at[1];
    action(at[0], at[1]);
}

canvas.addEventListener('click', (e) => onPointer(e, circleMode ? toggleCircle : toggleCell));
canvas.addEventListener('contextmenu', (e) => {     // right-click, or a long press on a phone
    e.preventDefault();
    onPointer(e, toggleCircle);
});

const ARROW_MOVES = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

document.addEventListener('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.altKey || e.ctrlKey || e.metaKey) {
        if (key === 'z' && !e.altKey && !e.shiftKey) { e.preventDefault(); undo(); }
        return;
    }
    if (ARROW_MOVES[key]) {
        e.preventDefault();
        if (cursor.on) {
            const [dr, dc] = ARROW_MOVES[key];
            cursor.r = Math.min(N - 1, Math.max(0, cursor.r + dr));
            cursor.c = Math.min(N - 1, Math.max(0, cursor.c + dc));
        }
        cursor.on = true;
        canvas.focus({ preventScroll: true });
        render();
        return;
    }
    if (e.repeat) return;
    if (key === ' ' || key === 'Enter') {
        // On a button or the rules, these keys belong to that control.
        if (e.target.closest && e.target.closest('button, summary')) return;
        e.preventDefault();
        if (solved && overlay.classList.contains('visible')) nextPuzzle();
        else if (cursor.on) toggleCell(cursor.r, cursor.c);
    } else if (key === 'x' && cursor.on) toggleCircle(cursor.r, cursor.c);
    else if (key === 'u') undo();
    else if (key === 'h') hint();
    else if (key === 'r') resetPuzzle();
});

$('btn-prev').addEventListener('click', () => loadPuzzle(puzzleIndex - 1));
$('btn-next').addEventListener('click', () => loadPuzzle(puzzleIndex + 1));
$('btn-new').addEventListener('click', nextPuzzle);
$('btn-undo').addEventListener('click', undo);
$('btn-circle').addEventListener('click', () => setCircleMode(!circleMode));
$('btn-hint').addEventListener('click', hint);
$('btn-reset').addEventListener('click', resetPuzzle);

window.addEventListener('resize', fitBoard);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
loadPuzzle(restore());
