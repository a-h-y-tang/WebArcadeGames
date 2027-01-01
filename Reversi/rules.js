// Two Great Lights: the rules of Reversi, and how the computer chooses a move.
// Nothing here touches the page.
//
// `cells` is a flat 10 x 10 array: up to 8 x 8 squares inside a rim of clouds,
// so a line always ends without checking for the edge.

const EMPTY = 0, SUN = 1, MOON = 2, CLOUD = 3;
const W = 10;
const DIRS = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
const AXES = [1, W - 1, W, W + 1];

const other = (side) => SUN + MOON - side;
const cellIndex = (r, c) => (r + 1) * W + c + 1;
const cellPlace = (i) => [Math.floor(i / W) - 1, (i % W) - 1];

const MARKS = { '.': EMPTY, S: SUN, M: MOON, '#': CLOUD };

function parseSky(rows) {
    const cells = new Int8Array(W * W).fill(CLOUD);
    rows.forEach((row, r) => [...row].forEach((mark, c) => { cells[cellIndex(r, c)] = MARKS[mark]; }));
    return { size: rows.length, cells };
}

/** The discs that `side` would turn by playing at i. None means it may not. */
function flipsAt(cells, i, side) {
    const flips = [];
    if (cells[i] !== EMPTY) return flips;
    const opp = other(side);
    for (const d of DIRS) {
        let j = i + d;
        while (cells[j] === opp) j += d;
        if (cells[j] === side) for (j -= d; j !== i; j -= d) flips.push(j);
    }
    return flips;
}

function canPlay(cells, i, side) {
    if (cells[i] !== EMPTY) return false;
    const opp = other(side);
    for (const d of DIRS) {
        let j = i + d;
        if (cells[j] !== opp) continue;
        while (cells[j] === opp) j += d;
        if (cells[j] === side) return true;
    }
    return false;
}

function movesFor(cells, side) {
    const moves = [];
    for (let i = W; i < W * W - W; i++) if (canPlay(cells, i, side)) moves.push(i);
    return moves;
}

/** Plays at i and returns the discs turned. */
function applyMove(cells, i, side) {
    const flips = flipsAt(cells, i, side);
    cells[i] = side;
    for (const j of flips) cells[j] = side;
    return flips;
}

/** Who plays after `side` has moved, or 0 when neither can. */
function nextSide(cells, side) {
    if (movesFor(cells, other(side)).length) return other(side);
    return movesFor(cells, side).length ? side : 0;
}

/** How many squares hold each value: counts[SUN], counts[MOON], counts[EMPTY]. */
function count(cells) {
    const counts = [0, 0, 0, 0];
    for (const v of cells) counts[v]++;
    return counts;
}

// ---------------------------------------------------------------------------
// The computer
// ---------------------------------------------------------------------------

const CORNER = 100;
const WIN = 10_000; // a finished game outweighs any judgement of an unfinished one

/**
 * What each square is worth. A disc can only be turned along an axis with a
 * square on both sides, so one closed in on all four axes is safe for good: a
 * corner, or a corner made by clouds. Squares beside one still empty give it away.
 */
function weigh(cells) {
    const worth = new Int16Array(W * W);
    const safe = [];
    for (let i = 0; i < cells.length; i++) {
        if (cells[i] === CLOUD) continue;
        const closed = AXES.filter((d) => cells[i + d] === CLOUD || cells[i - d] === CLOUD).length;
        worth[i] = [0, 1, 3, 8, CORNER][closed];
        if (closed === AXES.length) safe.push(i);
    }
    for (const i of safe) {
        if (cells[i] !== EMPTY) continue;
        for (const d of DIRS) {
            const j = i + d;
            if (cells[j] === CLOUD || worth[j] === CORNER) continue;
            worth[j] = Math.min(worth[j], d === 1 || d === -1 || d === W || d === -W ? -20 : -40);
        }
    }
    return worth;
}

/**
 * The computer's move, or -1 if there is none. `skill` sets how well it plays:
 *   slip   the share of moves made without thinking
 *   nodes  how many positions it may look at (0: only the move itself)
 *   end    with this many squares left it plays the rest perfectly
 * `random` returns 0 to 1, as Math.random does.
 */
function bestMove(cells, side, { nodes, end, slip }, random) {
    const board = Int8Array.from(cells);
    const worth = weigh(board);
    const moves = movesFor(board, side);
    if (moves.length < 2) return moves.length ? moves[0] : -1;

    const counts = count(board);
    const opening = counts[SUN] + counts[MOON] < 6; // a chance reply, so games differ
    if (opening || random() < slip) return moves[Math.floor(random() * moves.length)];

    moves.sort((a, b) => worth[b] - worth[a]);
    if (counts[EMPTY] <= end) return searchMoves(board, side, moves, counts[EMPTY], worth, { left: Infinity }).move;

    let best = moves[0], bestValue = -Infinity;
    for (const i of moves) {
        const value = worth[i] + flipsAt(board, i, side).length;
        if (value > bestValue) { bestValue = value; best = i; }
    }
    // Look one move further each time until the allowance is spent. A search cut
    // short is dropped, and the best move so far goes first in the next.
    const budget = { left: nodes };
    for (let depth = 2; budget.left > 0 && depth < counts[EMPTY]; depth++) {
        moves.splice(moves.indexOf(best), 1);
        moves.unshift(best);
        const found = searchMoves(board, side, moves, depth, worth, budget);
        if (budget.left > 0) best = found.move;
    }
    return best;
}

function searchMoves(board, side, moves, depth, worth, budget) {
    let alpha = -Infinity, move = moves[0];
    for (const i of moves) {
        const value = tryMove(board, i, side, depth, alpha, Infinity, worth, budget);
        if (value > alpha) { alpha = value; move = i; }
    }
    return { move, value: alpha };
}

/** What playing at i is worth to `side`. The board is left as it was. */
function tryMove(board, i, side, depth, alpha, beta, worth, budget) {
    const flips = applyMove(board, i, side);
    const value = -search(board, other(side), depth - 1, -beta, -alpha, worth, budget, false);
    board[i] = EMPTY;
    for (const j of flips) board[j] = other(side);
    return value;
}

/** Alpha-beta search: what the position is worth to `side`, who is to move. */
function search(board, side, depth, alpha, beta, worth, budget, passed) {
    if (--budget.left <= 0) return 0; // the caller throws this search away
    const moves = movesFor(board, side);
    if (!moves.length) {
        if (passed) {
            const counts = count(board);
            const lead = counts[side] - counts[other(side)];
            return Math.sign(lead) * WIN + lead;
        }
        return -search(board, other(side), depth, -beta, -alpha, worth, budget, true);
    }
    if (depth <= 0) return judge(board, side, moves.length, worth);
    moves.sort((a, b) => worth[b] - worth[a]);
    for (const i of moves) {
        alpha = Math.max(alpha, tryMove(board, i, side, depth, alpha, beta, worth, budget));
        if (alpha >= beta) break;
    }
    return alpha;
}

/** An unfinished position: good squares held, and more places to play than the other side. */
function judge(board, side, mobility, worth) {
    const opp = other(side);
    let value = (mobility - movesFor(board, opp).length) * 6;
    for (let i = W; i < W * W - W; i++) {
        if (board[i] === side) value += worth[i];
        else if (board[i] === opp) value -= worth[i];
    }
    return value;
}

/** Repeatable random numbers, for tests. */
function seeded(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
