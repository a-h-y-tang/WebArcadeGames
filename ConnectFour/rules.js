// Four Anchors: the rules, and the computer player. Nothing here touches the page.
//
// A position is { cells, turn }:
//   cells   42 places, seven to a row, from the top left down to the sea bed
//   turn    RED or YELLOW

const COLS = 7;
const ROWS = 6;
const EMPTY = 0;
const RED = 1;
const YELLOW = 2;
const ROCK = 3;  // there from the start, and nobody's
const DRAW = 4;  // an outcome only

const CENTRE_OUT = [3, 2, 4, 1, 5, 0, 6];
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];

const other = (side) => (side === RED ? YELLOW : RED);
const cellIndex = (row, col) => row * COLS + col;

// Every line of four, as cell indexes, and the lines through each cell.
const LINES = [];
for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
        for (const [down, right] of DIRECTIONS) {
            const endRow = row + down * 3, endCol = col + right * 3;
            if (endRow >= ROWS || endCol < 0 || endCol >= COLS) continue;
            LINES.push([0, 1, 2, 3].map((k) => cellIndex(row + down * k, col + right * k)));
        }
    }
}
const LINES_AT = Array.from({ length: COLS * ROWS }, (_, i) => LINES.filter((line) => line.includes(i)));

/**
 * Builds a position. `rows` gives the lowest rows of the sea, the bed last, as
 * strings of the digits above; rows left out are empty.
 */
function makePosition({ rows = [], turn = RED } = {}) {
    const cells = rows.join('').padStart(COLS * ROWS, '0');
    return { cells: [...cells].map(Number), turn };
}

const copyPosition = ({ cells, turn }) => ({ cells: cells.slice(), turn });

/** Where an anchor cast in a column comes to rest, or -1 if the column is full. */
function landingCell(pos, col) {
    for (let i = cellIndex(ROWS - 1, col); i >= 0; i -= COLS) if (pos.cells[i] === EMPTY) return i;
    return -1;
}

/** The columns that can still be played, the middle ones first. */
const openColumns = (pos) => CENTRE_OUT.filter((col) => pos.cells[col] === EMPTY);

/** Casts an anchor for whoever's turn it is. The column must be open. Returns where it lands. */
function playMove(pos, col) {
    const i = landingCell(pos, col);
    pos.cells[i] = pos.turn;
    pos.turn = other(pos.turn);
    return i;
}

function takeBack(pos, i) {
    pos.cells[i] = EMPTY;
    pos.turn = other(pos.turn);
}

const isLine = (cells, [a, b, c, d]) => (cells[a] === RED || cells[a] === YELLOW)
    && cells[a] === cells[b] && cells[a] === cells[c] && cells[a] === cells[d];

/** Every cell that is part of a winning line. */
function winningCells(pos) {
    return [...new Set(LINES.filter((line) => isLine(pos.cells, line)).flat())];
}

/** RED, YELLOW, DRAW, or EMPTY while the game goes on. */
function outcome(pos) {
    const line = LINES.find((l) => isLine(pos.cells, l));
    if (line) return pos.cells[line[0]];
    return openColumns(pos).length ? EMPTY : DRAW;
}

// ---------------------------------------------------------------------------
// The computer
// ---------------------------------------------------------------------------

const WIN = 100_000;
const WORTH = [0, 1, 5, 25]; // a line still open to one side, by the anchors it has there

/** Whether an anchor for `side` in the empty cell `i` would make four. */
function wouldWin(cells, i, side) {
    return LINES_AT[i].some((line) => line.every((k) => k === i || cells[k] === side));
}

/** The column that wins at once for `side`, or -1. */
function winningColumn(pos, side) {
    const col = openColumns(pos).find((c) => wouldWin(pos.cells, landingCell(pos, c), side));
    return col === undefined ? -1 : col;
}

/** How good a position looks for the side to move, without playing on. */
function weigh({ cells, turn }) {
    let total = 0;
    for (const line of LINES) {
        let mine = 0, theirs = 0;
        for (const i of line) {
            if (cells[i] === turn) mine++;
            else if (cells[i] !== EMPTY) theirs += cells[i] === ROCK ? 9 : 1; // a rock spoils it for both
        }
        if (!theirs) total += WORTH[mine];
        else if (!mine && theirs < 4) total -= WORTH[theirs];
    }
    return total;
}

/**
 * Alpha-beta search. Returns the value for the side to move, or null once
 * `budget.nodes` positions have been looked at.
 */
function search(pos, depth, alpha, beta, budget) {
    if (budget.nodes-- <= 0) return null;
    const columns = openColumns(pos);
    if (!columns.length) return 0;
    if (winningColumn(pos, pos.turn) >= 0) return WIN + depth; // the sooner the better
    if (!depth) return weigh(pos);
    for (const col of columns) {
        const i = playMove(pos, col);
        const value = search(pos, depth - 1, -beta, -alpha, budget);
        takeBack(pos, i);
        if (value === null) return null;
        if (-value > alpha) alpha = -value;
        if (alpha >= beta) break;
    }
    return alpha;
}

/**
 * The column to play. `nodes` is how many positions may be looked at and `slip`
 * the share of moves made at random. A win at hand is never missed.
 */
function bestMove(pos, { nodes, slip }, random) {
    const win = winningColumn(pos, pos.turn);
    if (win >= 0) return win;
    let columns = openColumns(pos);
    if (random() < slip) return columns[Math.floor(random() * columns.length)];
    const block = winningColumn(pos, other(pos.turn));
    if (block >= 0) return block;

    const board = copyPosition(pos);
    const budget = { nodes };
    const left = board.cells.filter((v) => v === EMPTY).length;
    for (let depth = 0; depth < left; depth++) {
        const values = new Map();
        let best = -Infinity;
        for (const col of columns) {
            const i = playMove(board, col);
            const value = search(board, depth, -Infinity, -best, budget);
            takeBack(board, i);
            if (value === null) return columns[0]; // the best of the last full look
            values.set(col, -value);
            best = Math.max(best, -value);
        }
        columns = columns.slice().sort((a, b) => values.get(b) - values.get(a));
        if (Math.abs(best) >= WIN) break; // decided: nothing deeper can change it
    }
    return columns[0];
}
