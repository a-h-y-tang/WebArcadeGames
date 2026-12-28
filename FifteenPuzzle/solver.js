// ---------------------------------------------------------------------------
// Solver for sliding-tile boards of any size (3×3, 4×4 and 5×5 are used here).
//
// A board is a flat array, row by row: 0 is the gap, and tile n belongs at
// index n - 1. A solution is the list of indices the gap moves to, which are
// also the tiles to press, in order.
//
// The game uses it for hints. The tests use it to check every par.
// ---------------------------------------------------------------------------
const Solver = (() => {
    const neighbourCache = {};

    /** For each cell, the cells beside it. */
    function neighbours(size) {
        if (!neighbourCache[size]) {
            neighbourCache[size] = Array.from({ length: size * size }, (_, i) => {
                const out = [];
                if (i >= size) out.push(i - size);
                if (i % size > 0) out.push(i - 1);
                if (i % size < size - 1) out.push(i + 1);
                if (i < size * (size - 1)) out.push(i + size);
                return out;
            });
        }
        return neighbourCache[size];
    }

    /** Half of all arrangements can never be put in order. This tells which. */
    function solvable(board, size) {
        let inversions = 0;
        for (let i = 0; i < board.length; i++) {
            for (let j = i + 1; j < board.length; j++) {
                if (board[i] && board[j] && board[i] > board[j]) inversions++;
            }
        }
        if (size % 2) return inversions % 2 === 0;
        const gapRowFromBottom = size - Math.floor(board.indexOf(0) / size);
        return (inversions + gapRowFromBottom) % 2 === 1;
    }

    /**
     * A number of moves that is never more than the board really needs: each
     * tile's distance from home, plus two for every tile that must step out of
     * its own row or column to let another past.
     */
    function estimate(board, size) {
        let h = 0;
        for (let i = 0; i < board.length; i++) {
            const v = board[i] - 1;
            if (v < 0) continue;
            h += Math.abs(Math.floor(i / size) - Math.floor(v / size)) + Math.abs((i % size) - (v % size));
        }
        for (let line = 0; line < size; line++) {
            h += 2 * mustStepOut(board, size, line, true) + 2 * mustStepOut(board, size, line, false);
        }
        return h;
    }

    /** Tiles already in their home line, less the longest run of them in order. */
    function mustStepOut(board, size, line, isRow) {
        let count = 0;
        let longest = 0;
        const homes = [];
        const runs = [];
        for (let k = 0; k < size; k++) {
            const v = board[isRow ? line * size + k : k * size + line] - 1;
            if (v < 0) continue;
            const homeLine = isRow ? Math.floor(v / size) : v % size;
            if (homeLine !== line) continue;
            const home = isRow ? v % size : Math.floor(v / size);
            let run = 1;
            for (let j = 0; j < count; j++) if (homes[j] < home && runs[j] + 1 > run) run = runs[j] + 1;
            homes[count] = home;
            runs[count++] = run;
            if (run > longest) longest = run;
        }
        return count - longest;
    }

    /**
     * Best-first search. With `weight` 1 the answer is the shortest there is;
     * a larger weight finds a longer one far sooner. Null after `limit` boards.
     */
    function search(start, size, weight, limit) {
        const next = neighbours(size);
        const nodes = [{ board: start, gap: start.indexOf(0), g: 0, parent: -1, h: estimate(start, size) }];
        const seen = new Map([[String.fromCharCode(...start), 0]]);
        const buckets = [];
        const push = (id) => {
            const f = nodes[id].g + weight * nodes[id].h;
            (buckets[f] = buckets[f] || []).push(id);
            return f;
        };
        let f = push(0);
        let expanded = 0;
        while (f < buckets.length) {
            if (!buckets[f] || !buckets[f].length) { f++; continue; }
            const id = buckets[f].pop();
            const node = nodes[id];
            if (node.done) continue;
            node.done = true;
            if (node.h === 0) {
                const path = [];
                for (let n = node; n.parent >= 0; n = nodes[n.parent]) path.push(n.gap);
                return path.reverse();
            }
            if (++expanded > limit) return null;
            for (const to of next[node.gap]) {
                const board = node.board.slice();
                board[node.gap] = board[to];
                board[to] = 0;
                const key = String.fromCharCode(...board);
                const old = seen.get(key);
                if (old !== undefined) {
                    if (nodes[old].done || nodes[old].g <= node.g + 1) continue;
                    nodes[old].done = true; // reached by a shorter way
                }
                nodes.push({ board, gap: to, g: node.g + 1, parent: id, h: estimate(board, size) });
                seen.set(key, nodes.length - 1);
                f = Math.min(f, push(nodes.length - 1));
            }
        }
        return null;
    }

    /** The shortest solution, however long it takes to find. */
    function shortest(board, size) {
        return solvable(board, size) ? search(board, size, 1, Infinity) : null;
    }

    /** A solution soon enough for a hint: the shortest if it is near, else a good one. */
    function quick(board, size) {
        if (!solvable(board, size)) return null;
        return search(board, size, 1, size === 3 ? Infinity : 4000)
            || search(board, size, 3, 8000)
            || search(board, size, 8, Infinity);
    }

    return { solvable, estimate, shortest, quick, neighbours };
})();

if (typeof module !== 'undefined') module.exports = Solver;
