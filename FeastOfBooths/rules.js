// Feast of Booths: the rules, on their own. Nothing here reads or changes the game.
//
// A camp is a square grid with palms in it. Pitch booths so that:
//   1. every palm has one booth of its own, directly above, below, left or right
//      of it, and every booth belongs to one palm;
//   2. no two booths touch, not even at a corner;
//   3. the numbers at the left and the top count the booths in each row and column.
//
// A camp is { size, trees, rowClue, colClue, solution }.

// What the player has put on a square.
const EMPTY = 0;
const BOOTH = 1;
const SAND = 2;   // the player's note that no booth goes here

// The sizes of fresh camps. `booths` is the number of palms too.
const LEVELS = [
    { name: 'Small', size: 8, booths: 10 },
    { name: 'Middle', size: 10, booths: 15 },
    { name: 'Large', size: 12, booths: 22 },
];

// Neighbour offsets: orthogonal (palm and booth) and all eight (booth spacing).
const OFF4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const OFF8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

// ---------------------------------------------------------------------------
// Grid helpers
// ---------------------------------------------------------------------------
function blankGrid(n, value) {
    return Array.from({ length: n }, () => new Array(n).fill(value));
}

function inBounds(r, c, n) {
    return r >= 0 && c >= 0 && r < n && c < n;
}

// The orthogonal neighbours of (r, c) inside an n×n grid.
function neighbours4(r, c, n) {
    return OFF4.map(([dr, dc]) => [r + dr, c + dc]).filter(([rr, cc]) => inBounds(rr, cc, n));
}

// All eight neighbours of (r, c) inside an n×n grid.
function neighbours8(r, c, n) {
    return OFF8.map(([dr, dc]) => [r + dr, c + dc]).filter(([rr, cc]) => inBounds(rr, cc, n));
}

// Every cell of `grid` holding BOOTH, as [r, c] pairs.
function cellsWith(grid, value) {
    const out = [];
    for (let r = 0; r < grid.length; r++)
        for (let c = 0; c < grid.length; c++) if (grid[r][c] === value) out.push([r, c]);
    return out;
}

// Every truthy cell of a boolean grid (used for the palms), as [r, c] pairs.
function truthyCells(grid) {
    const out = [];
    for (let r = 0; r < grid.length; r++)
        for (let c = 0; c < grid.length; c++) if (grid[r][c]) out.push([r, c]);
    return out;
}

// ---------------------------------------------------------------------------
// Pure rule functions
// ---------------------------------------------------------------------------

// Booths per row and per column of a mark grid.
function boothCounts(grid) {
    const n = grid.length;
    const rows = new Array(n).fill(0);
    const cols = new Array(n).fill(0);
    for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
            if (grid[r][c] === BOOTH) { rows[r]++; cols[c]++; }
    return { rows, cols };
}

// Rule 2: booths may not touch. Returns the "r,c" keys of every booth that
// touches another (empty set ⇒ rule satisfied).
function touchingBooths(grid) {
    const n = grid.length;
    const bad = new Set();
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (grid[r][c] !== BOOTH) continue;
            for (const [rr, cc] of neighbours8(r, c, n)) {
                if (grid[rr][cc] === BOOTH) { bad.add(r + ',' + c); bad.add(rr + ',' + cc); }
            }
        }
    }
    return bad;
}

// Rule 1 as a bipartite matching: how many booths can be paired off with palms
// of their own, each booth orthogonally beside its palm. Kuhn's algorithm.
function maxMatching(trees, booths) {
    const treeAt = new Map();
    trees.forEach(([r, c], i) => treeAt.set(r + ',' + c, i));
    const options = booths.map(([r, c]) =>
        OFF4.map(([dr, dc]) => treeAt.get((r + dr) + ',' + (c + dc)))
            .filter((i) => i !== undefined));

    const takenBy = new Array(trees.length).fill(-1);
    const augment = (b, seen) => {
        for (const t of options[b]) {
            if (seen[t]) continue;
            seen[t] = true;
            if (takenBy[t] === -1 || augment(takenBy[t], seen)) { takenBy[t] = b; return true; }
        }
        return false;
    };

    let paired = 0;
    for (let b = 0; b < booths.length; b++)
        if (augment(b, new Array(trees.length).fill(false))) paired++;
    return paired;
}

// Rows and columns holding more booths than their clue allows.
function clueTrouble(p, grid) {
    const counts = boothCounts(grid);
    const rows = new Set();
    const cols = new Set();
    for (let i = 0; i < p.size; i++) {
        if (counts.rows[i] > p.rowClue[i]) rows.add(i);
        if (counts.cols[i] > p.colClue[i]) cols.add(i);
    }
    return { rows, cols };
}

// Booths that break a rule on their own account: sitting on a palm, standing
// nowhere near a palm, or touching another booth.
function violations(p, grid) {
    const bad = touchingBooths(grid);
    for (const [r, c] of cellsWith(grid, BOOTH)) {
        if (p.trees[r][c]) { bad.add(r + ',' + c); continue; }
        const besidePalm = neighbours4(r, c, p.size).some(([rr, cc]) => p.trees[rr][cc]);
        if (!besidePalm) bad.add(r + ',' + c);
    }
    return bad;
}

// The camp is complete when the clues are met exactly, no two booths touch and
// every palm can be given a booth of its own.
function isSolved(p, grid) {
    const booths = cellsWith(grid, BOOTH);
    const trees = truthyCells(p.trees);
    if (booths.length !== trees.length) return false;

    const counts = boothCounts(grid);
    for (let i = 0; i < p.size; i++) {
        if (counts.rows[i] !== p.rowClue[i]) return false;
        if (counts.cols[i] !== p.colClue[i]) return false;
    }
    if (touchingBooths(grid).size > 0) return false;
    return maxMatching(trees, booths) === trees.length;
}

// ---------------------------------------------------------------------------
// Reasoning: works a camp as a player would, so that the generator can throw away
// any camp that needs a guess, and a hint can say why. Every rule is sound.
// ---------------------------------------------------------------------------
const UNSURE = 0;  // not settled yet
const MUST = 1;    // a booth stands here
const NEVER = 2;   // no booth can stand here

/** The squares of a row or column: line is { row: boolean, index }. */
const lineCells = ({ row, index }, n) => Array.from({ length: n }, (_, j) => (row ? [index, j] : [j, index]));

/** What a mark grid already settles: its booths, its sand, and squares beside no palm. */
function settledBy(p, grid) {
    return grid.map((line, r) => line.map((mark, c) => {
        if (mark === BOOTH) return MUST;
        const bare = p.trees[r][c] || !neighbours4(r, c, p.size).some(([rr, cc]) => p.trees[rr][cc]);
        return bare || mark === SAND ? NEVER : UNSURE;
    }));
}

/**
 * Settles the squares of `state` one at a time, in place, for as long as it can.
 * Yields { kind, at } at each square that must hold a booth, where kind is:
 *   'line'   its row or column (`line`) needs every square it has left;
 *   'palm'   a palm (`palm`) has no other square left;
 *   'match'  without it the palms could not all have a booth.
 */
function* reason(p, state) {
    const n = p.size;
    const trees = truthyCells(p.trees);
    const is = (value) => ([r, c]) => state[r][c] === value;
    let moved = true;
    const settle = ([r, c], value) => {
        state[r][c] = value;
        moved = true;
    };

    while (moved) {
        moved = false;

        for (let index = 0; index < n; index++) {
            for (const row of [true, false]) {
                const line = { row, index };
                const cells = lineCells(line, n);
                const open = cells.filter(is(UNSURE));
                const left = (row ? p.rowClue : p.colClue)[index] - cells.filter(is(MUST)).length;
                if (left === 0) open.forEach((at) => settle(at, NEVER));
                else if (left === open.length) {
                    for (const at of open) {
                        settle(at, MUST);
                        yield { kind: 'line', at, line };
                    }
                }
            }
        }

        for (const [r, c] of cellsWith(state, MUST))
            neighbours8(r, c, n).filter(is(UNSURE)).forEach((at) => settle(at, NEVER));

        for (const palm of trees) {
            const spots = neighbours4(...palm, n).filter(([r, c]) => state[r][c] !== NEVER);
            if (spots.length === 1 && is(UNSURE)(spots[0])) {
                settle(spots[0], MUST);
                yield { kind: 'palm', at: spots[0], palm };
            }
        }

        if (moved) continue;

        // The dear step. It stops at the first square it settles, so that the
        // cheap ones get another turn.
        const allowed = [...cellsWith(state, UNSURE), ...cellsWith(state, MUST)];
        for (const at of allowed.filter(is(UNSURE))) {
            if (maxMatching(trees, allowed.filter((cell) => cell !== at)) < trees.length) {
                settle(at, MUST);
                yield { kind: 'match', at };
                break;
            }
            const clear = ([r, c]) => Math.abs(r - at[0]) > 1 || Math.abs(c - at[1]) > 1;
            if (maxMatching(trees, allowed.filter((cell) => cell === at || clear(cell))) < trees.length) {
                settle(at, NEVER);
                break;
            }
        }
    }
}

/** Reasons as far as it can from an empty camp. `steps` are the booths, in order. */
function deduceCamp(p) {
    const state = settledBy(p, blankGrid(p.size, EMPTY));
    const steps = [...reason(p, state)];
    const marks = state.map((row) => row.map((v) => (v === MUST ? BOOTH : EMPTY)));
    return { state, marks, steps, solved: isSolved(p, marks) };
}

/**
 * The next booth that can be reasoned out from a mark grid with nothing wrong on it:
 * what reason() yields, with `sweep`, the bare squares that show why. Null if none.
 */
function findBooth(p, grid) {
    const state = settledBy(p, grid);
    const { value: found } = reason(p, state).next();
    if (!found) return null;
    const n = p.size;
    const near = found.kind === 'line' ? lineCells(found.line, n)
        : found.kind === 'palm' ? neighbours4(...found.palm, n)
            : truthyCells(p.trees).flatMap(([r, c]) => neighbours4(r, c, n));
    const sweep = [...near.filter(([r, c]) => state[r][c] === NEVER), ...neighbours8(...found.at, n)]
        .filter(([r, c]) => !p.trees[r][c]);
    return { ...found, sweep };
}

// ---------------------------------------------------------------------------
// Solver — counts answers, stopping at `limit`, so the generator can insist on
// camps with exactly one. Walks the grid a row at a time: for each row it picks
// every allowed set of booth squares of the size the row clue asks for, then
// checks the palms can be paired off once the last row is placed.
// ---------------------------------------------------------------------------
function countSolutions(trees, rowClue, colClue, limit) {
    const n = trees.length;
    const treeList = truthyCells(trees);

    // Only squares beside a palm can ever hold a booth.
    const candidates = [];
    for (let r = 0; r < n; r++) {
        const row = [];
        for (let c = 0; c < n; c++) {
            if (trees[r][c]) continue;
            if (neighbours4(r, c, n).some(([rr, cc]) => trees[rr][cc])) row.push(c);
        }
        candidates.push(row);
    }

    // capacity[r][c] = how many booths column c could still take in rows r..n-1.
    const capacity = Array.from({ length: n + 1 }, () => new Array(n).fill(0));
    for (let r = n - 1; r >= 0; r--)
        for (let c = 0; c < n; c++)
            capacity[r][c] = capacity[r + 1][c] + (candidates[r].indexOf(c) >= 0 ? 1 : 0);

    const colLeft = colClue.slice();
    const placed = [];
    let found = 0;

    const walkRows = (r, prevRow) => {
        if (found >= limit) return;
        if (r === n) {
            for (let c = 0; c < n; c++) if (colLeft[c] !== 0) return;
            if (placed.length !== treeList.length) return;
            if (maxMatching(treeList, placed.slice()) === treeList.length) found++;
            return;
        }
        const row = candidates[r];
        const need = rowClue[r];
        const pick = [];
        const choose = (i) => {
            if (found >= limit) return;
            if (pick.length === need) {
                // Give up early if some column can no longer reach its clue.
                for (let c = 0; c < n; c++) if (colLeft[c] > capacity[r + 1][c]) return;
                const taken = pick.slice();
                for (const c of taken) placed.push([r, c]);
                walkRows(r + 1, taken);
                placed.length -= taken.length;
                return;
            }
            if (i >= row.length) return;
            if (need - pick.length > row.length - i) return;   // not enough squares left
            const c = row[i];
            const touchesPick = pick.length > 0 && pick[pick.length - 1] === c - 1;
            const touchesAbove = prevRow.some((pc) => Math.abs(pc - c) <= 1);
            if (colLeft[c] > 0 && !touchesPick && !touchesAbove) {
                colLeft[c]--;
                pick.push(c);
                choose(i + 1);
                pick.pop();
                colLeft[c]++;
            }
            choose(i + 1);
        };
        choose(0);
    };

    walkRows(0, []);
    return found;
}

// ---------------------------------------------------------------------------
// Puzzle generation
//
// mulberry32 keeps the camps reproducible: the same level and seed always build
// the same camp, which is what lets the test suite assert on them.
// ---------------------------------------------------------------------------
function mulberry32(a) {
    return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffled(list, rng) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

// Scatter `target` booth-and-palm pairs over an n×n grid: pick a square for the
// booth that touches no other booth, then plant its palm on a free square
// beside it. Returns null if the scatter ran out of room.
function scatterPairs(n, target, rng) {
    const trees = blankGrid(n, false);
    const booths = blankGrid(n, 0);
    const all = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) all.push([r, c]);

    let pitched = 0;
    for (const [r, c] of shuffled(all, rng)) {
        if (pitched >= target) break;
        if (trees[r][c] || booths[r][c]) continue;
        if (neighbours8(r, c, n).some(([rr, cc]) => booths[rr][cc])) continue;
        const spots = neighbours4(r, c, n).filter(([rr, cc]) => !trees[rr][cc] && !booths[rr][cc]);
        if (spots.length === 0) continue;
        const [tr, tc] = spots[Math.floor(rng() * spots.length)];
        booths[r][c] = BOOTH;
        trees[tr][tc] = true;
        pitched++;
    }
    return pitched === target ? { trees, booths } : null;
}

/** A camp with its numbers counted from where its booths stand. */
function makeCamp(trees, solution) {
    const { rows, cols } = boothCounts(solution);
    return { size: trees.length, trees, rowClue: rows, colClue: cols, solution };
}

/** Reads a camp written in camps.js: P is a palm, B a booth of the answer. */
function readCamp({ board }) {
    const grid = (letter, yes, no) => board.map((row) => [...row].map((ch) => (ch === letter ? yes : no)));
    return makeCamp(grid('P', true, false), grid('B', BOOTH, EMPTY));
}

/** Whether a camp has one answer, and one a player can reason their way to. */
const isFair = (p) => countSolutions(p.trees, p.rowClue, p.colClue, 2) === 1 && deduceCamp(p).solved;

/** Builds a fair camp of a size in LEVELS. The same seed always builds the same camp. */
function generatePuzzle(level, seed) {
    const { size: n, booths } = LEVELS[level];
    const rng = mulberry32(Math.imul(seed, 2654435761) + n);
    for (;;) { // about one scatter in two is fair, so this ends within a few
        const scatter = scatterPairs(n, booths, rng);
        const p = scatter && makeCamp(scatter.trees, scatter.booths);
        if (p && isFair(p)) return p;
    }
}
