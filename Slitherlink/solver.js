/* The Slitherlink logic solver behind the Hint button.
 *
 * It reasons the way a person does, from the marks already on the board, and
 * never looks at the stored answer. Every rule solve() uses is a proof, so a
 * puzzle it can finish from an empty board has exactly one solution.
 *
 *   SlitherSolver.nextStep(clues, marks)  the easiest deduction still to be made
 *   SlitherSolver.solve(clues)            { solved, marks, trials, longest }
 *
 * `marks` maps edge keys ('H:r:c' / 'V:r:c') to 0 = open, 1 = line, 2 = cross.
 */
const SlitherSolver = (() => {
    const OPEN = 0;
    const ON = 1;
    const OFF = 2;

    /** Numbers every edge and lists the edges round each clue and each dot. */
    function build(clues) {
        const rows = clues.length;
        const cols = clues[0].length;
        const keys = [];
        const ends = [];                 // edge -> the two dots it joins
        const index = {};
        const dot = (r, c) => r * (cols + 1) + c;
        const add = (key, a, b) => { index[key] = keys.length; keys.push(key); ends.push([a, b]); };
        for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) add(`H:${r}:${c}`, dot(r, c), dot(r, c + 1));
        for (let r = 0; r < rows; r++) for (let c = 0; c <= cols; c++) add(`V:${r}:${c}`, dot(r, c), dot(r + 1, c));

        const spots = [];                // things with a rule: clues first, then dots
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (clues[r][c] === null) continue;
                spots.push({
                    type: 'clue', r, c, value: clues[r][c],
                    edges: [`H:${r}:${c}`, `H:${r + 1}:${c}`, `V:${r}:${c}`, `V:${r}:${c + 1}`].map((k) => index[k]),
                });
            }
        }
        for (let r = 0; r <= rows; r++) {
            for (let c = 0; c <= cols; c++) {
                spots.push({
                    type: 'dot', r, c,
                    edges: [`H:${r}:${c}`, `H:${r}:${c - 1}`, `V:${r}:${c}`, `V:${r - 1}:${c}`]
                        .map((k) => index[k]).filter((e) => e !== undefined),
                });
            }
        }
        return { keys, ends, index, spots, dots: (rows + 1) * (cols + 1) };
    }

    const place = (spot) => ({ type: spot.type, r: spot.r, c: spot.c, value: spot.value });

    /** What one clue or dot forces: { value, why }, { broken } or null. */
    function judge(spot, m) {
        let on = 0;
        let open = 0;
        for (const e of spot.edges) {
            if (m[e] === ON) on++;
            else if (m[e] === OPEN) open++;
        }
        if (spot.type === 'clue') {
            if (on > spot.value) return { broken: 'clue-over' };
            if (on + open < spot.value) return { broken: 'clue-under' };
            if (!open) return null;
            if (on === spot.value) return { value: OFF, why: 'clue-full' };
            if (on + open === spot.value) return { value: ON, why: 'clue-needs' };
            return null;
        }
        if (on > 2) return { broken: 'dot-branch' };
        if (on === 1 && open === 0) return { broken: 'dot-end' };
        if (!open) return null;
        if (on === 2) return { value: OFF, why: 'dot-full' };
        if (open === 1) return on === 1 ? { value: ON, why: 'dot-on' } : { value: OFF, why: 'dot-dead' };
        return null;
    }

    /** Joins dots along the lines. Finds a closed loop and the open path ends. */
    function trace(b, m) {
        const parent = Array.from({ length: b.dots }, (_, i) => i);
        const find = (x) => {
            while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
            return x;
        };
        let lines = 0;
        let closed = false;
        for (let e = 0; e < m.length; e++) {
            if (m[e] !== ON) continue;
            lines++;
            const x = find(b.ends[e][0]);
            const y = find(b.ends[e][1]);
            if (x === y) closed = true;
            else parent[x] = y;
        }
        const roots = new Set();
        for (let e = 0; e < m.length; e++) if (m[e] === ON) roots.add(find(b.ends[e][0]));
        return { find, lines, closed, paths: roots.size };
    }

    function cluesMet(b, m) {
        return b.spots.every((s) => s.type !== 'clue'
            || s.edges.filter((e) => m[e] === ON).length === s.value);
    }

    const closes = (b, m, t, e) => m[e] === OPEN && t.lines > 0
        && t.find(b.ends[e][0]) === t.find(b.ends[e][1]);

    function finishes(b, m, t, e) {
        if (t.paths !== 1) return false;
        const copy = m.slice();
        copy[e] = ON;
        // The edge may meet the path part way along, which makes a branch, not a loop.
        const smooth = b.spots.every((s) => s.type !== 'dot'
            || [0, 2].includes(s.edges.filter((x) => copy[x] === ON).length));
        return smooth && cluesMet(b, copy);
    }

    /**
     * Applies the plain rules until nothing changes. `limit` stops after that many
     * marks. Returns { steps, broken, complete }: `broken` says what went wrong.
     */
    function run(b, m, limit = Infinity) {
        const steps = [];
        for (;;) {
            let changed = false;
            for (const spot of b.spots) {
                const verdict = judge(spot, m);
                if (!verdict) continue;
                if (verdict.broken) return { steps, broken: { why: verdict.broken, at: place(spot) } };
                for (const e of spot.edges) {
                    if (m[e] !== OPEN) continue;
                    m[e] = verdict.value;
                    steps.push({ edge: e, value: verdict.value, why: verdict.why, at: place(spot) });
                    if (steps.length >= limit) return { steps };
                }
                changed = true;
            }
            if (changed) continue;

            const t = trace(b, m);
            if (t.closed) {
                if (t.paths === 1 && cluesMet(b, m)) return { steps, complete: true };
                return { steps, broken: { why: 'loop-early' } };
            }
            // An edge joining the two ends of one path would close it. That is wrong
            // unless it finishes the puzzle. When it would finish, leave it open: the
            // loop might also be able to go another way, so nothing is proved yet.
            for (let e = 0; e < m.length; e++) {
                if (!closes(b, m, t, e) || finishes(b, m, t, e)) continue;
                m[e] = OFF;
                steps.push({ edge: e, value: OFF, why: 'loop-early' });
                if (steps.length >= limit) return { steps };
                changed = true;
            }
            if (!changed) return { steps };
        }
    }

    /** The shortest "suppose it were the other way" argument, or null. */
    function trial(b, m) {
        let best = null;
        for (let e = 0; e < m.length; e++) {
            if (m[e] !== OPEN) continue;
            for (const guess of [ON, OFF]) {
                const copy = m.slice();
                copy[e] = guess;
                const out = run(b, copy, best ? best.length : Infinity);
                if (!out.broken || (best && out.steps.length >= best.length)) continue;
                best = {
                    edge: e, value: guess === ON ? OFF : ON, why: 'trial',
                    supposed: guess, broken: out.broken, at: out.broken.at, length: out.steps.length,
                };
            }
        }
        return best;
    }

    const read = (b, marks) => b.keys.map((k) => marks[k] || OPEN);

    function nextStep(clues, marks) {
        const b = build(clues);
        const m = read(b, marks);
        // The last line. Every puzzle here has one answer, so if this ends it, this is it.
        const t = trace(b, m);
        const last = t.closed ? -1 : m.findIndex((_, e) => closes(b, m, t, e) && finishes(b, m, t, e));
        if (last >= 0) return { edge: last, key: b.keys[last], value: ON, why: 'loop-done' };
        const step = run(b, m.slice(), 1).steps[0] || trial(b, m);
        return step ? { ...step, key: b.keys[step.edge] } : null;
    }

    /** Works a puzzle from empty. `longest` caps the trial arguments it may use. */
    function solve(clues, longestAllowed = Infinity) {
        const b = build(clues);
        const m = read(b, {});
        let trials = 0;
        let longest = 0;
        for (;;) {
            const out = run(b, m);
            if (out.broken) return { solved: false, trials, longest };
            if (out.complete) {
                const marks = {};
                b.keys.forEach((k, i) => { marks[k] = m[i] === ON ? ON : OFF; });
                return { solved: true, marks, trials, longest };
            }
            const t = trial(b, m);
            if (!t || t.length > longestAllowed) return { solved: false, trials, longest };
            m[t.edge] = t.value;
            trials++;
            longest = Math.max(longest, t.length);
        }
    }

    return { nextStep, solve };
})();
