// Streams in the Desert: the rules. Join each pair of springs with a stream so
// that no two streams cross and every square is watered.
//
// Squares are [row, column]. The page (ui.js) and the picture (draw.js) read what
// is here; refresh(), showScreen() and hideOverlay() are in ui.js.

const SQUARE_POINTS = 10; // for each square of a stream the player drew
const PAIR_POINTS = 50;   // for each such stream, if no stroke is wasted
const STROKE_COST = 10;   // for each stroke over the fewest
const UNDO_LIMIT = 200;

// The journey
let state = 'menu';     // menu, playing, cleared or over
let underway = false;   // there is a journey to go on with
let won = false;        // it went all the way
let place = 1;          // from 1
let score = 0;
let reached = loadReached();
let earned = null;      // what the last place paid: { squares, care }

// The board
let size = 0;
let COLORS = [];        // the letters of the streams, in reading order of their springs
let answers = {};       // color -> squares from spring to spring
let ep = {};            // color -> its two springs
let endpointColor = []; // [row][column] -> the colour of the spring there, or null
let board = [];         // [row][column] -> the colour that has the square, or null
let paths = {};         // color -> squares drawn so far, from the spring it was started at
let hinted = new Set(); // colours laid by a hint: they stay as they are
let moves = 0;          // strokes that changed something
let undos = [];         // paths before each stroke

// The stroke being drawn
let dragging = false;
let active = null;      // its colour
let before = null;      // paths when it began

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const indexIn = (path, r, c) => path.findIndex((cell) => cell[0] === r && cell[1] === c);
const emptyGrid = (n) => Array.from({ length: n }, () => Array(n).fill(null));

function loadPlace(n) {
    place = n;
    ({ size, streams: answers } = readPlace(PLACES[n - 1]));
    COLORS = Object.keys(answers);
    ep = {};
    paths = {};
    endpointColor = emptyGrid(size);
    for (const color of COLORS) {
        ep[color] = [answers[color][0], answers[color].at(-1)];
        paths[color] = [];
        for (const [r, c] of ep[color]) endpointColor[r][c] = color;
    }
    hinted = new Set();
    moves = 0;
    undos = [];
    dropStroke();
    rebuildBoard();
}

function rebuildBoard() {
    board = endpointColor.map((row) => row.slice());
    for (const color of COLORS) for (const [r, c] of paths[color]) board[r][c] = color;
}

function isConnected(color) {
    const path = paths[color];
    if (path.length < 2) return false;
    const [a, b] = ep[color];
    const [first, last] = [path[0], path.at(-1)];
    return (same(first, a) && same(last, b)) || (same(first, b) && same(last, a));
}

/** Watered squares. A spring with no stream yet is not one. */
const filledCount = () => COLORS.reduce((sum, color) => sum + (paths[color].length > 1 ? paths[color].length : 0), 0);
const pipePercent = () => Math.floor((filledCount() / (size * size)) * 100);
const allJoined = () => COLORS.every(isConnected);
const isSolved = () => allJoined() && filledCount() === size * size;

// ---------------------------------------------------------------------------
// Strokes
// ---------------------------------------------------------------------------

function dropStroke() {
    dragging = false;
    active = null;
    before = null;
}

/** Begins a stroke at a spring, or takes a stream up again from one of its squares. */
function startPath(r, c) {
    if (state !== 'playing' || dragging) return false;
    const color = board[r][c];
    if (!color || hinted.has(color)) return false;
    before = paths;
    paths = {
        ...paths,
        [color]: endpointColor[r][c] ? [[r, c]] : paths[color].slice(0, indexIn(paths[color], r, c) + 1),
    };
    active = color;
    dragging = true;
    rebuildBoard();
    refresh();
    return true;
}

/** Takes the stroke into a neighbouring square, or back to any square of its own. */
function extendPath(r, c) {
    if (!dragging || !(r >= 0 && c >= 0 && r < size && c < size)) return false;
    const path = paths[active];
    const head = path.at(-1);
    if (same(head, [r, c])) return false;

    const own = indexIn(path, r, c);
    let longer;
    if (own >= 0) {
        longer = path.slice(0, own + 1);
    } else {
        if (Math.abs(r - head[0]) + Math.abs(c - head[1]) !== 1) return false;
        if (isConnected(active)) return false;
        if (endpointColor[r][c] && endpointColor[r][c] !== active) return false;
        if (hinted.has(board[r][c])) return false;
        longer = [...path, [r, c]];
    }

    // Streams it crosses are cut there. Working from how they were when the
    // stroke began mends them again if the stroke draws back.
    paths = Object.fromEntries(COLORS.map((color) => {
        if (color === active) return [color, longer];
        const cut = before[color].findIndex(([y, x]) => indexIn(longer, y, x) >= 0);
        return [color, cut < 0 ? before[color] : before[color].slice(0, cut)];
    }));
    rebuildBoard();
    refresh();
    return true;
}

/**
 * Takes the stroke to a square a pointer is over, going round the corner if the
 * pointer cut it. Any further and the stroke waits for the pointer to come back.
 */
function dragTo(r, c) {
    if (!dragging || extendPath(r, c)) return;
    const [y, x] = paths[active].at(-1);
    if (Math.abs(r - y) !== 1 || Math.abs(c - x) !== 1) return;
    // Rather over dry ground than across another stream.
    const corners = [[y, c], [r, x]].sort((a, b) => Boolean(board[a[0]][a[1]]) - Boolean(board[b[0]][b[1]]));
    if (corners.some((corner) => extendPath(...corner))) extendPath(r, c);
}

function endPath() {
    if (!dragging) return;
    const old = before;
    dropStroke();
    tidy();
    const changed = COLORS.some((color) => old[color].join(' ') !== paths[color].join(' '));
    if (changed) {
        moves++;
        remember(old);
    }
    settle();
}

/** A stream of one square is only a spring, so it is no stream at all. */
function tidy() {
    paths = Object.fromEntries(COLORS.map((color) => [color, paths[color].length > 1 ? paths[color] : []]));
}

/** After anything that changes the board: clear the place if it is done, and save. */
function settle() {
    tidy();
    rebuildBoard();
    if (isSolved()) clearPlace();
    else saveJourney();
    refresh();
}

function remember(old) {
    undos.push(old);
    if (undos.length > UNDO_LIMIT) undos.shift();
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

function undo() {
    if (state !== 'playing') return;
    endPath();
    if (state !== 'playing' || !undos.length) return;
    paths = undos.pop();
    settle();
}

/** Clears every stream but those a hint laid. */
function restartPlace() {
    if (state !== 'playing') return;
    endPath();
    if (state !== 'playing' || !COLORS.some((color) => paths[color].length > 1 && !hinted.has(color))) return;
    remember(paths);
    paths = Object.fromEntries(COLORS.map((color) => [color, hinted.has(color) ? paths[color] : []]));
    settle();
}

const isRight = (color) => isConnected(color) && paths[color].every(([r, c]) => indexIn(answers[color], r, c) >= 0)
    && paths[color].length === answers[color].length;

/** Lays one stream of the answer for good. Returns its colour, or null. */
function giveHint(color = COLORS.find((k) => !isRight(k))) {
    if (state !== 'playing') return null;
    endPath();
    if (state !== 'playing') return null;
    layHint(color);
    undos = []; // there is no going back to before a hint
    settle();
    return color;
}

function layHint(color) {
    hinted.add(color);
    const squares = answers[color];
    for (const other of COLORS) {
        const cut = paths[other].findIndex(([r, c]) => indexIn(squares, r, c) >= 0);
        if (cut >= 0) paths = { ...paths, [other]: paths[other].slice(0, cut) };
    }
    paths = { ...paths, [color]: squares };
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

function startJourney(n) {
    loadPlace(n);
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

function nextPlace() {
    loadPlace(place + 1);
    resumeJourney();
}

function clearPlace() {
    const drawn = COLORS.filter((color) => !hinted.has(color));
    const squares = drawn.reduce((sum, color) => sum + paths[color].length, 0) * SQUARE_POINTS;
    const care = Math.max(0, drawn.length * PAIR_POINTS - Math.max(0, moves - drawn.length) * STROKE_COST);
    earned = { squares, care };
    score += squares + care;

    if (!hinted.size && (!loadFewest(place) || moves < loadFewest(place))) store.set(FEWEST_KEY + place, moves);
    reached = Math.max(reached, Math.min(place + 1, PLACES.length));
    store.set(REACHED_KEY, reached);

    if (place === PLACES.length) {
        won = true;
        endJourney();
    } else {
        state = 'cleared';
        saveJourney();
        showScreen('cleared');
    }
}

function endJourney() {
    dropStroke();
    underway = false;
    state = 'over';
    store.set(JOURNEY_KEY, '');
    showScreen('over');
    refresh();
}

/** The most a journey can have earned before it comes to a place. */
const mostBefore = (n) => PLACES.slice(0, n - 1).map(readPlace).reduce((sum, p) => (
    sum + p.size * p.size * SQUARE_POINTS + Object.keys(p.streams).length * PAIR_POINTS), 0);

function saveJourney() {
    if (!underway) return;
    // A place that has been cleared is paid for: the save is at the start of the next.
    const next = state === 'cleared';
    store.set(JOURNEY_KEY, JSON.stringify({
        place: next ? place + 1 : place,
        score,
        moves: next ? 0 : moves,
        hinted: next ? '' : [...hinted].join(''),
        paths: next ? {} : paths,
    }));
}

/** Puts the saved journey back on the board, if there is one that could have happened. */
function restoreJourney() {
    const saved = loadJourney();
    if (!saved || !isCount(saved.place) || saved.place < 1 || saved.place > PLACES.length) return;
    if (!isCount(saved.score) || saved.score > mostBefore(saved.place)) return;
    loadPlace(saved.place);
    for (const color of COLORS) if (String(saved.hinted).includes(color)) layHint(color);
    rebuildBoard();

    // The streams are drawn again by the rules, so a damaged one goes no further than it can.
    state = 'playing';
    const isSquare = (cell) => Array.isArray(cell) && cell.length === 2 && cell.every((n) => isCount(n) && n < size);
    for (const color of COLORS) {
        const path = saved.paths && saved.paths[color];
        if (hinted.has(color) || !Array.isArray(path) || !path.length || !path.every(isSquare)) continue;
        const [[r, c], ...rest] = path;
        if (endpointColor[r][c] !== color) continue;
        startPath(r, c);
        rest.every((cell) => extendPath(...cell));
        dropStroke();
    }
    tidy();
    rebuildBoard();
    state = 'menu';
    moves = isCount(saved.moves) ? saved.moves : 0;
    score = saved.score;
    underway = true;
}
