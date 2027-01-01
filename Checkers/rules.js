// Checkers: the rules and the computer. Nothing here touches the page.
//
// The 32 dark squares are numbered 0 to 31 in reading order, from Black's side
// down. A position is never changed, only replaced:
//   { cells, turn, trail }
// where `trail` holds each position since the last jump or man moved.

const EMPTY = 0, RED = 1, BLACK = 2, RED_KING = 3, BLACK_KING = 4;
const SIZE = 8, SQUARES = 32, MEN = 12;
const QUIET_LIMIT = 80; // turns without a jump or a man moved before a draw: 40 each

const other = (side) => 3 - side;
const sideOf = (piece) => (piece === EMPTY ? 0 : piece % 2 ? RED : BLACK);
const isKing = (piece) => piece > BLACK;
const rowOf = (i) => i >> 2;
const colOf = (i) => (i & 3) * 2 + (rowOf(i) % 2 ? 0 : 1);

/** The square in this row and column, or -1 if it is light or off the board. */
function squareAt(row, col) {
    const on = row >= 0 && row < SIZE && col >= 0 && col < SIZE && (row + col) % 2 === 1;
    return on ? row * 4 + (col >> 1) : -1;
}

/** Whether this is the row where a side's men are crowned. */
const isFarRow = (side, i) => rowOf(i) === (side === RED ? 0 : SIZE - 1);

/** WAYS[piece][square]: each way it can go, as [the next square, the one beyond or -1]. */
const WAYS = [EMPTY, RED, BLACK, RED_KING, BLACK_KING].map((piece) => Array.from({ length: SQUARES }, (_, i) => {
    const rows = { [RED]: [-1], [BLACK]: [1], [RED_KING]: [-1, 1], [BLACK_KING]: [1, -1] }[piece] || [];
    const ways = rows.flatMap((dr) => [-1, 1].map((dc) => [1, 2].map((n) => squareAt(rowOf(i) + dr * n, colOf(i) + dc * n))));
    return ways.filter(([next]) => next >= 0);
}));

const keyOf = (cells, turn) => cells.join('') + turn;
const newPosition = (cells, turn) => ({ cells, turn, trail: [keyOf(cells, turn)] });

/** The start of a game, with this side to move first. */
function opening(first) {
    return newPosition(Array.from({ length: SQUARES }, (_, i) => (i < MEN ? BLACK : i >= SQUARES - MEN ? RED : EMPTY)), first);
}

const piecesLeft = (cells, side) => cells.filter((p) => sideOf(p) === side).length;
const kingsLeft = (cells, side) => cells.filter((p) => isKing(p) && sideOf(p) === side).length;

// ---------------------------------------------------------------------------
// Turns: { from, path, takes }, where `path` is each square landed on
// ---------------------------------------------------------------------------

/** Adds every whole jump going on from `at`. Returns whether there was one. */
function addJumps(cells, piece, from, at, path, takes, list) {
    let found = false;
    for (const [over, land] of WAYS[piece][at]) {
        const victim = cells[over];
        if (land < 0 || cells[land] !== EMPTY || sideOf(victim) !== other(sideOf(piece))) continue;
        found = true;
        const further = [...path, land], taken = [...takes, over];
        cells[over] = EMPTY;
        const crowned = !isKing(piece) && isFarRow(sideOf(piece), land);
        if (crowned || !addJumps(cells, piece, from, land, further, taken, list)) list.push({ from, path: further, takes: taken });
        cells[over] = victim;
    }
    return found;
}

function jumpsFor(cells, side) {
    const list = [];
    for (let i = 0; i < SQUARES; i++) {
        const piece = cells[i];
        if (sideOf(piece) !== side) continue;
        cells[i] = EMPTY; // a king may come round to where it began
        addJumps(cells, piece, i, i, [], [], list);
        cells[i] = piece;
    }
    return list;
}

/** Every legal turn. If there is a jump, only jumps are legal. */
function turnsFor(cells, side) {
    const jumps = jumpsFor(cells, side);
    if (jumps.length) return jumps;
    const slides = [];
    for (let i = 0; i < SQUARES; i++) {
        if (sideOf(cells[i]) !== side) continue;
        for (const [next] of WAYS[cells[i]][i]) {
            if (cells[next] === EMPTY) slides.push({ from: i, path: [next], takes: [] });
        }
    }
    return slides;
}

/** The cells after a turn, or after the first part of a jump. */
function moved(cells, { from, path, takes }) {
    const after = cells.slice();
    const piece = cells[from], to = path.at(-1);
    after[from] = EMPTY;
    for (const i of takes) after[i] = EMPTY;
    after[to] = !isKing(piece) && isFarRow(piece, to) ? piece + 2 : piece;
    return after;
}

function playTurn(pos, turn) {
    const cells = moved(pos.cells, turn);
    const next = newPosition(cells, other(pos.turn));
    const forGood = turn.takes.length || !isKing(pos.cells[turn.from]);
    return forGood ? next : { ...next, trail: [...pos.trail, ...next.trail] };
}

/** Turns since the last jump or man moved. */
const quietTurns = (pos) => Math.max(0, pos.trail.length - 1);

const timesSeen = (pos) => pos.trail.filter((key) => key === pos.trail.at(-1)).length;

/** Null while the game goes on, or { winner, why }, where winner 0 is a draw. */
function outcome(pos) {
    if (!piecesLeft(pos.cells, pos.turn)) return { winner: other(pos.turn), why: 'taken' };
    if (!turnsFor(pos.cells, pos.turn).length) return { winner: other(pos.turn), why: 'stuck' };
    if (timesSeen(pos) >= 3) return { winner: 0, why: 'repeat' };
    if (quietTurns(pos) >= QUIET_LIMIT) return { winner: 0, why: 'quiet' };
    return null;
}

// ---------------------------------------------------------------------------
// The computer
// ---------------------------------------------------------------------------

const WIN = 100000;
const DEEPEST = 24;
const WHIM = 4; // a man is worth 100: enough to vary its games without weakening it

/**
 * The computer's turn, or null if there is none. `skill` sets how well it plays:
 *   slip   the share of turns played without thinking
 *   nodes  how many positions it may look at beyond its very next turn
 * `random` returns 0 to 1, as Math.random does. `turns` narrows the choice, for
 * a jump already begun.
 */
function bestTurn(pos, { nodes, slip = 0 }, random = Math.random, turns = turnsFor(pos.cells, pos.turn)) {
    if (!turns.length) return null;
    if (random() < slip) return turns[Math.floor(random() * turns.length)];
    if (turns.length === 1) return turns[0];

    const ranked = turns.map((turn) => {
        const next = playTurn(pos, turn);
        return { turn, cells: next.cells, whim: random() * WHIM, again: timesSeen(next) > 1 };
    });
    // Look one turn further each time until the allowance is spent. A search cut
    // short is dropped, and the best turn so far goes first in the next.
    // Looking one turn ahead is always finished, whatever the allowance.
    const budget = { left: Infinity };
    let best = ranked[0];
    for (let depth = 1; depth <= DEEPEST; depth++) {
        let top = -Infinity, found = null;
        for (const choice of ranked) {
            let value = choice.whim - search(choice.cells, other(pos.turn), depth - 1, 1, -Infinity, choice.whim - top, budget);
            if (budget.left < 0) break;
            if (choice.again) value = Math.min(value, 0); // on the way to a draw
            if (value > top) { top = value; found = choice; }
        }
        if (budget.left < 0) break;
        best = found;
        ranked.splice(ranked.indexOf(best), 1);
        ranked.unshift(best);
        if (Math.abs(top) > WIN / 2) break; // settled, one way or the other
        if (depth === 1) budget.left = nodes;
    }
    return best.turn;
}

/** Alpha-beta search: what a position is worth to `side`, who is to play. */
function search(cells, side, depth, ply, alpha, beta, budget) {
    if (--budget.left < 0) return 0; // the caller throws this search away
    let turns;
    if (depth <= 0) {
        // Never stop to judge in the middle of an exchange.
        turns = jumpsFor(cells, side);
        if (!turns.length) return judge(cells, side);
    } else {
        turns = turnsFor(cells, side);
        if (!turns.length) return ply - WIN;
    }
    for (const turn of turns) {
        const value = -search(moved(cells, turn), other(side), depth - 1, ply + 1, -beta, -alpha, budget);
        if (value > alpha) alpha = value;
        if (alpha >= beta || budget.left < 0) break;
    }
    return alpha;
}

/** An unfinished position: pieces first, then men near a crown, guards at home and the middle. */
function judge(cells, side) {
    let value = 0, pieces = 0, red = 0;
    const mine = [], theirs = [];
    for (let i = 0; i < SQUARES; i++) {
        const piece = cells[i];
        if (piece === EMPTY) continue;
        const owner = sideOf(piece);
        const row = rowOf(i), col = colOf(i);
        const steps = owner === RED ? SIZE - 1 - row : row; // from its own side
        let worth = isKing(piece) ? 150 : 100 + steps * 3 + (steps === 0 ? 8 : 0);
        if (col > 1 && col < 6 && row > 1 && row < 6) worth += 4;
        value += owner === side ? worth : -worth;
        red += owner === RED ? 1 : 0;
        pieces++;
        if (isKing(piece)) (owner === side ? mine : theirs).push(i);
    }
    // The side ahead gains by trading, and its kings by closing in.
    const lead = (side === RED ? 1 : -1) * (2 * red - pieces);
    value += Math.round((lead * 60) / pieces);
    if (pieces <= 8 && lead) {
        const hunters = lead > 0 ? mine : theirs;
        const prey = lead > 0 ? other(side) : side;
        let far = 0;
        for (const i of hunters) {
            let near = SIZE;
            for (let j = 0; j < SQUARES; j++) {
                if (sideOf(cells[j]) === prey) near = Math.min(near, Math.max(Math.abs(rowOf(i) - rowOf(j)), Math.abs(colOf(i) - colOf(j))));
            }
            far += near;
        }
        value -= Math.sign(lead) * far * 3;
    }
    return value;
}
