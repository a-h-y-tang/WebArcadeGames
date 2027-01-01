// Kakuro: the rules. Every run of white squares, across or down, adds up to the sum
// printed in the black cell before it, and holds no number twice.
//
// Cells are numbered along the rows from 0, black ones too. ui.js and draw.js read what is here;
// refresh(), showScreen() and hideOverlay() are in ui.js.

const FILL_POINTS = 50; // for each white square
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
let earned = null;      // what the last board paid: { fill, care, hints, total, record }

// The board
let size = 0;
let map = null;         // its squares and runs, from readBoard in boards.js
let answer = [];
let numbers = [];       // what is on it now, 0 for an empty square or a black cell
let notes = [];         // for each square, a set of bits as in solver.js
let fixed = new Set();  // squares filled by a hint: they stay
let written = 0;        // numbers the player has written, those rubbed out again too
let hints = 0;
let elapsed = 0;        // seconds spent on this board
let undos = [];         // { numbers, notes } before each change

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

function loadBoard(n) {
    board = n;
    ({ size, answer, map } = readBoard(BOARDS[n - 1]));
    numbers = answer.map(() => 0);
    notes = answer.map(() => 0);
    fixed = new Set();
    written = 0;
    hints = 0;
    elapsed = 0;
    undos = [];
}

const isNumber = (v) => Number.isInteger(v) && v >= 1 && v <= 9;
const isSquare = (i) => map.squares.includes(i);
/** Whether the player may write on a square. */
const isFree = (i) => isSquare(i) && !fixed.has(i);
const isRepeated = (i) => numbers[i] > 0 && map.peers[i].some((j) => numbers[j] === numbers[i]);
const totalOf = (run) => run.squares.reduce((sum, i) => sum + numbers[i], 0);
const emptyIn = (squares) => squares.filter((i) => !numbers[i]).length;
/** Whether a run is over its sum, or full and under it. */
const isBroken = (run) => totalOf(run) > run.sum || (!emptyIn(run.squares) && totalOf(run) < run.sum);
const runsOf = (i) => [map.across[i], map.down[i]];
const isWrong = (i) => isRepeated(i) || runsOf(i).some(isBroken);
/** Whether both runs of a square are full and right. */
const isDone = (i) => runsOf(i).every(({ squares }) => !emptyIn(squares) && !squares.some(isWrong));
const isSolved = () => !emptyIn(map.squares) && !map.squares.some(isWrong);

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

/** The clock goes only while a board is being played. */
function tick(seconds) {
    if (state === 'playing') elapsed += seconds;
}

/** Clears everything but the numbers set by hints. */
function restartBoard() {
    if (state !== 'playing' || !numbers.some((v, i) => isFree(i) && (v || notes[i]))) return false;
    remember();
    numbers = numbers.map((v, i) => (isFree(i) ? 0 : v));
    notes.fill(0);
    return settle();
}

/**
 * Takes away every number that is not right or, if none is wrong, reasons its way to
 * one more and sets it for good. Returns what it did: { kind: 'wrong', squares } or
 * what findNumber() found.
 */
function giveHint() {
    if (state !== 'playing') return null;
    const wrong = numbers.flatMap((v, i) => (v && v !== answer[i] ? [i] : []));
    const found = wrong.length ? { kind: 'wrong', squares: wrong } : findNumber(map, numbers);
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

function clearBoard() {
    const squares = map.squares.length;
    const extra = Math.max(0, written - (squares - fixed.size));
    const fill = squares * FILL_POINTS;
    const care = Math.max(0, squares * CARE_POINTS - extra * EXTRA_COST);
    const total = Math.max(0, fill + care - hints * HINT_COST);
    score += total;
    keepRecord(POINTS_KEY, board, total, Math.max);
    const seconds = Math.floor(elapsed);
    const before = loadRecords(TIMES_KEY)[board - 1];
    const record = !hints && (before === null || seconds < before); // a time with hints is not one to beat
    if (record) keepRecord(TIMES_KEY, board, seconds, Math.min);
    earned = { fill, care, hints: fill + care - total, total, record };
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
    .reduce((sum, b) => sum + readBoard(b).map.squares.length * (FILL_POINTS + CARE_POINTS), 0);

function saveJourney() {
    if (!underway) return;
    // A board that has been finished is paid for: the save is at the start of the next.
    const now = state === 'cleared'
        ? { board: board + 1, written: 0, hints: 0, elapsed: 0, numbers: [], notes: [], fixed: [] }
        : { board, written, hints, elapsed, numbers, notes, fixed: [...fixed] };
    store.set(JOURNEY_KEY, JSON.stringify({ ...now, score }));
}

/** Puts the saved journey back on the board, if there is one that could have happened. */
function restoreJourney() {
    underway = false;
    score = 0;
    reached = Math.max(reached, loadReached());
    const saved = loadJourney();
    if (!saved || !isBoard(saved.board) || !isCount(saved.score) || saved.score > mostBefore(saved.board)) return;
    loadBoard(saved.board);
    score = saved.score;
    underway = true;

    const list = (key) => (Array.isArray(saved[key]) ? saved[key] : []);
    numbers = numbers.map((_, i) => (isSquare(i) && isNumber(list('numbers')[i]) ? list('numbers')[i] : 0));
    if (isSolved()) numbers.fill(0); // it would have been paid for already
    notes = notes.map((_, i) => {
        const bits = list('notes')[i];
        return isSquare(i) && !numbers[i] && isCount(bits) && bits <= EVERY && (bits & ~EVERY) === 0 ? bits : 0;
    });
    fixed = new Set(list('fixed').filter((i) => isSquare(i) && numbers[i] === answer[i]));
    const own = numbers.filter((v, i) => v && isFree(i)).length;
    written = Math.max(isCount(saved.written) ? saved.written : 0, own);
    hints = Math.max(isCount(saved.hints) ? saved.hints : 0, fixed.size);
    elapsed = saved.elapsed >= 0 && Number.isFinite(saved.elapsed) ? saved.elapsed : 0;
}
