// Ultimate Tic-Tac-Toe: the rules, and the computer player. Nothing here
// touches the page.
//
// A position is { cells, boards, active, turn }:
//   cells   81 marks, nine for each board in turn (see cellIndex)
//   boards  what has become of each of the nine boards: EMPTY while it is
//           open, X or O once won, DRAW if it is full or closed
//   active  the board that must be played in, or ANY
//   turn    X or O

const EMPTY = 0;
const X = 1;
const O = 2;
const DRAW = 3;
const ANY = -1;

// The eight lines of a nine-square board, for the small boards and the big one.
const LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
];

const other = (side) => (side === X ? O : X);
const cellIndex = (b, c) => b * 9 + c;
const cellPlace = (i) => [Math.floor(i / 9), i % 9];

/** What has become of the nine cells that start at `from`. */
function boardStatus(cells, from) {
    for (const [a, b, c] of LINES) {
        const v = cells[from + a];
        if (v && v === cells[from + b] && v === cells[from + c]) return v;
    }
    for (let i = from; i < from + 9; i++) if (!cells[i]) return EMPTY;
    return DRAW;
}

/**
 * A position to play from. `marks` gives any boards already begun, each as nine
 * digits; `closed` lists boards taken out of the game; `first` is who starts.
 */
function makePosition({ marks = {}, closed = [], active = ANY, first = X, turn = first } = {}) {
    const cells = new Uint8Array(81);
    for (const [b, nine] of Object.entries(marks)) {
        for (let c = 0; c < 9; c++) cells[cellIndex(Number(b), c)] = Number(nine[c]);
    }
    const boards = Uint8Array.from({ length: 9 }, (_, b) => (closed.includes(b) ? DRAW : boardStatus(cells, b * 9)));
    return { cells, boards, active, turn };
}

function copyPosition(pos) {
    return { ...pos, cells: pos.cells.slice(), boards: pos.boards.slice() };
}

function canPlay(pos, b, c) {
    return pos.boards[b] === EMPTY && pos.cells[cellIndex(b, c)] === EMPTY
        && (pos.active === ANY || pos.active === b);
}

/** Every cell the side to move may play, best squares first, which helps the search. */
const CELL_ORDER = [4, 0, 2, 6, 8, 1, 3, 5, 7];
function orderedMoves(pos) {
    const moves = [];
    for (const b of pos.active === ANY ? CELL_ORDER : [pos.active]) {
        for (const c of CELL_ORDER) if (canPlay(pos, b, c)) moves.push(cellIndex(b, c));
    }
    return moves;
}

const movesFor = (pos) => orderedMoves(pos).sort((a, b) => a - b);

/** Plays cell i for the side to move. It must be allowed. */
function playMove(pos, i) {
    const [b, c] = cellPlace(i);
    pos.cells[i] = pos.turn;
    pos.boards[b] = boardStatus(pos.cells, b * 9);
    pos.active = pos.boards[c] === EMPTY ? c : ANY;
    pos.turn = other(pos.turn);
}

/** The three boards that won the game, or null. */
function winningLine(pos) {
    return LINES.find(([a, b, c]) => {
        const v = pos.boards[a];
        return (v === X || v === O) && v === pos.boards[b] && v === pos.boards[c];
    }) || null;
}

/** X or O if that side has won, DRAW if nobody can move, EMPTY while the game goes on. */
function outcome(pos) {
    const line = winningLine(pos);
    if (line) return pos.boards[line[0]];
    return pos.boards.includes(EMPTY) ? EMPTY : DRAW;
}

// ---------------------------------------------------------------------------
// The computer
// ---------------------------------------------------------------------------

const WIN = 1e6;
const LINE_WORTH = [0, 16, 60]; // a line with this many boards won and the rest open

/**
 * How near a side is to winning a board, from its nine cells: every line the
 * other side has not blocked counts, and much more with two marks in it.
 */
const PROMISE = [0, 1, 4, 0];
function promise(cells, from, side) {
    let sum = 0;
    for (const line of LINES) {
        let mine = 0;
        for (const c of line) {
            const v = cells[from + c];
            if (v === side) mine++;
            else if (v) { mine = 0; break; }
        }
        sum += PROMISE[mine];
    }
    return sum;
}

/** How good a position is for `side`, counting only lines of boards still open to it. */
function weighSide(pos, side) {
    const hopes = [];
    for (let b = 0; b < 9; b++) hopes[b] = pos.boards[b] ? 0 : promise(pos.cells, b * 9, side);
    let sum = 0;
    for (const line of LINES) {
        let won = 0, hope = 0;
        for (const b of line) {
            if (pos.boards[b] === side) won++;
            else if (pos.boards[b]) { won = -1; break; }
            hope += hopes[b];
        }
        if (won >= 0) sum += LINE_WORTH[won] + hope * (1 + 2 * won);
    }
    return sum;
}

const weigh = (pos) => weighSide(pos, pos.turn) - weighSide(pos, other(pos.turn));

/** How good the position is for the side to move, looking `depth` moves on. */
function search(pos, depth, low, high, budget) {
    const result = outcome(pos);
    if (result) return result === DRAW ? 0 : -(WIN + depth); // sooner is worse
    if (depth === 0) return weigh(pos);
    for (const i of orderedMoves(pos)) {
        const score = tryMove(pos, i, depth, low, high, budget);
        if (budget.left < 0) return 0; // thrown away by bestMove
        if (score > low) low = score;
        if (low >= high) break;
    }
    return low;
}

/** Plays move i, scores what follows for the side that played it, and takes it back. */
function tryMove(pos, i, depth, low, high, budget) {
    budget.left--;
    const { active, turn } = pos;
    const b = Math.floor(i / 9);
    playMove(pos, i);
    const score = -search(pos, depth - 1, -high, -low, budget);
    pos.cells[i] = EMPTY;
    pos.boards[b] = EMPTY; // it was open, or i could not have been played
    pos.active = active;
    pos.turn = turn;
    return score;
}

function shuffle(list, rand) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

/**
 * The computer's move for the side to play. `skill.nodes` is how many positions
 * it may look at, and `skill.slip` how often it plays any move at all instead. It never
 * misses a move that wins the game.
 */
function bestMove(pos, { nodes, slip }, rand) {
    const moves = shuffle(orderedMoves(pos), rand);
    for (const i of moves) {
        const next = copyPosition(pos);
        playMove(next, i);
        if (outcome(next) === pos.turn) return i;
    }
    if (rand() < slip) return moves[0];

    // One move deeper each time, the best so far first, until the budget is spent.
    const work = copyPosition(pos);
    const budget = { left: nodes };
    let best = moves[0];
    for (let depth = 1; depth <= 81; depth++) {
        let low = -Infinity, found = best;
        for (const i of [best, ...moves.filter((m) => m !== best)]) {
            const score = tryMove(work, i, depth, low, Infinity, budget);
            if (budget.left < 0) return best;
            if (score > low) { low = score; found = i; }
        }
        best = found;
        if (Math.abs(low) >= WIN) break; // settled
    }
    return best;
}

/** A repeatable stand-in for Math.random, for tests. */
function seeded(seed) {
    let t = seed >>> 0;
    return () => {
        t = (t + 0x6D2B79F5) >>> 0;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
