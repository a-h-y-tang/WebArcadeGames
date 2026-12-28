/* Slitherlink — draw a single closed loop that satisfies every numbered clue.
 *
 * Board model
 *   Dots sit on an (rows+1) x (cols+1) lattice. Every edge between two adjacent
 *   dots is one of three states: 0 = empty, 1 = line (part of the loop),
 *   2 = cross (the player's "definitely not part of the loop" mark).
 *
 *   Edge keys:  'H:r:c'  horizontal, dot(r, c) -> dot(r, c+1)   (top side of cell r,c)
 *               'V:r:c'  vertical,   dot(r, c) -> dot(r+1, c)   (left side of cell r,c)
 *
 * State and helpers are plain globals so the Playwright tests can reach them.
 * All board coordinates are CSS pixels inside the canvas.
 */

const EMPTY = 0;
const LINE = 1;
const CROSS = 2;

// ---------------------------------------------------------------------------
// Levels. Each row is written as "clues  loop": a digit or '.' for each cell,
// then '#' for the cells inside the finished loop.
// ---------------------------------------------------------------------------
function puzzle(name, lines) {
    const inside = lines.map((l) => l.split(/ +/)[1]);
    const clues = lines.map((l) => [...l.split(/ +/)[0]].map((ch) => (ch === '.' ? null : Number(ch))));
    const height = clues.length;
    const width = clues[0].length;
    const at = (r, c) => (inside[r] || '')[c] === '#';
    const solution = [];
    for (let r = 0; r <= height; r++) for (let c = 0; c < width; c++) if (at(r - 1, c) !== at(r, c)) solution.push(`H:${r}:${c}`);
    for (let r = 0; r < height; r++) for (let c = 0; c <= width; c++) if (at(r, c - 1) !== at(r, c)) solution.push(`V:${r}:${c}`);
    return { name, rows: height, cols: width, clues, solution };
}

const LEVELS = [
    puzzle('First Steps', [
        '21..  ###.',
        '1102  ####',
        '2311  #.##',
        '..22  #.##',
    ]),
    puzzle('Garden Path', [
        '3.21.  #####',
        '22311  ...##',
        '2...1  #####',
        '11011  #####',
        '.33.3  #.#.#',
    ]),
    puzzle('Stepping Stones', [
        '22323  ###.#',
        '.32..  #...#',
        '.1222  ###.#',
        '1013.  ###.#',
        '..01.  #####',
        '21112  #####',
    ]),
    puzzle('Hedgerow', [
        '.32...  .#.###',
        '.12.11  ##..##',
        '.12311  .##.##',
        '31120.  ######',
        '22.31.  ....##',
        '...21.  ######',
    ]),
    puzzle('Winding Lane', [
        '3...3.  ####.#',
        '22..11  ...###',
        '2...11  ######',
        '100132  ####.#',
        '11...2  ####.#',
        '22..22  #....#',
        '.2...2  #.####',
    ]),
    puzzle('Millstream', [
        '2.23.2.  ###.###',
        '111.22.  #####..',
        '.3.2213  #.....#',
        '111.232  #####.#',
        '1100.2.  #######',
        '.31.132  #.###..',
        '.2.11.3  #.#####',
    ]),
    puzzle('Orchard Wall', [
        '..1..2.  #######',
        '3.12...  .##....',
        '20.3.22  ###.##.',
        '1.11.0.  #######',
        '.1.23.1  ##.#.##',
        '21.2.21  ##.#.##',
        '...21.2  .#.#..#',
        '.2..2..  ##.#.##',
    ]),
    puzzle('Long Meadow', [
        '32111.3.  ######.#',
        '..1.00.2  ..######',
        '3.23.1.2  #.#.##..',
        '..12212.  ###.####',
        '.01122..  ###....#',
        '2.2.32.1  ###.####',
        '3.21.2..  .#.....#',
        '.2.32222  ##.#####',
    ]),
    puzzle('Switchback', [
        '.1...22.  ###.#.##',
        '.0.22...  ###.#.##',
        '11..1102  ##..####',
        '1..1....  #######.',
        '21000102  ########',
        '....2..1  ..###.##',
        '3113..22  ###....#',
        '...11.2.  .#####.#',
        '.11...2.  ######.#',
    ]),
    puzzle('Hill Fort', [
        '211.3..3.  ####.##.#',
        '...110..1  #########',
        '1...11..1  ###.#####',
        '.02..3.01  ###.#.###',
        '11.2.2.01  ##..#.###',
        '11.2..11.  ##.##.###',
        '2..11...3  ##.##.#.#',
        '2..112...  ...##.#..',
        '.2..2.223  #####.###',
    ]),
    puzzle('Old Town Walls', [
        '..211.1.3  #########',
        '2.2..00.3  ...#####.',
        '..22220.2  ##...####',
        '.01..3..1  ####..###',
        '20...1...  #########',
        '...2...01  .#.#.####',
        '2..2..01.  ##.#.####',
        '2.23211..  ##.#.##.#',
        '3.21..1.2  .#...##.#',
        '3.3.312..  ###.###.#',
    ]),
    puzzle('Labyrinth', [
        '.1123.2.2.  #####.##.#',
        '2.1...11..  ###...##.#',
        '2.23.2.222  ..#.####.#',
        '..1..32...  #.###....#',
        '1100012.2.  #######.##',
        '.0.1111102  ##########',
        '...32..1..  ###....##.',
        '222.2.22.3  ..####.###',
        '..32...2.2  #..#......',
        '.2.1.2222.  ##########',
    ]),
];

// ---------------------------------------------------------------------------
// Runtime state
// ---------------------------------------------------------------------------
let canvas = null;
let ctx = null;
let state = 'ready';       // 'ready' | 'playing' | 'won'
let level = 0;
let moves = 0;
let hints = 0;             // hints used on this board
let rows = 0;
let cols = 0;
let clues = [];
let edges = {};            // edge key -> EMPTY | LINE | CROSS
let undoStack = [];        // see commit()
let hoverKey = null;
let shown = null;          // what the last hint pointed at: { key, at }
let cursor = { r: 0, c: 0, on: false };   // the keyboard's dot

// Geometry, recomputed by layout().
let cell = 60;
let originX = 0;
let originY = 0;

const MAX_CELL = 96;
const EDGE_ROOM = 0.42;    // space left round the dots, in cells

// How long the finished loop stays on screen before the win panel covers it.
const WIN_OVERLAY_DELAY = 700;
const HOLD_MS = 450;       // a finger held this long marks a cross

// ---------------------------------------------------------------------------
// Saved progress
// ---------------------------------------------------------------------------
const SAVE_KEY = 'slitherlink-save';
const save = { last: 0, best: {}, solved: {}, boards: {} };   // all but `last` by level name

function readSave() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { /* blocked or spoiled */ }
    if (!data || typeof data !== 'object') return;
    if (LEVELS[data.last]) save.last = data.last;
    for (const L of LEVELS) {
        const best = data.best && data.best[L.name];
        if (Number.isInteger(best) && best > 0) save.best[L.name] = best;
        if (data.solved && data.solved[L.name] === true) save.solved[L.name] = true;
        const b = data.boards && data.boards[L.name];
        const size = (L.rows + 1) * L.cols + L.rows * (L.cols + 1);
        if (b && typeof b.marks === 'string' && b.marks.length === size && /^[012]*$/.test(b.marks)
            && Number.isInteger(b.moves) && b.moves >= 0) {
            save.boards[L.name] = { marks: b.marks, moves: b.moves, hints: Number.isInteger(b.hints) ? b.hints : 0 };
        }
    }
}

function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage unavailable */ }
}

function keepBoard() {
    const marks = allEdgeKeys().map((k) => edges[k]).join('');
    const name = LEVELS[level].name;
    if (state === 'won' || !/[12]/.test(marks)) delete save.boards[name];
    else save.boards[name] = { marks, moves, hints };
    save.last = level;
    writeSave();
}

// ---------------------------------------------------------------------------
// Board setup
// ---------------------------------------------------------------------------
function allEdgeKeys() {
    const keys = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) keys.push(`H:${r}:${c}`);
    for (let r = 0; r < rows; r++) for (let c = 0; c <= cols; c++) keys.push(`V:${r}:${c}`);
    return keys;
}

/** Sizes the canvas to the room the page gives the board. */
function layout() {
    const room = document.getElementById('board');
    const wide = cols + 2 * EDGE_ROOM;
    const high = rows + 2 * EDGE_ROOM;
    cell = Math.max(12, Math.min(MAX_CELL, room.clientWidth / wide, room.clientHeight / high));
    originX = cell * EDGE_ROOM;
    originY = cell * EDGE_ROOM;
    const ratio = window.devicePixelRatio || 1;
    const w = Math.floor(cell * wide);
    const h = Math.floor(cell * high);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
}

function loadLevel(index) {
    level = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
    const L = LEVELS[level];
    rows = L.rows;
    cols = L.cols;
    clues = L.clues;
    cursor = { r: 0, c: 0, on: false };
    dropStroke();
    layout();
    resetBoard();
}

function resetBoard() {
    edges = {};
    for (const key of allEdgeKeys()) edges[key] = EMPTY;
    moves = 0;
    hints = 0;
    undoStack = [];
    hoverKey = null;
    shown = null;
    refresh();
}

function refresh() {
    updateHUD();
    render();
}

function beginPlay() {
    state = 'playing';
    hideOverlay();
    keepBoard();
    say(standing());
    refresh();
}

/** Opens a level on an empty board. */
function startGame(index) {
    loadLevel(index === undefined ? level : index);
    beginPlay();
}

/** Puts back the half-done board for this level, if there is one. */
function restoreBoard() {
    const kept = save.boards[LEVELS[level].name];
    if (!kept) return;
    allEdgeKeys().forEach((k, i) => { edges[k] = Number(kept.marks[i]); });
    moves = kept.moves;
    hints = kept.hints;
    refresh();
}

/** Opens a level where the player left it. */
function openLevel(index) {
    loadLevel(index);
    restoreBoard();
    beginPlay();
}

/** Empties the board. Unlike opening a level, this can be undone. */
function restart() {
    if (state !== 'playing') { openLevel(level); return; }
    dropStroke();
    const changes = allEdgeKeys().filter((k) => edges[k] !== EMPTY).map((k) => [k, edges[k]]);
    if (!changes.length) return;
    undoStack.push({ changes, moves, hints });
    for (const [k] of changes) edges[k] = EMPTY;
    moves = 0;
    hints = 0;
    settle();
}

// ---------------------------------------------------------------------------
// Edge access
// ---------------------------------------------------------------------------
const isEdge = (key) => Object.prototype.hasOwnProperty.call(edges, key);

function edgeState(key) {
    return isEdge(key) ? edges[key] : EMPTY;
}

/** Low-level setter for the tests; not a move, and never wins. */
function setEdge(key, value) {
    if (!isEdge(key)) return false;
    edges[key] = value;
    render();
    return true;
}

/** After the marks change: win if that was the last one, save and redraw. */
function settle() {
    shown = null;
    if (isSolved()) win();
    else say(standing());
    keepBoard();
    refresh();
}

/** Records marks already made, as [key, old value] pairs, as one thing to undo. */
function commit(changes) {
    undoStack.push({ changes });
}

/** A player move: empty -> line -> cross -> empty (reversed when `backwards`). */
function cycleEdge(key, backwards) {
    if (state !== 'playing' || !isEdge(key)) return false;
    const next = backwards ? [CROSS, EMPTY, LINE] : [LINE, CROSS, EMPTY];
    return markEdge(key, next[edges[key]]);
}

function markEdge(key, value) {
    if (state !== 'playing' || !isEdge(key) || edges[key] === value) return false;
    commit([[key, edges[key]]]);
    edges[key] = value;
    moves++;
    settle();
    return true;
}

function undo() {
    if (state !== 'playing') return;
    dropStroke();
    const last = undoStack.pop();
    if (!last) return;
    for (const [k, old] of last.changes.slice().reverse()) edges[k] = old;
    // Taking back a restart brings its counters back. Otherwise moves stand.
    if (last.moves !== undefined) {
        moves = last.moves;
        hints = last.hints;
    }
    settle();
}

// ---------------------------------------------------------------------------
// Hints
// ---------------------------------------------------------------------------
const WHY = {
    'clue-full': (at) => (at.value === 0
        ? 'A 0 has no lines round it, so this side is blocked.'
        : `The ${at.value} already has all its lines, so this side is blocked.`),
    'clue-needs': (at) => `The ${at.value} needs every side it has left, so this is a line.`,
    'dot-full': () => 'That dot already has two lines, so nothing else can join it.',
    'dot-on': () => 'The loop has only one way on from that dot, so this is a line.',
    'dot-dead': () => 'A line here would come to a dead end, so this side is blocked.',
    'loop-early': () => 'A line here would close the loop too soon, so it is blocked.',
    'loop-done': () => 'This line closes the loop and finishes the puzzle.',
};

const TROUBLE = {
    'clue-over': (at) => `the ${at.value} would get too many lines`,
    'clue-under': (at) => `the ${at.value} could never get enough lines`,
    'dot-branch': () => 'three lines would have to meet at one dot',
    'dot-end': () => 'the loop would run into a dead end',
    'loop-early': () => 'the loop would close too soon',
};

function explain(step) {
    if (step.why !== 'trial') return WHY[step.why](step.at);
    const guess = step.supposed === LINE ? 'a line' : 'blocked';
    const truth = step.supposed === LINE ? 'it must be blocked' : 'it must be a line';
    return `Suppose this side were ${guess}. Then ${TROUBLE[step.broken.why](step.broken.at)}, so ${truth}.`;
}

/** Clears a wrong mark if there is one, or else makes the next sure one. */
function hint() {
    if (state !== 'playing') return;
    dropStroke();
    const answer = new Set(LEVELS[level].solution);
    const wrong = allEdgeKeys().find((k) => (edges[k] === LINE && !answer.has(k)) || (edges[k] === CROSS && answer.has(k)));
    let step;
    let text;
    if (wrong) {
        step = { key: wrong, value: EMPTY };
        text = edges[wrong] === LINE
            ? 'That line is not part of the loop, so it has been rubbed out.'
            : 'The loop does run along there, so that ✗ has been rubbed out.';
    } else {
        step = SlitherSolver.nextStep(clues, edges);
        if (!step) return;
        text = explain(step);
    }
    hints++;
    markEdge(step.key, step.value);
    if (state !== 'playing') return;
    shown = { key: step.key, at: step.at };
    say(text, true);
    render();
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
function clueValue(r, c) {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return null;
    const v = clues[r][c];
    return v === undefined ? null : v;
}

function cellEdgeKeys(r, c) {
    return [`H:${r}:${c}`, `H:${r + 1}:${c}`, `V:${r}:${c}`, `V:${r}:${c + 1}`];
}

function linesAroundCell(r, c) {
    return cellEdgeKeys(r, c).filter((k) => edgeState(k) === LINE).length;
}

/** 'blank' (no clue), 'under', 'ok' or 'over'. */
function clueStatus(r, c) {
    const v = clueValue(r, c);
    if (v === null) return 'blank';
    const n = linesAroundCell(r, c);
    if (n === v) return 'ok';
    return n < v ? 'under' : 'over';
}

function unsatisfiedClueCount() {
    let n = 0;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) if (clueStatus(r, c) === 'under' || clueStatus(r, c) === 'over') n++;
    }
    return n;
}

function dotEdgeKeys(r, c) {
    return [
        `H:${r}:${c}`,      // right
        `H:${r}:${c - 1}`,  // left
        `V:${r}:${c}`,      // down
        `V:${r - 1}:${c}`,  // up
    ].filter((k) => Object.prototype.hasOwnProperty.call(edges, k));
}

function dotDegree(r, c) {
    return dotEdgeKeys(r, c).filter((k) => edgeState(k) === LINE).length;
}

/** Every drawn line forms one closed loop: all dots have degree 0 or 2, at
 *  least one line exists, and the lines are all connected to each other. */
function isSingleLoop() {
    const drawn = allEdgeKeys().filter((k) => edgeState(k) === LINE);
    if (drawn.length === 0) return false;

    const adjacency = new Map();   // 'r,c' -> array of neighbouring dot ids
    const link = (a, b) => {
        if (!adjacency.has(a)) adjacency.set(a, []);
        adjacency.get(a).push(b);
    };
    for (const key of drawn) {
        const [type, r, c] = key.split(':');
        const rr = Number(r);
        const cc = Number(c);
        const [a, b] = type === 'H'
            ? [`${rr},${cc}`, `${rr},${cc + 1}`]
            : [`${rr},${cc}`, `${rr + 1},${cc}`];
        link(a, b);
        link(b, a);
    }
    for (const neighbours of adjacency.values()) if (neighbours.length !== 2) return false;

    const start = adjacency.keys().next().value;
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) {
        for (const n of adjacency.get(stack.pop())) {
            if (!seen.has(n)) { seen.add(n); stack.push(n); }
        }
    }
    return seen.size === adjacency.size;
}

function allCluesSatisfied() {
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const s = clueStatus(r, c);
            if (s === 'under' || s === 'over') return false;
        }
    }
    return true;
}

function isSolved() {
    return allCluesSatisfied() && isSingleLoop();
}

/** Cells enclosed by the loop, by ray casting across vertical lines. */
function interiorCells() {
    const inside = [];
    for (let r = 0; r < rows; r++) {
        let crossings = 0;
        for (let c = 0; c < cols; c++) {
            if (edgeState(`V:${r}:${c}`) === LINE) crossings++;
            if (crossings % 2 === 1) inside.push([r, c]);
        }
    }
    return inside;
}

/** One line on how things stand, for the message under the board. */
function standing() {
    const wrong = unsatisfiedClueCount();
    const loop = isSingleLoop();
    if (loop && wrong) {
        return `The loop is closed, but ${wrong} ${wrong === 1 ? 'number is' : 'numbers are'} not right yet.`;
    }
    if (!wrong && !loop) return 'Every number is right. Now make the lines into one closed loop.';
    return 'Make one closed loop. Each number says how many of its sides are lines.';
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------
function dotPoint(r, c) {
    return { x: originX + c * cell, y: originY + r * cell };
}

function edgeEndpoints(key) {
    const [type, r, c] = key.split(':');
    const rr = Number(r);
    const cc = Number(c);
    return type === 'H'
        ? [dotPoint(rr, cc), dotPoint(rr, cc + 1)]
        : [dotPoint(rr, cc), dotPoint(rr + 1, cc)];
}

function edgeMidpoint(key) {
    const [a, b] = edgeEndpoints(key);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function distanceToSegment(x, y, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((x - a.x) * dx + (y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + t * dx;
    const py = a.y + t * dy;
    return Math.hypot(x - px, y - py);
}

/** Nearest edge to a canvas-space point, or null if nothing is close enough. */
function pointerToEdge(x, y) {
    let best = null;
    let bestDist = cell * 0.42;
    for (const key of allEdgeKeys()) {
        const [a, b] = edgeEndpoints(key);
        const d = distanceToSegment(x, y, a, b);
        if (d < bestDist) { bestDist = d; best = key; }
    }
    return best;
}

function pointFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function nearestDot(x, y) {
    const clamp = (v, top) => Math.max(0, Math.min(top, Math.round(v)));
    const r = clamp((y - originY) / cell, rows);
    const c = clamp((x - originX) / cell, cols);
    const p = dotPoint(r, c);
    return { r, c, away: Math.hypot(x - p.x, y - p.y) };
}

/** The edge between two neighbouring dots, or null. */
function edgeBetween(a, b) {
    if (Math.abs(a.r - b.r) + Math.abs(a.c - b.c) !== 1) return null;
    return a.r === b.r ? `H:${a.r}:${Math.min(a.c, b.c)}` : `V:${Math.min(a.r, b.r)}:${a.c}`;
}

// ---------------------------------------------------------------------------
// Winning
// ---------------------------------------------------------------------------
function win() {
    state = 'won';
    dropStroke();
    undoStack = [];
    const { name } = LEVELS[level];
    const record = !hints && (!save.best[name] || moves < save.best[name]);
    if (record) save.best[name] = moves;
    save.solved[name] = true;
    say('One loop, and every number right.');

    // Let the completed loop show for a beat before the panel covers the board.
    const solvedLevel = level;
    const helped = hints ? `, ${hints} ${hints === 1 ? 'hint' : 'hints'}` : '';
    const score = `${moves} moves${helped}${record ? ' — new best!' : ''}`;
    setTimeout(() => {
        if (state !== 'won' || level !== solvedLevel) return;
        const left = LEVELS.filter((L) => !save.solved[L.name]).length;
        const next = LEVELS[nextLevelIndex()];
        showOverlay(
            'Solved!',
            score,
            left ? `Next: ${next.name}, ${next.rows} × ${next.cols}` : 'That is all twelve puzzles solved. Well done!',
            left ? 'Next level' : 'Play again',
        );
    }, WIN_OVERLAY_DELAY);
}

// ---------------------------------------------------------------------------
// DOM chrome
// ---------------------------------------------------------------------------
const el = (id) => document.getElementById(id);

function showOverlay(title, score, sub, button) {
    el('overlay-title').textContent = title;
    el('overlay-score').textContent = score;
    el('overlay-sub').textContent = sub;
    el('btn-start').textContent = button;
    el('overlay').classList.add('visible');
}

function hideOverlay() {
    el('overlay').classList.remove('visible');
}

const panelUp = () => el('overlay').classList.contains('visible');

function say(text, strong) {
    el('message').textContent = text;
    el('message').classList.toggle('strong', !!strong);
}

function updateHUD() {
    const { name } = LEVELS[level];
    el('level').textContent = name;
    el('moves').textContent = String(moves);
    el('remaining').textContent = String(unsatisfiedClueCount());
    el('best').textContent = save.best[name] || '—';
    el('btn-undo').disabled = state !== 'playing' || !undoStack.length;
    el('btn-hint').disabled = state !== 'playing';
    el('btn-restart').disabled = state === 'ready';
    document.querySelectorAll('.level-btn').forEach((btn, i) => {
        const L = LEVELS[i];
        const done = !!save.solved[L.name];
        btn.classList.toggle('active', i === level);
        btn.classList.toggle('done', done);
        btn.setAttribute('aria-pressed', String(i === level));
        btn.setAttribute('aria-label', `Level ${i + 1}, ${L.name}, ${L.rows} by ${L.cols}${done ? ', solved' : ''}`);
        btn.title = `${L.name}, ${L.rows} × ${L.cols}`;
    });
}

/** A button that does not hold on to the focus after a click, so that Space
 *  and Enter go back to meaning "carry on". Keyboard users keep their place. */
function onPress(btn, action) {
    btn.addEventListener('click', (e) => {
        if (e.detail > 0) btn.blur();
        action();
    });
}

function buildLevelButtons() {
    const host = el('levels');
    host.innerHTML = '';
    LEVELS.forEach((L, i) => {
        const btn = document.createElement('button');
        btn.className = 'level-btn';
        btn.textContent = String(i + 1);
        onPress(btn, () => openLevel(i));
        host.appendChild(btn);
    });
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const COLORS = {
    dot: '#7d92b8',
    badDot: '#ff7b7b',
    line: '#ffd166',
    solvedLine: '#7ef2a5',
    fill: 'rgba(126, 242, 165, 0.16)',
    cross: '#a77f93',
    hover: 'rgba(255, 209, 102, 0.35)',
    hint: '#6fd3ff',
    hintFill: 'rgba(111, 211, 255, 0.22)',
    clueUnder: '#e9f1ff',
    clueOk: '#5fae80',
    clueOver: '#ff7b7b',
};

function render() {
    if (!ctx) return;
    const ratio = canvas.width / parseFloat(canvas.style.width);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';

    if (state === 'won') {
        ctx.fillStyle = COLORS.fill;
        for (const [r, c] of interiorCells()) {
            const p = dotPoint(r, c);
            ctx.fillRect(p.x, p.y, cell, cell);
        }
    }

    drawHintPlace();
    drawClues();
    if (hoverKey && state === 'playing') strokeEdge(hoverKey, COLORS.hover, 0.11);
    if (shown) strokeEdge(shown.key, COLORS.hintFill, 0.34);
    drawCrosses();
    drawLines();
    drawDots();
    drawCursor();
}

function strokeEdge(key, colour, width) {
    const [a, b] = edgeEndpoints(key);
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(4, cell * width);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
}

/** Shades the number, or rings the dot, that the last hint talked about. */
function drawHintPlace() {
    if (!shown || !shown.at) return;
    const p = dotPoint(shown.at.r, shown.at.c);
    ctx.fillStyle = COLORS.hintFill;
    ctx.beginPath();
    if (shown.at.type === 'clue') ctx.arc(p.x + cell / 2, p.y + cell / 2, cell * 0.33, 0, Math.PI * 2);
    else ctx.arc(p.x, p.y, cell * 0.22, 0, Math.PI * 2);
    ctx.fill();
}

function drawClues() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const v = clueValue(r, c);
            if (v === null) continue;
            const status = clueStatus(r, c);
            // Too many lines is shown by weight as well as colour.
            ctx.font = `${status === 'over' ? 'bold ' : ''}${Math.round(cell * 0.46)}px "Segoe UI", system-ui, sans-serif`;
            ctx.fillStyle = { ok: COLORS.clueOk, over: COLORS.clueOver, under: COLORS.clueUnder }[status];
            const p = dotPoint(r, c);
            ctx.fillText(String(v), p.x + cell / 2, p.y + cell / 2 + cell * 0.03);
        }
    }
}

function drawLines() {
    ctx.strokeStyle = state === 'won' ? COLORS.solvedLine : COLORS.line;
    ctx.lineWidth = Math.max(4, cell * 0.1);
    ctx.beginPath();
    for (const key of allEdgeKeys()) {
        if (edgeState(key) !== LINE) continue;
        const [a, b] = edgeEndpoints(key);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
}

function drawCrosses() {
    if (state === 'won') return;
    ctx.strokeStyle = COLORS.cross;
    ctx.lineWidth = Math.max(1.5, cell * 0.045);
    const arm = Math.max(3, cell * 0.1);
    ctx.beginPath();
    for (const key of allEdgeKeys()) {
        if (edgeState(key) !== CROSS) continue;
        const m = edgeMidpoint(key);
        ctx.moveTo(m.x - arm, m.y - arm);
        ctx.lineTo(m.x + arm, m.y + arm);
        ctx.moveTo(m.x + arm, m.y - arm);
        ctx.lineTo(m.x - arm, m.y + arm);
    }
    ctx.stroke();
}

function drawDots() {
    for (let r = 0; r <= rows; r++) {
        for (let c = 0; c <= cols; c++) {
            const p = dotPoint(r, c);
            const branch = dotDegree(r, c) > 2;     // three lines can never meet
            ctx.fillStyle = branch ? COLORS.badDot : COLORS.dot;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(2, cell * (branch ? 0.12 : 0.05)), 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawCursor() {
    if (!cursor.on || state !== 'playing') return;
    const p = dotPoint(cursor.r, cursor.c);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * 0.17, 0, Math.PI * 2);
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// Pointer input. A press that stays put cycles the nearest edge when it is let
// go. A press that travels draws along the dots it passes.
// ---------------------------------------------------------------------------
let stroke = null;

/** Forgets the press in progress. Anything it has drawn stays. */
function dropStroke() {
    if (!stroke) return;
    clearTimeout(stroke.timer);
    if (stroke.changes.length) commit(stroke.changes);
    stroke = null;
}

function pressDown(e) {
    if (state !== 'playing' || stroke || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* already lifted */ }
    cursor.on = false;
    const p = pointFromEvent(e);
    stroke = {
        id: e.pointerId, right: e.button === 2, start: p, last: p,
        from: null,               // the dot the drag has reached, once it is a drag
        value: null, changes: [], timer: 0,
    };
    hoverKey = pointerToEdge(p.x, p.y);
    if (e.pointerType !== 'mouse') {
        stroke.timer = setTimeout(() => {
            const key = pointerToEdge(p.x, p.y);
            dropStroke();
            hoverKey = null;
            if (key) markEdge(key, edgeState(key) === CROSS ? EMPTY : CROSS);
            if (navigator.vibrate) navigator.vibrate(15);
        }, HOLD_MS);
    }
    render();
}

/** Marks the edge from the last dot to this one, or takes it back off. */
function strokeTo(dot) {
    const from = stroke.from;
    stroke.from = dot;
    const key = edgeBetween(from, dot);
    if (!key) return;                 // cut across a cell: carry on from here
    const top = stroke.changes[stroke.changes.length - 1];
    if (top && top[0] === key) {      // slid back over the last piece
        edges[key] = top[1];
        stroke.changes.pop();
        moves--;
        return;
    }
    const mark = stroke.right ? CROSS : LINE;
    // The first edge decides whether this drag draws or rubs out.
    if (stroke.value === null) stroke.value = edges[key] === mark ? EMPTY : mark;
    const value = stroke.value;
    if (edges[key] === value || (value === EMPTY && edges[key] !== mark)) return;
    stroke.changes.push([key, edges[key]]);
    edges[key] = value;
    moves++;
}

function pressMove(e) {
    const p = pointFromEvent(e);
    if (!stroke) {
        const key = e.pointerType === 'mouse' ? pointerToEdge(p.x, p.y) : null;
        if (key !== hoverKey) { hoverKey = key; render(); }
        return;
    }
    if (e.pointerId !== stroke.id) return;
    if (!stroke.from) {
        const dx = p.x - stroke.start.x;
        const dy = p.y - stroke.start.y;
        const far = Math.hypot(dx, dy);
        if (far < Math.max(8, cell * 0.3)) return;
        clearTimeout(stroke.timer);
        // Start from the dot just behind, so a drag may begin half way along an edge.
        stroke.from = nearestDot(stroke.start.x - (dx / far) * cell * 0.3, stroke.start.y - (dy / far) * cell * 0.3);
        hoverKey = null;
    }
    // Walk the gap since the last report in small steps, so a fast drag misses nothing.
    const a = stroke.last;
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / (cell * 0.2)));
    const before = moves;
    for (let i = 1; i <= n; i++) {
        const dot = nearestDot(a.x + ((p.x - a.x) * i) / n, a.y + ((p.y - a.y) * i) / n);
        if (dot.away > cell * 0.4 || (dot.r === stroke.from.r && dot.c === stroke.from.c)) continue;
        strokeTo(dot);
        if (isSolved()) { settle(); return; }
    }
    stroke.last = p;
    if (moves !== before) settle();
    else render();
}

function pressUp(e) {
    if (!stroke || e.pointerId !== stroke.id) return;
    const { from, start, right } = stroke;
    dropStroke();
    hoverKey = null;
    if (!from && e.type === 'pointerup') {
        const key = pointerToEdge(start.x, start.y);
        if (key) cycleEdge(key, right);
    }
    refresh();
}

function initPointer() {
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', pressDown);
    canvas.addEventListener('pointermove', pressMove);
    canvas.addEventListener('pointerup', pressUp);
    canvas.addEventListener('pointercancel', pressUp);
    canvas.addEventListener('pointerleave', () => {
        if (!stroke && hoverKey) { hoverKey = null; render(); }
    });
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------
const ARROWS = { arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -1], arrowright: [0, 1] };
const DRAW = { w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1] };

function moveCursor([dr, dc]) {
    if (cursor.on || cursor.r || cursor.c || dr > 0 || dc > 0) {
        cursor.r = Math.max(0, Math.min(rows, cursor.r + dr));
        cursor.c = Math.max(0, Math.min(cols, cursor.c + dc));
    }
    cursor.on = true;
    render();
}

function onKey(e) {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === 'z') {
        e.preventDefault();
        undo();
        return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;     // the browser's own shortcuts

    if (ARROWS[k]) {
        if (state !== 'playing') return;
        e.preventDefault();
        moveCursor(ARROWS[k]);
        return;
    }
    if (k === ' ' || k === 'enter') {
        if (e.target.closest && e.target.closest('button')) return;   // presses that button
        e.preventDefault();
        if (!e.repeat && panelUp()) carryOn();
        return;
    }
    if (e.repeat) return;
    if (DRAW[k]) {
        if (state !== 'playing') return;
        cursor.on = true;
        const key = edgeBetween(cursor, { r: cursor.r + DRAW[k][0], c: cursor.c + DRAW[k][1] });
        if (!cycleEdge(key)) render();
    } else if (k === 'z' || k === 'u') undo();
    else if (k === 'h') hint();
    else if (k === 'r') restart();
    else if (k === 'n') openLevel(nextLevelIndex());
}

function carryOn() {
    openLevel(state === 'won' ? nextLevelIndex() : level);
}

function nextLevelIndex() {
    return (level + 1) % LEVELS.length;
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function init() {
    canvas = el('canvas');
    ctx = canvas.getContext('2d');
    readSave();
    buildLevelButtons();
    initPointer();
    document.addEventListener('keydown', onKey);
    onPress(el('btn-start'), carryOn);
    onPress(el('btn-undo'), undo);
    onPress(el('btn-hint'), hint);
    onPress(el('btn-restart'), restart);
    onPress(el('btn-next'), () => openLevel(nextLevelIndex()));

    loadLevel(save.last);       // draw the board behind the start panel
    restoreBoard();
    if (save.boards[LEVELS[level].name]) el('btn-start').textContent = 'Continue';

    const refit = () => { layout(); render(); };
    new ResizeObserver(refit).observe(el('board'));
    window.addEventListener('resize', refit);           // also a change of zoom
}

init();
