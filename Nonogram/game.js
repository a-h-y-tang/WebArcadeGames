// Nonogram: the rules. Fill squares until the runs in every row and column are the
// ones its clue gives.
//
// ui.js and draw.js read what is here; refresh(), showScreen() and hideOverlay()
// are in ui.js. The board and its squares are described in solver.js.

const SQUARE_POINTS = 10; // for each filled square in the picture
const SLIP_COST = 10;     // for each wrong square filled, up to half of the picture's points
const HINT_COST = 10;     // besides the points of the squares it fills
const UNDO_LIMIT = 200;

// The journey
let state = 'menu';       // menu, playing, cleared or over
let underway = false;     // there is a journey to go on with
let won = false;          // every picture in it was found
let picture = 1;          // from 1
let paid = [];            // what each picture has paid, or null
let boards = {};          // the boards left part done, by picture number
let earned = null;        // what the last picture paid: { base, slips, hints, total, again }

// The board
let map = null;           // from mapPicture in solver.js
let cells = [];           // EMPTY, FILLED or CROSSED
let given = new Set();    // squares filled by hints: they pay nothing
let slips = 0;            // wrong squares filled, those put right too
let hints = 0;
let undos = [];           // the cells before each change
let stroke = null;        // the run being painted: { from, value, start, last, along }

const score = () => paid.reduce((sum, points) => sum + (points || 0), 0);
const foundCount = () => paid.filter((points) => points !== null).length;
const wrap = (n) => ((n - 1 + PICTURES.length) % PICTURES.length) + 1;

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** Puts a picture's board up, as it was left if this journey has been there. */
function loadPicture(n) {
    picture = n;
    map = mapPicture(PICTURES[n - 1]);
    ({ cells, given, slips, hints } = readBoard(boards[n]));
    if (isSolved()) cells.fill(EMPTY); // only a save edited by hand: it would have been paid for
    undos = [];
    stroke = null;
}

/** Whether the filled squares of a line are just the runs its clue asks for. */
function lineMet(row, index) {
    const runs = clueOf(lineSquares(map.size, row, index).map((i) => cells[i] === FILLED));
    return String(runs) === String((row ? map.rows : map.cols)[index]);
}

const isSolved = () => map.rows.every((_, n) => lineMet(true, n) && lineMet(false, n));
const mistakes = () => cells.filter((cell, i) => cell === FILLED && !map.filled[i]).length;

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

/** Notes the board so that undo can come back to it. */
function remember() {
    undos.push(cells);
    if (undos.length > UNDO_LIMIT) undos.shift();
    cells = [...cells];
}

/** After anything that changes the board. Returns true. */
function settle() {
    if (isSolved()) clearPicture();
    else saveJourney();
    refresh();
    return true;
}

function paint(i) {
    cells[i] = stroke.value;
    if (stroke.value === FILLED && !map.filled[i]) slips++;
}

/**
 * Begins a stroke of filling or crossing. What the first square becomes, every
 * square like it that the stroke passes over becomes too.
 */
function startStroke(i, tool) {
    if (state !== 'playing') return false;
    remember();
    stroke = { from: cells[i], value: cells[i] === tool ? EMPTY : tool, start: i, last: i, along: null };
    paint(i);
    return settle();
}

/** Takes the stroke on towards a square, along the row or column it first set out on. */
function extendStroke(i) {
    if (!stroke || i === stroke.last) return false;
    const { size } = map;
    const [r0, c0] = [Math.floor(stroke.start / size), stroke.start % size];
    const [r, c] = [Math.floor(i / size), i % size];
    if (!stroke.along) stroke.along = Math.abs(c - c0) >= Math.abs(r - r0) ? 'row' : 'column';
    const to = stroke.along === 'row' ? r0 * size + c : r * size + c0;
    const step = (stroke.along === 'row' ? 1 : size) * Math.sign(to - stroke.last);

    let changed = false;
    while (stroke.last !== to) {
        stroke.last += step;
        if (cells[stroke.last] !== stroke.from) continue;
        paint(stroke.last);
        changed = true;
    }
    return changed && settle();
}

function endStroke() {
    stroke = null;
}

function toggle(i, tool) {
    const done = startStroke(i, tool);
    endStroke();
    return done;
}

// Each of these returns whether it changed anything.

const toggleFill = (i) => toggle(i, FILLED);
const toggleCross = (i) => toggle(i, CROSSED);

function undo() {
    if (state !== 'playing' || !undos.length) return false;
    endStroke();
    cells = undos.pop();
    return settle();
}

function restartPicture() {
    if (state !== 'playing' || cells.every((cell) => cell === EMPTY)) return false;
    endStroke();
    remember();
    cells.fill(EMPTY);
    return settle();
}

/**
 * Empties every square that is not right or, if nothing is wrong, settles one line
 * by reasoning. Returns what it did: { kind: 'wrong' }, or { kind: 'line' } with
 * what findLine() found, or null.
 */
function giveHint() {
    if (state !== 'playing') return null;
    endStroke();
    const isWrong = (cell, i) => cell !== EMPTY && (cell === FILLED) !== map.filled[i];
    const wrong = cells.some(isWrong);
    const line = wrong ? null : findLine(map, cells);
    if (!wrong && !line) return null;

    remember();
    hints++;
    if (wrong) {
        cells = cells.map((cell, i) => (isWrong(cell, i) ? EMPTY : cell));
    } else {
        line.set.forEach((i, k) => {
            cells[i] = line.values[k];
            if (cells[i] === FILLED) given.add(i);
        });
    }
    settle();
    return wrong ? { kind: 'wrong' } : { kind: 'line', ...line };
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

function startJourney(n) {
    paid = PICTURES.map(() => null);
    boards = {};
    won = false;
    earned = null;
    underway = true;
    loadPicture(n);
    resumeJourney();
}

function resumeJourney() {
    state = 'playing';
    saveJourney();
    hideOverlay();
    refresh();
}

/** Keeps the board in hand, unless nothing has happened on it. */
function stashBoard() {
    delete boards[picture];
    if (slips || hints || cells.some((cell) => cell !== EMPTY)) {
        boards[picture] = { cells: cells.join(''), given: [...given], slips, hints };
    }
}

function goToPicture(n) {
    if (state !== 'cleared') stashBoard();
    loadPicture(n);
    resumeJourney();
}

/** The next picture this journey has not found, or 0 when there is none. */
function nextToFind() {
    for (let k = 1; k <= PICTURES.length; k++) {
        const n = wrap(picture + k);
        if (paid[n - 1] === null) return n;
    }
    return 0;
}

function clearPicture() {
    endStroke();
    const base = (map.total - given.size) * SQUARE_POINTS;
    const lost = Math.min(slips * SLIP_COST, base / 2);
    const total = Math.max(0, base - lost - hints * HINT_COST);
    const again = paid[picture - 1] !== null;
    earned = { base, slips: lost, hints: base - lost - total, total, again };
    if (!again) paid[picture - 1] = total;
    delete boards[picture];
    keepFound(PICTURES[picture - 1].name, total);

    if (!nextToFind()) {
        won = true;
        endJourney();
    } else {
        state = 'cleared';
        saveJourney();
        showScreen('cleared');
    }
}

function endJourney() {
    underway = false;
    state = 'over';
    store.set(JOURNEY_KEY, '');
    showScreen('over');
    refresh();
}

function saveJourney() {
    if (!underway) return;
    // A picture that has been found is paid for: the save is at the next one.
    if (state !== 'cleared') stashBoard();
    store.setJSON(JOURNEY_KEY, { picture: state === 'cleared' ? nextToFind() : picture, paid, boards });
}

/** A saved board made safe to play on the picture in `map`. */
function readBoard(saved) {
    const { size, filled } = map;
    const clean = { cells: Array(size * size).fill(EMPTY), given: new Set(), slips: 0, hints: 0 };
    if (!saved || typeof saved !== 'object') return clean;
    if (typeof saved.cells === 'string' && saved.cells.length === clean.cells.length && /^[012]*$/.test(saved.cells)) {
        clean.cells = [...saved.cells].map(Number);
    }
    if (Array.isArray(saved.given)) clean.given = new Set(saved.given.filter((i) => isCount(i) && filled[i]));
    if (isCount(saved.slips)) clean.slips = saved.slips;
    if (isCount(saved.hints)) clean.hints = saved.hints;
    return clean;
}

/** Puts the saved journey back, if there is one. Points no picture could have paid are dropped. */
function restoreJourney() {
    const saved = loadJourney();
    if (!saved || !isPicture(saved.picture)) return;
    const from = Array.isArray(saved.paid) ? saved.paid : [];
    paid = PICTURES.map((p, i) => (isCount(from[i]) && from[i] <= mapPicture(p).total * SQUARE_POINTS ? from[i] : null));
    if (!paid.includes(null)) return; // such a journey would be over
    boards = saved.boards && typeof saved.boards === 'object' ? { ...saved.boards } : {};
    underway = true;
    loadPicture(saved.picture);
}
