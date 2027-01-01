// Futoshiki: the rules. Every row and column holds each number once, and every sign
// between two squares points at the smaller of them.
//
// Squares are numbered along the rows from 0. ui.js and draw.js read what is here;
// refresh(), showScreen() and hideOverlay() are in ui.js.

const FILL_POINTS = 50; // for each square that was empty
const CARE_POINTS = 50; // for each such square, if no number was written in vain
const EXTRA_COST = 10;  // for each number written over the fewest, from care only
const HINT_COST = 100;
const UNDO_LIMIT = 200;

// The journey
let state = 'menu';     // menu, playing, cleared or over
let underway = false;   // there is a journey to go on with
let won = false;        // it went all the way
let board = 1;          // from 1
let score = 0;
let reached = loadReached();
let earned = null;      // what the last board paid: { fill, care, hints, total }

// The board
let size = 0;
let map = null;         // its lines and signs, from mapBoard in solver.js
let givens = [];        // the numbers printed on it, 0 where there is none
let answer = [];
let numbers = [];       // what is on it now, 0 for an empty square
let notes = [];         // for each square, a set of bits as in solver.js
let fixed = new Set();  // squares filled by a hint: they stay
let written = 0;        // numbers the player has written, those rubbed out again too
let hints = 0;
let undos = [];         // { numbers, notes } before each change

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

function loadBoard(n) {
    let less;
    board = n;
    ({ size, givens, less } = readBoard(BOARDS[n - 1]));
    map = mapBoard(size, less);
    answer = solveBoard(map, givens);
    numbers = givens.slice();
    notes = givens.map(() => 0);
    fixed = new Set();
    written = 0;
    hints = 0;
    undos = [];
}

const isNumber = (v) => Number.isInteger(v) && v >= 1 && v <= size;
/** Whether the player may write on a square. */
const isFree = (i) => givens[i] === 0 && !fixed.has(i);
const isRepeated = (i) => numbers[i] > 0 && map.peers[i].some((j) => numbers[j] === numbers[i]);
/** Whether a sign stands between two numbers that make it untrue. */
const isBroken = ([a, b]) => numbers[a] > 0 && numbers[b] > 0 && numbers[a] >= numbers[b];
const isWrong = (i) => isRepeated(i) || map.less.some((sign) => sign.includes(i) && isBroken(sign));
const leftCount = () => numbers.filter((v) => !v).length;
const isSolved = () => !leftCount() && !numbers.some((_, i) => isWrong(i));

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

/** Notes the board so that undo can come back to it. The lists are replaced by copies. */
function remember() {
    undos.push({ numbers, notes });
    if (undos.length > UNDO_LIMIT) undos.shift();
    numbers = numbers.slice();
    notes = notes.slice();
}

/** Puts a number on the board and out of the notes it settles. */
function place(i, v) {
    numbers[i] = v;
    notes[i] = 0;
    for (const j of map.peers[i]) notes[j] &= ~bit(v);
}

/** After anything that changes the board: finish it if it is done, and save. Returns true. */
function settle() {
    if (isSolved()) clearBoard();
    else saveJourney();
    refresh();
    return true;
}

// Each move returns whether it changed anything.

function writeNumber(i, v) {
    if (state !== 'playing' || !isFree(i) || !isNumber(v) || numbers[i] === v) return false;
    remember();
    place(i, v);
    written++;
    return settle();
}

function toggleNote(i, v) {
    if (state !== 'playing' || !isFree(i) || !isNumber(v) || numbers[i]) return false;
    remember();
    notes[i] ^= bit(v);
    return settle();
}

/** Rubs out the number on a square, or its notes. */
function erase(i) {
    if (state !== 'playing' || !isFree(i) || (!numbers[i] && !notes[i])) return false;
    remember();
    numbers[i] = 0;
    notes[i] = 0;
    return settle();
}

function undo() {
    if (state !== 'playing' || !undos.length) return false;
    ({ numbers, notes } = undos.pop());
    return settle();
}

/** Clears everything but the numbers given and those set by hints. */
function restartBoard() {
    if (state !== 'playing' || !numbers.some((v, i) => isFree(i) && (v || notes[i]))) return false;
    remember();
    numbers = numbers.map((v, i) => (isFree(i) ? 0 : v));
    notes.fill(0);
    return settle();
}

/**
 * Takes away every number that is not right or, if none is wrong, reasons its way to
 * one more and sets it for good. Returns what it did: { kind: 'wrong', count } or
 * what findNumber() found.
 */
function giveHint() {
    if (state !== 'playing') return null;
    const wrong = numbers.flatMap((v, i) => (v && v !== answer[i] ? [i] : []));
    const found = wrong.length ? { kind: 'wrong', count: wrong.length } : findNumber(map, numbers);
    if (!found) return null;

    remember();
    for (const i of wrong) numbers[i] = 0;
    if (!wrong.length) {
        place(found.square, found.value);
        fixed.add(found.square);
    }
    hints++;
    undos = []; // there is no going back to before a hint
    settle();
    return found;
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

function startJourney(n) {
    loadBoard(n);
    score = 0;
    won = false;
    earned = null;
    underway = true;
    resumeJourney();
}

function resumeJourney() {
    state = 'playing';
    saveJourney();
    hideOverlay();
    refresh();
}

function nextBoard() {
    loadBoard(board + 1);
    resumeJourney();
}

const emptyAtFirst = (list) => list.filter((v) => !v).length;

function clearBoard() {
    const squares = emptyAtFirst(givens);
    const extra = Math.max(0, written - (squares - fixed.size));
    const fill = squares * FILL_POINTS;
    const care = Math.max(0, squares * CARE_POINTS - extra * EXTRA_COST);
    const total = Math.max(0, fill + care - hints * HINT_COST);
    earned = { fill, care, hints: fill + care - total, total };
    score += total;
    keepBest(board, total);
    // Read again, as another tab may have gone further.
    reached = Math.max(reached, loadReached(), Math.min(board + 1, BOARDS.length));
    store.set(REACHED_KEY, reached);

    if (board === BOARDS.length) {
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

/** The most a journey can have earned before it comes to a board. */
const mostBefore = (n) => BOARDS.slice(0, n - 1)
    .reduce((sum, b) => sum + emptyAtFirst(readBoard(b).givens) * (FILL_POINTS + CARE_POINTS), 0);

function saveJourney() {
    if (!underway) return;
    // A board that has been finished is paid for: the save is at the start of the next.
    const now = state === 'cleared'
        ? { board: board + 1, written: 0, hints: 0, numbers: [], notes: [], fixed: [] }
        : { board, written, hints, numbers, notes, fixed: [...fixed] };
    store.set(JOURNEY_KEY, JSON.stringify({ ...now, score }));
}

/** Puts the saved journey back on the board, if there is one that could have happened. */
function restoreJourney() {
    const saved = loadJourney();
    if (!saved || !isBoard(saved.board) || !isCount(saved.score) || saved.score > mostBefore(saved.board)) return;
    loadBoard(saved.board);
    score = saved.score;
    underway = true;

    const list = (key) => (Array.isArray(saved[key]) ? saved[key] : []);
    numbers = givens.map((v, i) => v || (isNumber(list('numbers')[i]) ? list('numbers')[i] : 0));
    if (isSolved()) numbers = givens.slice(); // it would have been paid for already
    const all = every(size);
    notes = givens.map((_, i) => {
        const bits = list('notes')[i];
        return !numbers[i] && isCount(bits) && bits <= all && (bits & ~all) === 0 ? bits : 0;
    });
    fixed = new Set(list('fixed').filter((i) => givens[i] === 0 && numbers[i] === answer[i]));
    const own = numbers.filter((v, i) => v && isFree(i)).length;
    written = Math.max(isCount(saved.written) ? saved.written : 0, own);
    hints = Math.max(isCount(saved.hints) ? saved.hints : 0, fixed.size);
}
