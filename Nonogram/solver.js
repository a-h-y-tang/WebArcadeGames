// Nonogram: the clues, and the reasoning behind hints. It works from the clues and
// the squares on the board and never looks at the picture, so it can say why.
//
// Squares are numbered along the rows from 0: row * size + column.

const EMPTY = 0;   // nothing is known about the square yet
const FILLED = 1;
const CROSSED = 2; // noted as no part of the picture

/** The clue of a line of booleans: the lengths of its runs, or [0] for none. */
function clueOf(filled) {
    const runs = [];
    let run = 0;
    for (const on of [...filled, false]) {
        if (on) run++;
        else if (run) {
            runs.push(run);
            run = 0;
        }
    }
    return runs.length ? runs : [0];
}

/** The squares of a row or a column, in order. */
const lineSquares = (size, row, index) => Array.from({ length: size }, (_, k) => (row ? index * size + k : k * size + index));

/** What a picture looks like to the rules: its squares, and the clues they give. */
function mapPicture({ rows: text }) {
    const size = text.length;
    const filled = [...text.join('')].map((ch) => ch === '#');
    const clues = (row) => text.map((_, n) => clueOf(lineSquares(size, row, n).map((i) => filled[i])));
    return { size, filled, rows: clues(true), cols: clues(false), total: filled.filter(Boolean).length };
}

/**
 * What a line must be: each square that is the same in every way of laying its runs
 * is set, and the others are left empty. Null if there is no way to lay them.
 */
function proveLine(line, clue) {
    const runs = clue[0] === 0 ? [] : clue;
    const width = line.length;
    const may = { [FILLED]: Array(width).fill(false), [CROSSED]: Array(width).fill(false) };
    const known = new Map(); // whether the runs from k on fit from a square on

    const allow = (from, to, value) => { for (let i = from; i < to; i++) may[value][i] = true; };
    const has = (from, to, value) => line.slice(from, to).includes(value);

    // Every way that fits is allowed once, however many ways share its beginning.
    function fits(k, from) {
        const key = k * (width + 2) + from;
        if (known.has(key)) return known.get(key);
        let any = false;
        if (k === runs.length) {
            any = !has(from, width, FILLED);
            if (any) allow(from, width, CROSSED);
        } else {
            for (let at = from; at + runs[k] <= width; at++) {
                if (has(from, at, FILLED)) break;
                const end = at + runs[k];
                if (has(at, end, CROSSED) || line[end] === FILLED) continue;
                if (!fits(k + 1, Math.min(end + 1, width))) continue;
                any = true;
                allow(from, at, CROSSED);
                allow(at, end, FILLED);
                allow(end, Math.min(end + 1, width), CROSSED);
            }
        }
        known.set(key, any);
        return any;
    }

    if (!fits(0, 0)) return null;
    return line.map((_, i) => (may[FILLED][i] && may[CROSSED][i] ? EMPTY : may[FILLED][i] ? FILLED : CROSSED));
}

/**
 * The line with the most to say: { row, index, set, values, whole }, where `set` is
 * the squares it settles, `values` what they are, and `whole` whether that leaves
 * only one way to lay its runs. Null if no line settles anything.
 */
function findLine({ size, rows, cols }, cells) {
    let best = null;
    for (const row of [true, false]) {
        for (let index = 0; index < size; index++) {
            const squares = lineSquares(size, row, index);
            const proved = proveLine(squares.map((i) => cells[i]), (row ? rows : cols)[index]);
            if (!proved) continue;
            const fresh = squares.map((i, k) => [i, proved[k]]).filter(([i, value]) => value !== EMPTY && cells[i] === EMPTY);
            if (fresh.length > (best ? best.set.length : 0)) {
                best = { row, index, set: fresh.map(([i]) => i), values: fresh.map(([, value]) => value), whole: !proved.includes(EMPTY) };
            }
        }
    }
    return best;
}
