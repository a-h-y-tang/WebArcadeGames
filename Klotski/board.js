// Led to Water: the board, and the way out of it. Nothing here changes any state.
//
// A board is a string of ROWS × COLS cells, read row by row. Each piece is a letter
// that fills all of its cells, OX is the ox, EMPTY a clear cell and POST a post,
// which never moves. Strings are cheap to compare, to save and to go back to.

const COLS = 4;
const ROWS = 5;
const OX = 'O';
const EMPTY = '.';
const POST = '#';
const GATE_COL = 1; // the gate is two cells wide, below the bottom row

const STEPS = { up: -COLS, down: COLS, left: -1, right: 1 };
const DIRS = Object.keys(STEPS);

const isPiece = (mark) => mark !== undefined && mark !== EMPTY && mark !== POST;

/** The pieces: { id, r, c, w, h }, in the order in which the board is read. */
function piecesOf(board) {
    const pieces = new Map();
    for (let i = 0; i < board.length; i++) {
        const id = board[i];
        if (!isPiece(id)) continue;
        const r = Math.floor(i / COLS);
        const c = i % COLS;
        const p = pieces.get(id);
        if (!p) pieces.set(id, { id, r, c, w: 1, h: 1 });
        else {
            p.w = Math.max(p.w, c - p.c + 1);
            p.h = Math.max(p.h, r - p.r + 1);
        }
    }
    return [...pieces.values()];
}

const whereIs = (board, id) => piecesOf(board).find((p) => p.id === id);

/** What a piece is: its shape tells, but for the ox. */
function kindOf({ id, w, h }) {
    if (id === OX) return 'ox';
    if (w > h) return 'manger';
    return h > w ? 'rack' : 'lamb';
}

/** The board after piece `id` has gone one cell that way, or null if it cannot. */
function slide(board, id, dir) {
    if (!isPiece(id) || !board.includes(id)) return null;
    const step = STEPS[dir];
    const next = [...board];
    for (let i = 0; i < board.length; i++) if (board[i] === id) next[i] = EMPTY;
    for (let i = 0; i < board.length; i++) {
        if (board[i] !== id) continue;
        const to = i + step;
        const overSide = (dir === 'left' && i % COLS === 0) || (dir === 'right' && i % COLS === COLS - 1);
        if (overSide || to < 0 || to >= board.length || next[to] !== EMPTY) return null;
        next[to] = id;
    }
    return next.join('');
}

const waysOf = (board, id) => DIRS.filter((dir) => slide(board, id, dir));

/**
 * Every place one piece can go to without another moving, nearest first, as
 * { board, path }, where path is the slides that lead there.
 */
function reach(board, id) {
    const found = [{ board, path: [] }];
    const seen = new Set([board]);
    for (const from of found) { // it grows as it is read
        for (const dir of DIRS) {
            const next = slide(from.board, id, dir);
            if (!next || seen.has(next)) continue;
            seen.add(next);
            found.push({ board: next, path: [...from.path, dir] });
        }
    }
    return found.slice(1);
}

/** The ox stands in the bottom row, before the gate. */
const isOut = (board) => board[(ROWS - 1) * COLS + GATE_COL] === OX && board[(ROWS - 1) * COLS + GATE_COL + 1] === OX;

/**
 * The fewest moves that lead the ox out, as [{ id, board }], where one piece going
 * any distance is one move. Null if there is no way.
 *
 * This looks at up to 26,000 boards, breadth first, so it does not use the strings
 * above. A board is a list of the pieces' top left cells, `full` has a bit for each
 * cell that is taken, and `key` has a digit in base 5 for each cell, saying what
 * shape lies there. Two boards that differ only in which lamb is which share a key.
 */
function solve(start) {
    const pieces = piecesOf(start);
    const powers = [...start].map((_, i) => 5 ** i);
    const kinds = pieces.map(({ id, w, h }) => {
        const cells = [];
        for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) cells.push(r * COLS + c);
        const digit = { ox: 1, manger: 2, rack: 3, lamb: 4 }[kindOf({ id, w, h })];
        return {
            w,
            h,
            bits: cells.reduce((sum, i) => sum | (1 << i), 0),
            digits: cells.reduce((sum, i) => sum + powers[i] * digit, 0),
        };
    });
    const ox = pieces.findIndex(({ id }) => id === OX);
    const out = (ROWS - kinds[ox].h) * COLS + GATE_COL;

    /** Every cell piece `k` can go to, given the cells the others take. */
    const placesFor = (k, from, others) => {
        const { w, h, bits } = kinds[k];
        const places = [from];
        for (const at of places) { // it grows as it is read
            const tries = [
                at >= COLS ? at - COLS : -1,
                at + h * COLS < ROWS * COLS ? at + COLS : -1,
                at % COLS > 0 ? at - 1 : -1,
                (at % COLS) + w < COLS ? at + 1 : -1,
            ];
            for (const to of tries) if (to >= 0 && !((bits << to) & others) && !places.includes(to)) places.push(to);
        }
        return places;
    };

    let full = 0;
    for (let i = 0; i < start.length; i++) if (start[i] !== EMPTY) full |= 1 << i;
    const first = pieces.map(({ r, c }) => r * COLS + c);
    const key = first.reduce((sum, at, k) => sum + kinds[k].digits * powers[at], 0);
    const seen = new Set([key]);
    const queue = [{ at: first, full, key, last: null, moved: -1 }];
    for (const node of queue) {
        if (node.at[ox] === out) return wayTo(node, start, pieces);
        for (let k = 0; k < kinds.length; k++) {
            const from = node.at[k];
            const { bits, digits } = kinds[k];
            const others = node.full & ~(bits << from);
            const places = placesFor(k, from, others);
            for (let n = 1; n < places.length; n++) {
                const next = node.key + digits * (powers[places[n]] - powers[from]);
                if (seen.has(next)) continue;
                seen.add(next);
                const at = node.at.slice();
                at[k] = places[n];
                queue.push({ at, full: others | (bits << places[n]), key: next, last: node, moved: k });
            }
        }
    }
    return null;
}

/** Turns the last board solve() came to into the list of moves that led there. */
function wayTo(end, start, pieces) {
    const way = [];
    for (let node = end; node.last; node = node.last) {
        const cells = [...start].map((mark) => (mark === POST ? POST : EMPTY));
        pieces.forEach(({ id, w, h }, k) => {
            for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) cells[node.at[k] + r * COLS + c] = id;
        });
        way.unshift({ id: pieces[node.moved].id, board: cells.join('') });
    }
    return way;
}
