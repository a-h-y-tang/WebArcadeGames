// Wheat and Tares: the rules, with nothing about the screen or saves.
//
// A plot is a field being harvested. Squares are numbered row by row, and each
// has a place in four lists: `tare` (null until the first square is gathered),
// `near` (how many tares are in the squares around it), `open` and `mark`.

/** The squares around each square of a field `w` wide and `h` high. */
const aroundCache = new Map();
function around({ w, h }) {
    const key = `${w}x${h}`;
    if (!aroundCache.has(key)) {
        aroundCache.set(key, Array.from({ length: w * h }, (_, i) => {
            const [c, r] = [i % w, Math.floor(i / w)];
            const list = [];
            for (let y = Math.max(0, r - 1); y <= Math.min(h - 1, r + 1); y++) {
                for (let x = Math.max(0, c - 1); x <= Math.min(w - 1, c + 1); x++) {
                    if (x !== c || y !== r) list.push(y * w + x);
                }
            }
            return list;
        }));
    }
    return aroundCache.get(key);
}

function newPlot({ w, h, tares }) {
    const blank = () => new Array(w * h).fill(false);
    return { w, h, tares, tare: null, near: null, open: blank(), mark: blank() };
}

/** Puts tares in the squares listed and counts them around every other. */
function setTares(plot, list) {
    plot.tare = plot.open.map(() => false);
    for (const i of list) plot.tare[i] = true;
    plot.near = around(plot).map((ring) => ring.filter((i) => plot.tare[i]).length);
}

const SOW_ATTEMPTS = 3000;

/**
 * Sows the tares once the first square is chosen. That square and those around it
 * are always wheat, and the field can be cleared from there without a guess.
 */
function sow(plot, first, random = Math.random) {
    const clear = new Set([first, ...around(plot)[first]]);
    const free = plot.open.map((_, i) => i).filter((i) => !clear.has(i));
    for (let n = 0; n < SOW_ATTEMPTS; n++) {
        for (let i = 0; i < plot.tares; i++) {
            const j = i + Math.floor(random() * (free.length - i));
            [free[i], free[j]] = [free[j], free[i]];
        }
        setTares(plot, free.slice(0, plot.tares));
        if (needsNoGuess(plot, first)) return true;
    }
    return false; // the last one sown stays: playable, but it may need a guess
}

/** Opens a square, and everything around it for as long as there are no tares near. Marked squares stay shut. */
function openFrom(plot, start) {
    const opened = [];
    const todo = [start];
    while (todo.length) {
        const i = todo.pop();
        if (plot.open[i] || plot.mark[i]) continue;
        plot.open[i] = true;
        opened.push(i);
        if (!plot.tare[i] && plot.near[i] === 0) todo.push(...around(plot)[i]);
    }
    return opened;
}

/**
 * Gathers a covered square, or, on an open number with that many marks around it,
 * the rest of the squares around. Returns the squares opened.
 */
function gather(plot, i, random) {
    if (plot.mark[i]) return [];
    if (!plot.tare) sow(plot, i, random);
    if (!plot.open[i]) return openFrom(plot, i);
    return canGatherRound(plot, i) ? restOf(plot, i).flatMap((j) => openFrom(plot, j)) : [];
}

/** The covered squares around `i` that are not marked. */
const restOf = (plot, i) => around(plot)[i].filter((j) => !plot.open[j] && !plot.mark[j]);

function canGatherRound(plot, i) {
    return plot.open[i] && plot.near[i] > 0 && restOf(plot, i).length > 0
        && around(plot)[i].filter((j) => plot.mark[j]).length === plot.near[i];
}

const marksLeft = (plot) => plot.tares - plot.mark.filter(Boolean).length;
const rootedUp = (plot) => plot.open.findIndex((open, i) => open && plot.tare[i]);
const isCleared = (plot) => Boolean(plot.tare) && plot.open.every((open, i) => open || plot.tare[i]);

/**
 * Everything the open numbers prove, by comparing them one or two at a time and by
 * counting the tares left. `safe` and `tares` are maps from a square to the numbers
 * that prove it. Marks are ignored, because they may be wrong.
 */
function deduce(plot, tares = new Map()) {
    const safe = new Map();
    const rings = around(plot);
    const settled = (i) => plot.open[i] || safe.has(i) || tares.has(i);
    const note = (map, squares, why) => {
        for (const i of squares) if (!settled(i)) map.set(i, why);
    };
    const numbers = plot.open.map((_, i) => i).filter((i) => plot.open[i] && plot.near[i] > 0);

    for (let before = -1; before !== safe.size + tares.size;) {
        before = safe.size + tares.size;
        const facts = new Map(); // number -> what is still unknown around it
        for (const i of numbers) {
            const unknown = rings[i].filter((j) => !settled(j));
            if (!unknown.length) continue;
            const left = plot.near[i] - rings[i].filter((j) => tares.has(j)).length;
            if (left === 0) note(safe, unknown, [i]);
            else if (left === unknown.length) note(tares, unknown, [i]);
            else facts.set(i, { unknown, left });
        }
        if (safe.size + tares.size > before) continue; // the simple facts first

        for (const [i, a] of facts) {
            for (const [j, b] of facts) {
                if (i === j || Math.abs((i % plot.w) - (j % plot.w)) > 2
                    || Math.abs(Math.floor(i / plot.w) - Math.floor(j / plot.w)) > 2) continue;
                const onlyA = a.unknown.filter((s) => !b.unknown.includes(s));
                if (onlyA.length === a.unknown.length || a.left - b.left !== onlyA.length) continue;
                // `a` has so many more that everything only it touches is a tare,
                // and everything only `b` touches is wheat.
                note(tares, onlyA, [i, j]);
                note(safe, b.unknown.filter((s) => !a.unknown.includes(s)), [i, j]);
            }
        }
        if (safe.size + tares.size > before) continue;

        const unknown = plot.open.map((_, i) => i).filter((i) => !settled(i));
        const left = plot.tares - tares.size;
        if (left === 0) note(safe, unknown, []);
        else if (left === unknown.length) note(tares, unknown, []);
    }
    return { safe, tares };
}

/** Whether the whole field can be cleared from its first square by deduction. */
function needsNoGuess(plot, first) {
    const trial = { ...plot, open: plot.open.map(() => false), mark: plot.open.map(() => false) };
    openFrom(trial, first);
    const known = new Map();
    while (!isCleared(trial)) {
        const { safe } = deduce(trial, known);
        if (!safe.size) return false;
        for (const i of safe.keys()) openFrom(trial, i);
    }
    return true;
}

/** A square proved to be wheat and the numbers that prove it, or null. */
function findHint(plot) {
    if (!plot.tare) return null;
    const { safe } = deduce(plot);
    if (!safe.size) return null;
    // The easiest to follow first: one number, then two, then counting what is left.
    const [square, why] = [...safe].sort(([, a], [, b]) => (a.length || 3) - (b.length || 3))[0];
    return { square, why };
}
