// A counting nonogram solver, used by the test suite to prove that every
// built-in puzzle has exactly one grid satisfying its clues. It runs in Node
// (not in the page): the game itself never needs to solve a puzzle.

/** Run-length clue of a boolean line ([0] when the line is empty). */
function lineClue(bools) {
    const runs = [];
    let c = 0;
    for (const b of bools) { if (b) c++; else if (c) { runs.push(c); c = 0; } }
    if (c) runs.push(c);
    return runs.length ? runs : [0];
}

/** Every arrangement of `clue` in a line of `width` cells, as boolean arrays. */
function placements(clue, width) {
    const blocks = clue[0] === 0 ? [] : clue;
    const out = [];
    const line = Array(width).fill(false);
    (function place(i, start) {
        if (i === blocks.length) { out.push(line.slice()); return; }
        const rest = blocks.slice(i + 1).reduce((t, b) => t + b + 1, 0);
        for (let s = start; s + blocks[i] + rest <= width; s++) {
            for (let k = 0; k < blocks[i]; k++) line[s + k] = true;
            place(i + 1, s + blocks[i] + 1);
            for (let k = 0; k < blocks[i]; k++) line[s + k] = false;
        }
    })(0, 0);
    return out;
}

/**
 * Can a column whose first `n` cells are known still finish as `clue`?
 * Conservative: it only rejects what is certainly impossible, so pruning can
 * never hide a real solution.
 */
function columnPossible(colBits, n, height, clue) {
    const want = clue[0] === 0 ? [] : clue;
    const runs = [];
    let open = 0;
    for (let i = 0; i < n; i++) { if (colBits[i]) open++; else if (open) { runs.push(open); open = 0; } }
    if (runs.length + (open ? 1 : 0) > want.length) return false;
    for (let i = 0; i < runs.length; i++) if (runs[i] !== want[i]) return false;
    const i = runs.length;
    if (open && open > want[i]) return false;
    // Do the still-unknown cells leave room for what is left of the clue?
    let need = 0;
    if (open) {
        need = want[i] - open;
        for (let j = i + 1; j < want.length; j++) need += 1 + want[j];
    } else {
        for (let j = i; j < want.length; j++) need += want[j];
        need += Math.max(0, want.length - i - 1);
    }
    return need <= height - n;
}

/** Number of grids satisfying the clues, counted up to `cap`. */
function countSolutions(rowClues, colClues, cap = 2) {
    const H = rowClues.length, W = colClues.length;
    const rowOpts = rowClues.map((c) => placements(c, W));
    const grid = Array.from({ length: H }, () => Array(W).fill(false));
    let found = 0;
    (function dfs(y) {
        if (found >= cap) return;
        if (y === H) {
            for (let x = 0; x < W; x++) {
                const col = grid.map((r) => r[x]);
                if (JSON.stringify(lineClue(col)) !== JSON.stringify(colClues[x])) return;
            }
            found++;
            return;
        }
        for (const opt of rowOpts[y]) {
            grid[y] = opt;
            let ok = true;
            for (let x = 0; x < W && ok; x++) {
                const colBits = [];
                for (let r = 0; r <= y; r++) colBits.push(grid[r][x]);
                if (!columnPossible(colBits, y + 1, H, colClues[x])) ok = false;
            }
            if (ok) dfs(y + 1);
            if (found >= cap) return;
        }
        grid[y] = Array(W).fill(false);
    })(0);
    return found;
}

/** Row and column clues of a picture given as '#'/'.' strings. */
function cluesOf(rows) {
    const sol = rows.map((r) => r.split('').map((c) => c === '#'));
    const rowClues = sol.map(lineClue);
    const colClues = [];
    for (let x = 0; x < sol[0].length; x++) colClues.push(lineClue(sol.map((r) => r[x])));
    return { rowClues, colClues };
}

module.exports = { lineClue, placements, countSolutions, cluesOf };
