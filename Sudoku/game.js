// Sudoku: the rules. Every row, column and 3×3 box holds each of 1 to 9 once.
//
// ui.js and draw.js read what is here; refresh(), showScreen() and hideOverlay() are
// in ui.js.

const EXTRA_COST = 10; // for each number written over the fewest needed
const HINT_SHARE = 10; // a hint costs a tenth of what the grade is worth
const UNDO_LIMIT = 200;

let state = 'menu';     // menu, playing or solved
let level = 1;          // which puzzle, from 1
let givens = [];        // the numbers printed on the board, 0 where there is none
let answer = [];
let numbers = [];       // what is on it now, 0 for an empty square
let notes = [];         // for each square, a set of bits as in solver.js
let fixed = new Set();  // squares filled by a hint: they stay
let written = 0;        // numbers the player has written, those rubbed out again too
let hints = 0;
let elapsed = 0;        // seconds played
let undos = [];         // { numbers, notes } before each change
let earned = null;      // what the last puzzle paid: { worth, speed, extra, hints, total }

const gradeOf = (n) => GRADES[Math.floor((n - 1) / PER_GRADE)];
const levelName = (n) => `${gradeOf(n).name} ${((n - 1) % PER_GRADE) + 1}`;
const readSquares = (text) => [...text].map(Number);

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

const isNumber = (v) => Number.isInteger(v) && v >= 1 && v <= 9;
/** Whether the player may write on a square. */
const isFree = (i) => givens[i] === 0 && !fixed.has(i);
/** Whether the number on a square is repeated in its row, column or box. */
const isWrong = (i) => numbers[i] > 0 && PEERS[i].some((j) => numbers[j] === numbers[i]);
const leftCount = () => numbers.filter((v) => !v).length;
const isSolved = () => !numbers.includes(0) && !numbers.some((_, i) => isWrong(i));

// ---------------------------------------------------------------------------
// Starting and saving
// ---------------------------------------------------------------------------

function shuffle(list) {
    const mixed = list.slice();
    for (let i = mixed.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    return mixed;
}

/** The same puzzle laid out another way. It takes the same reasoning, and has one answer still. */
function rearrange(squares) {
    const renamed = [0, ...shuffle(DIGITS)];
    const mixLines = () => shuffle([0, 1, 2]).flatMap((band) => shuffle([0, 1, 2]).map((k) => band * 3 + k));
    const [rows, columns] = [mixLines(), mixLines()];
    const turned = Math.random() < 0.5;
    return squares.map((_, i) => {
        const [r, c] = [rows[rowOf(i)], columns[columnOf(i)]];
        return renamed[squares[turned ? c * 9 + r : r * 9 + c]];
    });
}

/** Puts a puzzle on the board as it is at the start. */
function setBoard(n, squares, solved) {
    level = n;
    givens = squares;
    answer = solved;
    numbers = givens.slice();
    notes = givens.map(() => 0);
    fixed = new Set();
    written = 0;
    hints = 0;
    elapsed = 0;
    undos = [];
    earned = null;
}

function beginPlay() {
    state = 'playing';
    store.set(LEVEL_KEY, level);
    saveGame();
    hideOverlay();
    refresh();
}

function startLevel(n, squares = rearrange(readSquares(PUZZLES[n - 1].squares))) {
    setBoard(n, squares, solveBoard(squares));
    beginPlay();
}

/** Goes on with a puzzle that was begun, or starts it if there is no sound save of it. */
function continueLevel(n) {
    if (restoreGame(n)) beginPlay();
    else startLevel(n);
}

function saveGame() {
    if (state !== 'playing') return;
    keepGame(level, { givens: givens.join(''), numbers: numbers.join(''), notes, fixed: [...fixed], written, hints, elapsed });
}

/** Puts a saved puzzle back on the board. Returns false if it could not have been saved by the game. */
function restoreGame(n) {
    const saved = loadGames()[n];
    if (!saved || !/^[0-9]{81}$/.test(saved.givens)) return false;
    const squares = readSquares(saved.givens);
    const solved = solveBoard(squares);
    if (!solved) return false;

    setBoard(n, squares, solved);
    const list = (key) => (Array.isArray(saved[key]) ? saved[key] : []);
    const digits = readSquares(String(saved.numbers));
    numbers = givens.map((v, i) => v || (isNumber(digits[i]) ? digits[i] : 0));
    if (isSolved()) numbers = givens.slice(); // it would have been paid for already
    notes = givens.map((_, i) => {
        const bits = list('notes')[i];
        return !numbers[i] && isCount(bits) && bits <= EVERY ? bits & EVERY : 0;
    });
    fixed = new Set(list('fixed').filter((i) => givens[i] === 0 && numbers[i] === answer[i]));
    const own = numbers.filter((v, i) => v && isFree(i)).length;
    written = Math.max(isCount(saved.written) ? saved.written : 0, own);
    hints = Math.max(isCount(saved.hints) ? saved.hints : 0, fixed.size);
    elapsed = isCount(saved.elapsed) ? saved.elapsed : 0;
    return true;
}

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
    for (const j of PEERS[i]) notes[j] &= ~bit(v);
}

/** After anything that changes the board: finish it if it is done, or save. Returns true. */
function settle() {
    if (isSolved()) finishPuzzle();
    else saveGame();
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
    const found = wrong.length ? { kind: 'wrong', count: wrong.length } : findNumber(numbers);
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
// The clock and the score
// ---------------------------------------------------------------------------

/** One second of play. */
function tick() {
    if (state === 'playing') elapsed++;
}

function finishPuzzle() {
    const { worth, pace } = gradeOf(level);
    const fewest = givens.filter((v) => !v).length - fixed.size;
    const speed = Math.round((worth / 2) * Math.max(0, 1 - elapsed / pace));
    const extra = Math.max(0, written - fewest) * EXTRA_COST;
    const hintCost = (hints * worth) / HINT_SHARE;
    earned = { worth, speed, extra, hints: hintCost, total: Math.max(0, worth + speed - extra - hintCost) };
    state = 'solved';
    keepGame(level, null);
    keepBest(level, earned.total);
    showScreen('solved');
}
