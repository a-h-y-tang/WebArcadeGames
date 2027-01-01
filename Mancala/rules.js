// Seedtime and Harvest: the rules (Kalah) and the neighbour's thinking.
// Nothing here touches the page or remembers anything between calls.
//
// A board is fourteen counts, in the order that seed is sown:
//
//          12 11 10  9  8  7        the neighbour's furrows
//      13                     6     the barns: 13 the neighbour's, 6 yours
//           0  1  2  3  4  5        your furrows
//
// Sides are 1, you, and 2, the neighbour.

const YOUR_BARN = 6;
const THEIR_BARN = 13;

const barnOf = (who) => (who === 1 ? YOUR_BARN : THEIR_BARN);
const other = (who) => 3 - who;
const firstPit = (who) => (who === 1 ? 0 : 7);
const isOwn = (who, i) => i >= firstPit(who) && i < firstPit(who) + 6;
const opposite = (i) => 12 - i;

/** Both sides start alike, each counting furrows from its own left. */
const newBoard = (furrows) => [...furrows, 0, ...furrows, 0];

function legalMoves(board, who) {
    const moves = [];
    for (let i = firstPit(who); i < firstPit(who) + 6; i++) if (board[i] > 0) moves.push(i);
    return moves;
}

/**
 * Sows one furrow. Returns null if it cannot be sown, or else
 *   board   the new board        path   each place a seed fell, in order
 *   last    the last of those    again  whether that earns another turn
 *   reaped  how many seeds were reaped, or 0
 *   over    whether the field is done, and then
 *   swept   the seeds still standing, by furrow, that went to their owners
 *   next    whose turn it is
 */
function sowPit(from, pit, who) {
    if (!isOwn(who, pit) || !from[pit]) return null;
    const board = from.slice();
    const path = [];
    let i = pit;
    board[pit] = 0;
    for (let seeds = from[pit]; seeds > 0; seeds--) {
        i = (i + 1) % 14;
        if (i === barnOf(other(who))) i = (i + 1) % 14;
        board[i]++;
        path.push(i);
    }

    let reaped = 0;
    if (isOwn(who, i) && board[i] === 1 && board[opposite(i)] > 0) {
        reaped = 1 + board[opposite(i)];
        board[barnOf(who)] += reaped;
        board[i] = 0;
        board[opposite(i)] = 0;
    }

    const over = !legalMoves(board, 1).length || !legalMoves(board, 2).length;
    const swept = new Array(14).fill(0);
    if (over) {
        for (const side of [1, 2]) {
            for (const p of legalMoves(board, side)) {
                swept[p] = board[p];
                board[barnOf(side)] += board[p];
                board[p] = 0;
            }
        }
    }
    const again = i === barnOf(who);
    return { board, path, last: i, again, reaped, over, swept, next: again ? who : other(who) };
}

/** 1 or 2 for the side with the fuller barn, or 0. */
function leader(board) {
    const lead = board[YOUR_BARN] - board[THEIR_BARN];
    return lead > 0 ? 1 : lead < 0 ? 2 : 0;
}

/** How far `who` comes out ahead, in seeds, looking `depth` sowings on (negamax, alpha-beta). */
function outlook(board, who, depth, alpha, beta) {
    if (depth === 0) return board[barnOf(who)] - board[barnOf(other(who))];
    let best = -Infinity;
    // From the barn end: those moves more often earn a turn, which prunes sooner.
    for (const pit of legalMoves(board, who).reverse()) {
        const value = valueOf(sowPit(board, pit, who), who, depth, alpha, beta);
        if (value > best) best = value;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
    }
    return best;
}

/** What a sowing is worth to the side that made it. */
function valueOf(result, who, depth, alpha, beta) {
    if (result.over) return result.board[barnOf(who)] - result.board[barnOf(other(who))];
    if (result.next === who) return outlook(result.board, who, depth - 1, alpha, beta);
    return -outlook(result.board, other(who), depth - 1, -beta, -alpha);
}

/** The best furrow to sow, looking `depth` sowings ahead. */
function bestMove(board, who, depth) {
    let best = -1;
    let most = -Infinity;
    for (const pit of legalMoves(board, who).reverse()) {
        const result = sowPit(board, pit, who);
        // Between equals, another turn is worth having. Half a seed changes no other choice.
        const value = valueOf(result, who, depth, most - 1, Infinity) + (result.again ? 0.5 : 0);
        if (value > most) {
            most = value;
            best = pit;
        }
    }
    return best;
}

/** A neighbour's move: the best they can see, but for the share of turns on which they sow any furrow. */
function chooseMove(board, who, { depth, slip }, rng) {
    if (rng() < slip) {
        const moves = legalMoves(board, who);
        return moves[Math.floor(rng() * moves.length)];
    }
    return bestMove(board, who, depth);
}
