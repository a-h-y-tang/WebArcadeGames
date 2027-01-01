// Gomoku: the board, the rules and the computer. Never touches the page.

const EMPTY = 0;
const BLACK = 1;   // you
const WHITE = 2;   // the computer
const other = (side) => 3 - side;

const FIVE = 5;

/**
 * A board's fives: every run of five points in a line. `fives[f]` lists the
 * points of one, and `through[i]` the fives that a point is part of.
 */
const geometry = new Map();
function geometryOf(size) {
    if (geometry.has(size)) return geometry.get(size);
    const fives = [];
    const through = Array.from({ length: size * size }, () => []);
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
                const [er, ec] = [r + dr * (FIVE - 1), c + dc * (FIVE - 1)];
                if (er >= size || ec < 0 || ec >= size) continue;
                const five = Array.from({ length: FIVE }, (_, k) => (r + dr * k) * size + c + dc * k);
                for (const i of five) through[i].push(fives.length);
                fives.push(five);
            }
        }
    }
    const made = { fives, through };
    geometry.set(size, made);
    return made;
}

// What a five with this many stones of one side, and none of the other, is
// worth: to the side holding it, and to whoever plays on one of its points.
const HELD = [0, 1, 5, 25, 60, 0];
const PULL = [1, 6, 40, 300, 5000, 0];

/**
 * A game in progress. Playing and undoing a stone only touches the fives
 * through it, so the computer can try many moves.
 */
class Table {
    constructor(size, first, moves = []) {
        const { fives, through } = geometryOf(size);
        Object.assign(this, { size, first, fives, through });
        this.moves = [];
        this.turn = first;
        this.cells = new Array(size * size).fill(EMPTY);
        this.counts = [null, fives.map(() => 0), fives.map(() => 0)]; // stones in each five, by side
        this.open = fives.length;                    // fives that somebody can still make
        this.total = [0, 0, 0];                      // HELD, added up over each side's fives
        this.near = [null, null, null].map((_, side) => side && [new Set(), new Set()]); // each side's threes and fours
        this.pull = [null, null, null].map((_, side) => side && through.map((list) => list.length * PULL[0]));
        this.won = 0;                                // the side with a five
        for (const i of moves) this.play(i);
    }

    play(i, side = this.turn) {
        this.moves.push(i);
        this.cells[i] = side;
        this.change(i, side, 1);
        this.turn = other(side);
    }

    undo() {
        const i = this.moves.pop();
        const side = this.cells[i];
        this.change(i, side, -1);
        this.cells[i] = EMPTY;
        this.turn = side;
    }

    /** Adds a stone to, or takes it from, the count of every five through a point. */
    change(i, side, by) {
        for (const f of this.through[i]) {
            this.weigh(f, -1);
            this.counts[side][f] += by;
            this.weigh(f, 1);
        }
    }

    /** Puts one five into the running sums, or takes it out of them. */
    weigh(f, by) {
        for (const side of [BLACK, WHITE]) {
            if (this.counts[other(side)][f]) continue; // the other side has spoilt it
            const n = this.counts[side][f];
            this.total[side] += by * HELD[n];
            const pull = this.pull[side];
            for (const i of this.fives[f]) pull[i] += by * PULL[n];
            if (n === 3 || n === 4) {
                const set = this.near[side][n - 3];
                if (by > 0) set.add(f); else set.delete(f);
            }
            if (n === FIVE) this.won = by > 0 ? side : 0;
        }
        if (this.counts[BLACK][f] && this.counts[WHITE][f]) this.open -= by;
    }

    emptyIn(f) {
        return this.fives[f].filter((i) => this.cells[i] === EMPTY);
    }

    /** The points where a side makes five at once. */
    winsFor(side) {
        return [...new Set([...this.near[side][1]].map((f) => this.emptyIn(f)[0]))];
    }

    /** Null while the game goes on, or { winner, line }. A winner of 0 is a draw. */
    outcome() {
        const { counts, fives, open } = this;
        for (const side of [BLACK, WHITE]) {
            const line = fives.filter((_, f) => counts[side][f] === FIVE);
            if (line.length) return { winner: side, line: [...new Set(line.flat())] };
        }
        return open ? null : { winner: 0, line: [] };
    }
}

// ---------------------------------------------------------------------------
// The computer
// ---------------------------------------------------------------------------

const WIN = 1e6;
const WIDTH = 10;       // moves looked at from each position
const FOURS = 60;       // moves spent, at the end of each line, looking for a win by fours

/**
 * The first move of a win made only of fours, each of which must be answered,
 * or -1. `budget.left` is how many moves may still be tried.
 */
function fourWin(table, side, budget) {
    const now = table.winsFor(side);
    if (now.length) return now[0];
    const threats = table.winsFor(other(side));
    if (threats.length > 1) return -1;
    const tries = new Set();
    for (const f of table.near[side][0]) {
        for (const i of table.emptyIn(f)) if (!threats.length || i === threats[0]) tries.add(i);
    }
    for (const i of tries) {
        if (budget.left-- <= 0) return -1;
        table.play(i, side);
        const wins = table.winsFor(side);
        let found = wins.length > 1;
        if (!found && wins.length) {
            table.play(wins[0], other(side));
            found = fourWin(table, side, budget) >= 0;
            table.undo();
        }
        table.undo();
        if (found) return i;
    }
    return -1;
}

/** The moves worth looking at, best first. `random` settles near ties, so that games differ. */
function candidates(table, width = WIDTH, random = () => 0) {
    const mine = table.winsFor(table.turn);
    if (mine.length) return [mine[0]];
    const theirs = table.winsFor(other(table.turn));
    if (theirs.length) return theirs;
    const [own, opp] = [table.pull[table.turn], table.pull[other(table.turn)]];
    const list = [];
    table.cells.forEach((v, i) => { if (v === EMPTY) list.push([own[i] * 1.2 + opp[i] + random(), i]); });
    return list.sort((a, b) => b[0] - a[0]).slice(0, width).map((m) => m[1]);
}

/** How good the position is for the side to move. */
function judge(table) {
    if (fourWin(table, table.turn, { left: FOURS }) >= 0) return WIN / 2;
    return table.total[table.turn] * 1.4 - table.total[other(table.turn)];
}

/** Alpha-beta search. A win is worth less the later it comes. */
function search(table, depth, alpha, beta, budget) {
    if (table.won) return -WIN - depth;
    if (!table.open) return 0;
    if (depth <= 0) return judge(table);
    for (const i of candidates(table)) {
        if (budget.left-- <= 0) return alpha;
        table.play(i);
        const value = -search(table, depth - 1, -beta, -alpha, budget);
        table.undo();
        if (value > alpha) alpha = value;
        if (alpha >= beta) break;
    }
    return alpha;
}

/**
 * The computer's move. `nodes` is how many positions it may look at, which
 * sets its strength without tying it to the speed of the device. `slip` is the
 * share of moves it plays loosely, though it never misses a five of either side.
 */
function bestPoint(size, first, moves, { nodes, slip = 0 }, random = Math.random) {
    const table = new Table(size, first, moves);
    if (!moves.length) return (size * size - 1) / 2;
    const list = candidates(table, WIDTH + 4, random);
    if (list.length === 1 || table.winsFor(other(table.turn)).length) return list[0];
    if (random() < slip) return list[1 + Math.floor(random() * (list.length - 1))];

    const forced = nodes > 1 ? fourWin(table, table.turn, { left: nodes }) : -1;
    if (forced >= 0) return forced;

    const budget = { left: nodes };
    let best = list[0];
    for (let depth = 1; depth <= 8 && budget.left > 0; depth++) {
        let alpha = -Infinity;
        let found = best;
        for (const i of [best, ...list.filter((m) => m !== best)]) {
            table.play(i);
            const value = -search(table, depth - 1, -Infinity, -alpha, budget);
            table.undo();
            if (budget.left <= 0) break; // cut short, so the value means nothing
            if (value > alpha) { alpha = value; found = i; }
        }
        best = found;
        if (Math.abs(alpha) >= WIN / 2) break; // decided: looking further changes nothing
    }
    return best;
}

/** Why a move is a good one, as a key of HINTS in ui.js. */
function reasonFor(table, i) {
    if (table.winsFor(table.turn).includes(i)) return 'five';
    if (table.winsFor(other(table.turn)).includes(i)) return 'block';
    if (fourWin(table, table.turn, { left: 2000 }) === i) return 'fours';
    return 'strong';
}
