// Hex: the board and the rules. Nothing here touches the page.
//
// Cells are numbered along the rows of a size-by-size board. Each row lies half
// a cell to the right of the one above. Red joins top to bottom, Blue left to right.

const EMPTY = 0;
const RED = 1;
const BLUE = 2;
const SWAP = -1; // as a move: taking the other side's first stone

const other = (side) => 3 - side;

/** The six ways to a neighbour, as [row, column], in order around the cell. */
const AROUND = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]];

/** The cells touching a cell. */
function neighbours(size, i) {
    const [r, c] = [Math.floor(i / size), i % size];
    return AROUND
        .map(([dr, dc]) => [r + dr, c + dc])
        .filter(([y, x]) => y >= 0 && y < size && x >= 0 && x < size)
        .map(([y, x]) => y * size + x);
}

/** A cell turned over the long diagonal. What it was worth to Red it is now worth to Blue. */
const mirror = (size, i) => (i % size) * size + Math.floor(i / size);

/** A board and the moves that led to it. */
class Table {
    constructor(size, first = RED, moves = []) {
        this.size = size;
        this.first = first;
        this.cells = new Array(size * size).fill(EMPTY);
        this.moves = [];
        for (const move of moves) this.play(move);
    }

    /** Who makes, or made, the move numbered k. */
    mover(k) { return k % 2 ? other(this.first) : this.first; }

    get turn() { return this.mover(this.moves.length); }

    /** Whether the first stone may be taken instead of answered. */
    get canSwap() { return this.moves.length === 1; }

    get stones() { return this.moves.length - (this.moves[1] === SWAP ? 1 : 0); }

    /** The cell of the latest stone, or -1. */
    get last() {
        const move = this.moves.at(-1);
        return move === SWAP ? mirror(this.size, this.moves[0]) : move ?? -1;
    }

    canPlay(move) {
        return move === SWAP ? this.canSwap : this.cells[move] === EMPTY;
    }

    play(move) {
        const side = this.turn;
        if (move === SWAP) {
            this.cells[this.moves[0]] = EMPTY;
            this.cells[mirror(this.size, this.moves[0])] = side;
        } else {
            this.cells[move] = side;
        }
        this.moves.push(move);
    }

    /** Whether a cell lies on the side a chain starts from, or the one it must reach. */
    atStart(side, i) { return (side === RED ? Math.floor(i / this.size) : i % this.size) === 0; }
    atGoal(side, i) { return (side === RED ? Math.floor(i / this.size) : i % this.size) === this.size - 1; }

    /** The shortest chain joining a side's two edges, or null. */
    chain(side) {
        const from = new Map(); // each cell reached, and the one it was reached from
        let edge = [...this.cells.keys()].filter((i) => this.cells[i] === side && this.atStart(side, i));
        for (const i of edge) from.set(i, -1);
        while (edge.length) {
            const next = [];
            for (const i of edge) {
                if (this.atGoal(side, i)) {
                    const line = [];
                    for (let at = i; at >= 0; at = from.get(at)) line.push(at);
                    return line.reverse();
                }
                for (const n of neighbours(this.size, i)) {
                    if (this.cells[n] !== side || from.has(n)) continue;
                    from.set(n, i);
                    next.push(n);
                }
            }
            edge = next;
        }
        return null;
    }

    /** { winner, line } once a side has joined its edges, or null. There are no draws in Hex. */
    outcome() {
        for (const winner of [RED, BLUE]) {
            const line = this.chain(winner);
            if (line) return { winner, line };
        }
        return null;
    }

    /** A cell that wins at once for a side, or -1. */
    winningCell(side) {
        return this.cells.findIndex((v, i) => {
            if (v !== EMPTY) return false;
            this.cells[i] = side;
            const wins = this.chain(side);
            this.cells[i] = EMPTY;
            return wins;
        });
    }
}
