// Scribe's Crossword: the rules. Every answer comes from the Bible; write them all into
// the numbered cells and the scroll is finished.
//
// ui.js and draw.js read what is here; refresh(), showScreen() and hideOverlay() are in ui.js.

const WRITE_POINTS = 10; // for each letter the player writes, not one that is revealed
const CARE_POINTS = 10;  // for each such letter, if Check finds no mistake
const MISTAKE_COST = 10; // for each mistake that Check finds, from care only
const SEEN_LIMIT = 140;  // the latest words that a new scroll keeps clear of

// The journey
let state = 'menu';      // menu, playing, cleared or over
let underway = false;    // there is a journey to go on with
let won = false;         // it went all the way
let scroll = 1;          // from 1
let score = 0;
let seen = [];           // answers that have come already, the latest last
let earned = null;       // what the last scroll paid: { written, care, total }

// The scroll
let puzzle = null;       // from makePuzzle in scrolls.js
let letters = [];        // what is written, '' for an empty cell
let fixed = new Set();   // cells revealed by the scribe, as 'r,c': they stay
let wrong = new Set();   // cells that Check has marked, until they are changed
let mistakes = 0;        // how many it has marked so far
let selection = null;    // the cell written on next: { r, c, dir }
let endStop = false;     // the last letter of the word is down, and no more go in

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

const keyOf = (r, c) => `${r},${c}`;

function entryAt(r, c, dir) {
    return puzzle.entries.find((e) => e.dir === dir && e.cells.some((cell) => cell.r === r && cell.c === c)) || null;
}

const currentEntry = () => entryAt(selection.r, selection.c, selection.dir);
/** How far along its word the chosen cell is, from 0. */
const placeIn = (entry) => entry.cells.findIndex(({ r, c }) => r === selection.r && c === selection.c);
const isRight = ({ r, c }) => letters[r][c] === puzzle.grid[r][c];
const isDone = (entry) => entry.cells.every(isRight);
const wordsDone = () => puzzle.entries.filter(isDone).length;
const letterCells = () => puzzle.grid.flatMap((row, r) => row.flatMap((letter, c) => (letter ? [{ r, c }] : [])));
const isFull = () => letterCells().every(({ r, c }) => letters[r][c]);
/** Whether there is anything on the scroll that the player wrote. */
const isBegun = () => letterCells().some(({ r, c }) => letters[r][c] && !fixed.has(keyOf(r, c)));

/** Whether there is anything on it at all. */
const isWritten = () => isBegun() || fixed.size > 0;

// ---------------------------------------------------------------------------
// Choosing a cell
// ---------------------------------------------------------------------------

/** Goes to a cell, along `dir` if a word runs that way, or else the other way. */
function select(r, c, dir = selection.dir) {
    if (!letterAt(puzzle.grid, r, c)) return;
    const other = dir === 'across' ? 'down' : 'across';
    selection = { r, c, dir: entryAt(r, c, dir) ? dir : other };
    endStop = false;
}

function turnDirection() {
    select(selection.r, selection.c, selection.dir === 'across' ? 'down' : 'across');
}

/** Goes to the next letter that way, over any bare desk. */
function move(dr, dc) {
    let [r, c] = [selection.r + dr, selection.c + dc];
    for (; r >= 0 && c >= 0 && r < puzzle.rows && c < puzzle.cols; r += dr, c += dc) {
        if (puzzle.grid[r][c]) return select(r, c, dr ? 'down' : 'across');
    }
}

/** Goes to the word `delta` further on in numbered order, round from the last to the first. */
function hopEntry(delta) {
    const { entries } = puzzle;
    const { r, c, dir } = entries[(entries.indexOf(currentEntry()) + delta + entries.length) % entries.length];
    select(r, c, dir);
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** Changes a cell, unless it is a revealed one. */
function put(r, c, letter) {
    if (fixed.has(keyOf(r, c))) return;
    letters[r][c] = letter;
    wrong.delete(keyOf(r, c));
}

/** After anything that changes the scroll: finish it if every letter is right, and save. */
function settle() {
    if (letterCells().every(isRight)) finishScroll();
    else saveJourney();
}

/** Steps on along the word, or stops at its end. */
function stepOn() {
    const entry = currentEntry();
    const next = entry.cells[placeIn(entry) + 1];
    if (next) select(next.r, next.c);
    else endStop = true;
}

function writeLetter(letter) {
    if (state !== 'playing' || endStop) return;
    put(selection.r, selection.c, letter);
    stepOn();
    settle();
}

/** Rubs out the chosen cell or, if there is nothing there to rub out, goes back one and does so. */
function rubOut() {
    if (state !== 'playing') return;
    const { r, c } = selection;
    if (!letters[r][c] || fixed.has(keyOf(r, c))) {
        const entry = currentEntry();
        const before = entry.cells[placeIn(entry) - 1];
        if (before) select(before.r, before.c);
    }
    put(selection.r, selection.c, '');
    endStop = false;
    settle();
}

/** Marks every wrong letter and mends none. Returns how many there are, or null if nothing is written. */
function check() {
    if (state !== 'playing' || !isBegun()) return null;
    const found = letterCells().filter((cell) => letters[cell.r][cell.c] && !isRight(cell)).map(({ r, c }) => keyOf(r, c));
    mistakes += found.filter((key) => !wrong.has(key)).length;
    wrong = new Set(found);
    saveJourney();
    return found.length;
}

/**
 * Writes the right letter on the chosen cell for good or, if it is right already, on the
 * next one in the word that is not. Returns whether there was one.
 */
function revealLetter() {
    if (state !== 'playing') return false;
    const entry = currentEntry();
    const from = placeIn(entry);
    const cell = [...entry.cells.slice(from), ...entry.cells.slice(0, from)].find((each) => !isRight(each));
    if (!cell) return false;
    put(cell.r, cell.c, puzzle.grid[cell.r][cell.c]);
    fixed.add(keyOf(cell.r, cell.c));
    select(cell.r, cell.c);
    stepOn();
    settle();
    return true;
}

/** Rubs out everything but the revealed letters. */
function clearScroll() {
    if (state !== 'playing') return;
    for (const { r, c } of letterCells()) put(r, c, '');
    endStop = false;
    saveJourney();
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

/** Puts a scroll on the desk with nothing written on it. */
function lay(made) {
    puzzle = made;
    letters = puzzle.grid.map((row) => row.map(() => ''));
    fixed = new Set();
    wrong = new Set();
    mistakes = 0;
    const [{ r, c, dir }] = puzzle.entries;
    selection = { r, c, dir };
    endStop = false;
}

/** Builds scroll `n` afresh, out of words that have not come lately. */
function loadScroll(n) {
    scroll = n;
    lay(buildPuzzle(n, Math.floor(Math.random() * 2 ** 31), seen));
    const answers = puzzle.entries.map((e) => e.answer);
    seen = [...seen.filter((answer) => !answers.includes(answer)), ...answers].slice(-SEEN_LIMIT);
}

function startJourney(n) {
    loadScroll(n);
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
}

function nextScroll() {
    loadScroll(scroll + 1);
    resumeJourney();
}

/** Another scroll of the same kind in place of this one. */
function newScroll() {
    if (state !== 'playing') return;
    loadScroll(scroll);
    saveJourney();
}

function finishScroll() {
    const own = letterCells().length - fixed.size;
    const written = own * WRITE_POINTS;
    const care = Math.max(0, own * CARE_POINTS - mistakes * MISTAKE_COST);
    earned = { written, care, total: written + care };
    score += earned.total;
    keepPoints(scroll, earned.total);
    if (scroll === SCROLLS.length) {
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
}

/** More than a journey can have earned before it comes to a scroll. */
const mostBefore = (n) => SCROLLS.slice(0, n - 1)
    .reduce((sum, { size, words }) => sum + words * LONGEST[size] * (WRITE_POINTS + CARE_POINTS), 0);

function saveJourney() {
    if (!underway) return;
    // A scroll that is finished is paid for: the save is at the start of the next.
    const now = state === 'cleared' ? { scroll: scroll + 1 } : {
        scroll,
        words: puzzle.entries.map(({ answer, dir, r, c }) => [answer, dir, r, c]),
        letters: letters.flat().map((letter) => letter || ' ').join(''),
        fixed: [...fixed],
        wrong: [...wrong],
        mistakes,
    };
    store.set(JOURNEY_KEY, JSON.stringify({ ...now, score, seen }));
}

/** Puts the saved journey back on the desk, if there is one that could have happened. */
function restoreJourney() {
    underway = false;
    score = 0;
    const saved = loadJourney();
    if (!saved || !isScroll(saved.scroll) || !isCount(saved.score) || saved.score > mostBefore(saved.scroll)) return;
    score = saved.score;
    underway = true;
    const list = (key) => (Array.isArray(saved[key]) ? saved[key] : []);
    seen = list('seen').filter((answer) => CLUES.has(answer)).slice(-SEEN_LIMIT);

    const made = rebuildPuzzle(saved.scroll, saved.words);
    if (!made) {
        loadScroll(saved.scroll);
        return;
    }
    scroll = saved.scroll;
    lay(made);
    const text = typeof saved.letters === 'string' ? saved.letters : '';
    for (const { r, c } of letterCells()) {
        const letter = text[r * puzzle.cols + c] || '';
        if (/^[A-Z]$/.test(letter)) letters[r][c] = letter;
    }
    if (letterCells().every(isRight)) return lay(made); // it would have been paid for already
    const keep = (key, test) => new Set(letterCells().filter((cell) => letters[cell.r][cell.c]
        && list(key).includes(keyOf(cell.r, cell.c)) && test(cell)).map(({ r, c }) => keyOf(r, c)));
    fixed = keep('fixed', isRight);
    wrong = keep('wrong', (cell) => !isRight(cell));
    mistakes = Math.max(isCount(saved.mistakes) ? saved.mistakes : 0, wrong.size);
}
