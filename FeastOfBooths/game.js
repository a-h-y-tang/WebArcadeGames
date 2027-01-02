// Feast of Booths: the moves, the scoring and the journey. The rules are in rules.js.
//
// ui.js and draw.js read what is here; refresh(), showScreen() and hideOverlay() are
// in ui.js.

const PITCH_POINTS = 50; // for each booth the camp needs
const CARE_POINTS = 50;  // for each such booth, if none is out of place
const WASTE_COST = 10;   // for each booth pitched over that number, from care only
const HINT_COST = 100;
const UNDO_LIMIT = 200;

// The journey
let state = 'menu';     // menu, playing, cleared or over
let mode = 'journey';   // or fresh: a camp of its own, unscored and unsaved
let underway = false;   // there is a journey to go on with
let won = false;        // it went all the way
let camp = 1;           // from 1
let score = 0;
let reached = loadReached();
let earned = null;      // what the last camp paid: { pitch, care, hints, total }

// The camp
let level = 0;          // the size of a fresh one, in LEVELS
let puzzle = null;
let size = 0;
let marks = [];         // rows of EMPTY, BOOTH or SAND
let fixed = new Set();  // booths pitched by a hint, by squareId: they stay
let placed = 0;         // booths the player has pitched and gone on from
let trying = -1;        // the squareId of a booth just pitched and not yet counted
let hints = 0;
let undos = [];         // marks before each change

const squareId = (r, c) => r * size + c;
const boothTotal = () => cellsWith(puzzle.solution, BOOTH).length;

function layOut(p) {
    won = false;
    puzzle = p;
    size = p.size;
    marks = blankGrid(size, EMPTY);
    fixed = new Set();
    placed = 0;
    trying = -1;
    hints = 0;
    undos = [];
}

function loadCamp(n) {
    camp = n;
    layOut(readCamp(CAMPS[n - 1]));
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

/** Notes the board so that undo can come back to it, and works on a copy. */
function remember() {
    undos.push(marks);
    if (undos.length > UNDO_LIMIT) undos.shift();
    marks = marks.map((row) => row.slice());
}

/** Counts the booth being tried, if the player goes on with it standing. */
function countTrying() {
    if (trying >= 0) placed++;
    trying = -1;
}

/** After anything that changes the board: finish the camp if it is right, and save. Returns true. */
function settle() {
    if (isSolved(puzzle, marks)) finishCamp();
    else saveJourney();
    refresh();
    return true;
}

// Each move returns whether it changed anything.

/** Open, booth, sand, open; or the other way round. */
function cycleCell(r, c, backwards = false) {
    const id = squareId(r, c);
    if (state !== 'playing' || puzzle.trees[r][c] || fixed.has(id)) return false;
    remember();
    marks[r][c] = (marks[r][c] + (backwards ? 2 : 1)) % 3;
    if (trying === id) trying = -1;
    else countTrying();
    if (marks[r][c] === BOOTH) trying = id;
    return settle();
}

/** How many booths a row or column still needs: line is { row: boolean, index }. */
function boothsWanted({ row, index }) {
    const counts = boothCounts(marks);
    return row ? puzzle.rowClue[index] - counts.rows[index] : puzzle.colClue[index] - counts.cols[index];
}

/** Sweeps the open squares of some lines to sand, those that have all their booths. */
function sweepLines(...lines) {
    if (state !== 'playing') return false;
    const open = lines.filter((line) => boothsWanted(line) === 0)
        .flatMap((line) => lineCells(line, size))
        .filter(([r, c]) => !puzzle.trees[r][c] && marks[r][c] === EMPTY);
    if (!open.length) return false;
    remember();
    countTrying();
    for (const [r, c] of open) marks[r][c] = SAND;
    return settle();
}

function undo() {
    if (state !== 'playing' || !undos.length) return false;
    marks = undos.pop();
    trying = -1;
    return settle();
}

/** Clears everything but the booths pitched by hints. */
function restartCamp() {
    if (state !== 'playing' || marks.flat().filter((m) => m !== EMPTY).length === fixed.size) return false;
    remember();
    trying = -1; // taken straight back
    marks = marks.map((row, r) => row.map((_, c) => (fixed.has(squareId(r, c)) ? BOOTH : EMPTY)));
    return settle();
}

/**
 * Takes away everything that is not right or, if nothing is wrong, reasons its way to
 * one booth and pitches it for good. Returns what it did: { kind: 'wrong' } or what
 * findBooth() found.
 */
function giveHint() {
    if (state !== 'playing') return null;
    const wrong = (mark, r, c) => mark !== EMPTY && (mark === BOOTH) !== (puzzle.solution[r][c] === BOOTH);
    const isWrong = marks.some((row, r) => row.some((mark, c) => wrong(mark, r, c)));
    const found = isWrong ? { kind: 'wrong' } : findBooth(puzzle, marks);
    if (!found) return null;

    countTrying();
    marks = marks.map((row, r) => row.map((mark, c) => (wrong(mark, r, c) ? EMPTY : mark)));
    if (!isWrong) {
        for (const [r, c] of found.sweep) marks[r][c] = SAND;
        marks[found.at[0]][found.at[1]] = BOOTH;
        fixed.add(squareId(...found.at));
    }
    hints++;
    undos = []; // there is no going back to before a hint
    settle();
    return found;
}

// ---------------------------------------------------------------------------
// The journey, and fresh camps
// ---------------------------------------------------------------------------

function startJourney(n) {
    mode = 'journey';
    loadCamp(n);
    score = 0;
    earned = null;
    underway = true;
    resumePlay();
}

function resumePlay() {
    state = 'playing';
    saveJourney();
    hideOverlay();
    refresh();
}

function nextCamp() {
    loadCamp(camp + 1);
    resumePlay();
}

/** Deals a new camp of a size in LEVELS. A journey waits in its save meanwhile. */
function startFresh(i) {
    mode = 'fresh';
    level = i;
    layOut(generatePuzzle(level, Math.floor(Math.random() * 2 ** 31)));
    resumePlay();
}

function finishCamp() {
    countTrying();
    if (mode === 'fresh') {
        state = 'cleared';
        showScreen('fresh');
        return;
    }
    const needed = boothTotal();
    const wasted = Math.max(0, placed - (needed - fixed.size));
    const pitch = needed * PITCH_POINTS;
    const care = Math.max(0, needed * CARE_POINTS - wasted * WASTE_COST);
    const total = Math.max(0, pitch + care - hints * HINT_COST);
    earned = { pitch, care, hints: pitch + care - total, total };
    score += total;
    keepBest(camp, total);
    // Read again, as another tab may have gone further.
    reached = Math.max(reached, loadReached(), Math.min(camp + 1, CAMPS.length));
    store.set(REACHED_KEY, reached);

    if (camp === CAMPS.length) {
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

/** Comes back to the journey, for the menu. */
function backToJourney() {
    if (mode === 'fresh' || state === 'cleared' || state === 'over') {
        mode = 'journey';
        restoreJourney();
    }
    state = 'menu';
}

/** The most a journey can have earned before it comes to a camp. */
const mostBefore = (n) => CAMPS.slice(0, n - 1)
    .reduce((sum, { board }) => sum + board.join('').split('B').length - 1, 0) * (PITCH_POINTS + CARE_POINTS);

function saveJourney() {
    if (!underway || mode !== 'journey') return;
    // A camp that is finished is paid for: the save is at the start of the next.
    const board = state === 'cleared'
        ? { camp: camp + 1, placed: 0, hints: 0, marks: '', fixed: [] }
        : { camp, placed: placed + (trying >= 0 ? 1 : 0), hints, marks: marks.flat().join(''), fixed: [...fixed] };
    store.set(JOURNEY_KEY, JSON.stringify({ ...board, score }));
}

/** Puts the saved journey back on the board, if there is one that could have happened. */
function restoreJourney() {
    const saved = loadJourney();
    underway = Boolean(saved) && isCamp(saved.camp) && isCount(saved.score) && saved.score <= mostBefore(saved.camp);
    loadCamp(underway ? saved.camp : 1);
    score = underway ? saved.score : 0;
    if (!underway) return;

    if (typeof saved.marks !== 'string' || saved.marks.length !== size * size || !/^[012]+$/.test(saved.marks)) return;
    const board = blankGrid(size, EMPTY)
        .map((row, r) => row.map((_, c) => (puzzle.trees[r][c] ? EMPTY : Number(saved.marks[squareId(r, c)]))));
    if (isSolved(puzzle, board)) return; // it would have been paid for already
    marks = board;
    const given = cellsWith(marks, BOOTH).filter(([r, c]) => puzzle.solution[r][c] === BOOTH).map(([r, c]) => squareId(r, c));
    fixed = new Set(Array.isArray(saved.fixed) ? given.filter((id) => saved.fixed.includes(id)) : []);
    placed = Math.max(isCount(saved.placed) ? saved.placed : 0, cellsWith(marks, BOOTH).length - fixed.size);
    hints = Math.max(isCount(saved.hints) ? saved.hints : 0, fixed.size);
}
