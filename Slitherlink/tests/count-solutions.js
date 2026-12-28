/**
 * Counts every solution of a clue grid by sweeping the dots row by row and
 * remembering only which loose ends are joined to which. Shares no code and no
 * method with solver.js, so it is a fair second opinion.
 */
function countSolutions(clues) {
    const R = clues.length, C = clues[0].length;
    // A state is [plug per column (down edges), plug to the right, sides so far per
    // column for the row above, the same for the row below, done].
    let states = new Map();
    const put = (map, s, n) => {
        const seen = new Map();
        const plugs = s.p.map((x) => (x === 0 ? 0 : seen.has(x) ? seen.get(x) : (seen.set(x, seen.size + 1), seen.size)));
        const key = JSON.stringify([plugs, s.a, s.b, s.done]);
        const old = map.get(key);
        if (old) old.n += n; else map.set(key, { p: plugs, a: s.a, b: s.b, done: s.done, n });
    };
    // p has C+1 down plugs then the plug coming from the left.
    put(states, { p: Array(C + 2).fill(0), a: Array(C).fill(0), b: Array(C).fill(0), done: false }, 1);
    for (let r = 0; r <= R; r++) {
        for (let c = 0; c <= C; c++) {
            const next = new Map();
            for (const s of states.values()) {
                const up = s.p[c], left = s.p[C + 1];
                for (const right of c < C ? [0, 1] : [0]) {
                    for (const down of r < R ? [0, 1] : [0]) {
                        const degree = (up ? 1 : 0) + (left ? 1 : 0) + right + down;
                        if (degree !== 0 && degree !== 2) continue;
                        if (s.done && degree) continue;
                        const p = s.p.slice(), a = s.a.slice(), b = s.b.slice();
                        let done = s.done;
                        p[c] = 0; p[C + 1] = 0;
                        if (up && left) {
                            if (up === left) {
                                if (p.some((x) => x)) continue;     // closed with other ends loose
                                done = true;
                            } else {
                                for (let i = 0; i < p.length; i++) if (p[i] === left) p[i] = up;
                            }
                        } else if (degree) {
                            const id = up || left || 99;
                            if (down) p[c] = id;
                            if (right) p[C + 1] = id;
                        }
                        if (right) { a[c]++; b[c]++; }
                        if (down) { if (c > 0) b[c - 1]++; if (c < C) b[c]++; }
                        // The cell above right of this dot now has all four sides.
                        if (c < C && r > 0) {
                            if (clues[r - 1][c] !== null && a[c] !== clues[r - 1][c]) continue;
                            a[c] = 0;
                        } else if (c < C) a[c] = 0;
                        if (c < C && r < R && clues[r][c] === null) b[c] = 0;
                        if (c > 0 && r < R) {
                            const v = clues[r][c - 1];
                            if (v === null) b[c - 1] = 0;
                            else if (b[c - 1] > v || b[c - 1] < v - 1) continue;
                        }
                        put(next, { p, a, b, done }, s.n);
                    }
                }
            }
            states = next;
        }
        const rolled = new Map();
        for (const s of states.values()) put(rolled, { p: s.p, a: s.b, b: Array(C).fill(0), done: s.done }, s.n);
        states = rolled;
    }
    let total = 0;
    for (const s of states.values()) if (s.done) total += s.n;
    return total;
}
module.exports = { countSolutions };
