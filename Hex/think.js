// Hex: how the computer chooses. It tries out moves by finishing the game many
// times over at random, and leans towards the ones that win (a tree search with
// "all moves as first" values). Nothing here touches the page.

const SWAP_LOOK = { times: 5, playouts: 600 }; // one search may go astray, but several rarely agree on it
const FAIR = 0.52; // the value of answering a fair opening: a little over half, as the best of many guesses runs high
const LEAN = 3000; // how long a cell's value from anywhere in a game outweighs its own results

/** A board with a border, so that every cell has six neighbours. The border counts as each side's stones. */
class Trial {
    constructor(table) {
        const { size, cells } = table;
        this.size = size;
        this.wide = size + 2;
        this.ways = AROUND.map(([dr, dc]) => dr * this.wide + dc);
        this.start = new Uint8Array(this.wide * this.wide);
        for (let k = 1; k <= size; k++) {
            this.start[k] = this.start[(size + 1) * this.wide + k] = RED;
            this.start[k * this.wide] = this.start[k * this.wide + size + 1] = BLUE;
        }
        this.inner = cells.map((_, i) => (Math.floor(i / size) + 1) * this.wide + (i % size) + 1);
        cells.forEach((v, i) => { this.start[this.inner[i]] = v; });
        this.board = new Uint8Array(this.start);
        this.free = new Uint16Array(cells.length);  // the empty cells, in any order
        this.where = new Uint16Array(this.start.length); // and where each comes in `free`
        this.stack = new Uint16Array(cells.length);
        this.seen = new Uint8Array(this.start.length);
        this.empties = Uint16Array.from(this.inner.filter((p) => this.start[p] === EMPTY));
    }

    reset() {
        this.board.set(this.start);
        this.left = this.empties.length;
        this.free.set(this.empties);
        for (let k = 0; k < this.left; k++) this.where[this.free[k]] = k;
    }

    put(p, side) {
        this.board[p] = side;
        const last = this.free[--this.left];
        this.free[this.where[p]] = last;
        this.where[last] = this.where[p];
    }

    /** The cell that mends a side's bridge the stone at p has just broken into, or 0. */
    mend(p, side) {
        const { board, ways } = this;
        const from = Math.floor(Math.random() * 6);
        for (let k = from; k < from + 6; k++) {
            const gap = p + ways[(k + 1) % 6];
            if (board[gap] === EMPTY && board[p + ways[k % 6]] === side && board[p + ways[(k + 2) % 6]] === side) return gap;
        }
        return 0;
    }

    /** Fills the board by turns, by chance but mending bridges, and returns the winner. */
    finish(side, last) {
        while (this.left) {
            const p = (last && this.mend(last, side)) || this.free[Math.floor(Math.random() * this.left)];
            this.put(p, side);
            last = p;
            side = other(side);
        }
        return this.redJoined() ? RED : BLUE;
    }

    redJoined() {
        const { board, ways, wide, size, stack, seen } = this;
        seen.fill(0);
        let n = 0;
        for (let p = wide + 1; p <= wide + size; p++) if (board[p] === RED) { stack[n++] = p; seen[p] = 1; }
        const goal = size * wide;
        while (n) {
            const p = stack[--n];
            if (p > goal) return true;
            for (let k = 0; k < 6; k++) {
                const q = p + ways[k];
                if (q > wide && board[q] === RED && !seen[q]) { seen[q] = 1; stack[n++] = q; }
            }
        }
        return false;
    }
}

/** A position in the tree: for each move, results of its own (n, won) and from anywhere later (allN, allWon). */
class Spot {
    constructor(trial, side) {
        this.side = side;
        this.cells = trial.free.slice(0, trial.left);
        this.visits = 0;
        const count = this.cells.length;
        this.n = new Float32Array(count);
        this.won = new Float32Array(count);
        this.allN = new Float32Array(count);
        this.allWon = new Float32Array(count);
        this.next = new Array(count).fill(null);
    }

    choose() {
        const lean = Math.sqrt(LEAN / (3 * this.visits + LEAN));
        let best = 0;
        let bestValue = -1;
        for (let k = 0; k < this.cells.length; k++) {
            const all = this.allN[k] ? this.allWon[k] / this.allN[k] : 0.5;
            const own = this.n[k] ? this.won[k] / this.n[k] : all;
            const value = lean * all + (1 - lean) * own;
            if (value > bestValue) { bestValue = value; best = k; }
        }
        return best;
    }

    learn(k, board, winner) {
        const win = winner === this.side ? 1 : 0;
        this.visits++;
        this.n[k]++;
        this.won[k] += win;
        for (let j = 0; j < this.cells.length; j++) {
            if (board[this.cells[j]] !== this.side) continue;
            this.allN[j]++;
            this.allWon[j] += win;
        }
    }
}

/**
 * Plays a position out this many times. Returns the cells from best to worst,
 * and the share of games the best one won.
 */
function search(table, playouts) {
    const trial = new Trial(table);
    trial.reset();
    const root = new Spot(trial, table.turn);
    for (let t = 0; t < playouts; t++) {
        trial.reset();
        const path = [];
        let spot = root;
        let last = 0;
        while (spot && spot.cells.length) {
            const k = spot.choose();
            last = spot.cells[k];
            trial.put(last, spot.side);
            path.push([spot, k]);
            if (!spot.next[k]) {
                // Only moves seen before are worth the memory of a spot of their own.
                if (spot.n[k]) spot.next[k] = new Spot(trial, other(spot.side));
                spot = { side: other(spot.side) };
                break;
            }
            spot = spot.next[k];
        }
        const winner = trial.finish(spot.side, last);
        for (const [s, k] of path) s.learn(k, trial.board, winner);
    }
    const order = [...root.cells.keys()].sort((a, b) => root.n[b] - root.n[a] || root.allWon[b] - root.allWon[a]);
    return {
        ranked: order.map((k) => trial.inner.indexOf(root.cells[k])),
        value: root.won[order[0]] / Math.max(1, root.n[order[0]]),
    };
}

/** What it is worth to answer the first stone, as a share of games won. */
function answerValue(table) {
    let sum = 0;
    for (let t = 0; t < SWAP_LOOK.times; t++) sum += search(table, SWAP_LOOK.playouts).value;
    return sum / SWAP_LOOK.times;
}

/**
 * The move for the side to play: a cell, or SWAP. `skill` holds
 *   playouts  how many games it tries out,
 *   slip      the share of moves that are only among its better ideas (0 if left out),
 *   swap      whether it may take your first stone,
 *   open      the cells it may open on.
 * Counting games rather than time keeps it equally strong on every device.
 */
function bestMove(table, { playouts, slip = 0, swap = false, open = null }) {
    if (!table.moves.length && open) return open[Math.floor(Math.random() * open.length)];
    const copy = new Table(table.size, table.first, table.moves);
    for (const side of [copy.turn, other(copy.turn)]) {
        const at = copy.winningCell(side);
        if (at >= 0) return at;
    }
    if (swap && copy.canSwap && answerValue(copy) < FAIR) return SWAP;
    const { ranked } = search(copy, playouts);
    if (Math.random() >= slip) return ranked[0];
    return ranked[Math.floor(Math.random() * Math.max(1, ranked.length / 3))];
}

/** Why a move is good, as a key of HINTS in ui.js. */
function reasonFor(table, move) {
    if (move === SWAP) return 'swap';
    const { size, turn, cells } = table;
    const after = (side) => {
        const copy = new Table(size, table.first, table.moves);
        copy.cells[move] = side;
        return copy.chain(side);
    };
    if (after(turn)) return 'win';
    if (after(other(turn))) return 'block';
    // A bridge: a stone of yours that shares two empty neighbours with this cell.
    const near = neighbours(size, move);
    const gaps = near.filter((i) => cells[i] === EMPTY);
    const bridged = cells.some((v, i) => v === turn && !near.includes(i)
        && neighbours(size, i).filter((n) => gaps.includes(n)).length === 2);
    return bridged ? 'bridge' : 'strong';
}
