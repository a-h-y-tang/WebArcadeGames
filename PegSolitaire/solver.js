// Gideon's Few: finds a way through a board, for the hints.
//
// A depth-first search that remembers lost positions, and cuts a branch short
// when a weighing shows that it is lost. A weighing gives each hole a number so
// that no jump can ever raise the total of the holes with jars (in the books, a
// "pagoda function"). Once a total is below the weight of the centre alone, no
// play can end there. If one jar can be left anywhere, it can be left in the
// centre: the other places it can end are one jump from it, and that last jump
// can be made the other way. So the centre is all the search has to look for.

const SEARCH_LIMIT = 800_000;   // positions looked at before giving up
const SLICE = 1000;             // positions between chances for the page to breathe

const WEIGHTS = (() => {
    const shapes = [
        '-1 0 -1  1 2 1  0 0 0 0 0 0 0  0 1 1 2 1 1 0  0 0 0 0 0 0 0  1 2 1  -1 0 -1',
        '0 0 0  0 1 0  0 0 0 0 0 0 0  0 1 0 1 0 1 0  0 0 0 0 0 0 0  0 1 0  0 0 0',
        '-1 0 -1  1 1 1  -1 1 0 1 0 1 -1  0 1 1 2 1 1 0  -1 1 0 1 0 1 -1  1 1 1  -1 0 -1',
        '-1 1 0  1 1 0  0 0 0 0 0 0 0  0 1 1 1 0 1 0  0 0 0 0 0 0 0  1 1 0  -1 1 0',
    ].map((text) => text.split(/ +/).map(Number));
    // Each shape can also be turned and mirrored.
    const turns = [];
    for (const flip of [1, -1]) {
        for (const [a, b, c, d] of [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]]) {
            turns.push(HOLES.map(([r, q]) => {
                const [y, x] = [r - 3, (q - 3) * flip];
                return holeAt(a * y + b * x + 3, c * y + d * x + 3);
            }));
        }
    }
    const all = new Map();
    for (const shape of shapes) {
        for (const turn of turns) {
            const weights = turn.map((i) => shape[i]);
            all.set(weights.join(), weights);
        }
    }
    return [...all.values()];
})();

// A position is two whole numbers of 17 and 16 bits, so that together they make
// an exact number to remember it by.
const LOW = 17;
const lowBit = (i) => (i < LOW ? 1 << i : 0);
const highBit = (i) => (i < LOW ? 0 : 1 << (i - LOW));

const outward = ({ to }) => Math.abs(HOLES[to][0] - 3) + Math.abs(HOLES[to][1] - 3);
const SEARCH_JUMPS = [...JUMPS].sort((a, b) => outward(b) - outward(a)).map((jump) => {
    const { from, over, to } = jump;
    return {
        jump,
        needLow: lowBit(from) | lowBit(over), needHigh: highBit(from) | highBit(over),
        toLow: lowBit(to), toHigh: highBit(to),
        change: WEIGHTS.map((w) => w[to] - w[from] - w[over]),
    };
});

/**
 * Looks for jumps that leave one jar in the centre. A generator, so the caller
 * chooses when to carry on. Returns the jumps, or null if there are none, or
 * undefined if `budget` ran out first. `lost` is shared between searches.
 */
function* search(jars, lost, budget) {
    const spare = WEIGHTS.map((w) => jars.reduce((sum, on, i) => sum + (on ? w[i] : 0), -w[CENTRE]));
    if (spare.some((n) => n < 0)) return null;
    let low = 0;
    let high = 0;
    jars.forEach((on, i) => { if (on) { low |= lowBit(i); high |= highBit(i); } });
    let left = count(jars);
    const way = [];
    let next = 0;       // the next jump to try from here

    const shift = (step, sign) => {
        low ^= step.needLow | step.toLow;
        high ^= step.needHigh | step.toHigh;
        for (let i = 0; i < spare.length; i++) spare[i] += sign * step.change[i];
        left -= sign;
    };
    const fits = (step) => {
        if ((low & step.needLow) !== step.needLow || (high & step.needHigh) !== step.needHigh) return false;
        if ((low & step.toLow) || (high & step.toHigh)) return false;
        for (let i = 0; i < spare.length; i++) if (spare[i] + step.change[i] < 0) return false;
        return true;
    };
    const key = () => high * 2 ** LOW + low;

    if (lost.has(key())) return null;
    for (;;) {
        if (left === 1 && low === lowBit(CENTRE) && high === highBit(CENTRE)) return way.map((n) => SEARCH_JUMPS[n].jump);
        while (next < SEARCH_JUMPS.length && !fits(SEARCH_JUMPS[next])) next++;
        if (next < SEARCH_JUMPS.length) {
            shift(SEARCH_JUMPS[next], 1);
            if (lost.has(key())) {
                shift(SEARCH_JUMPS[next], -1);
                next++;
                continue;
            }
            way.push(next);
            next = 0;
            if (budget.left-- <= 0) return undefined;
            if (budget.left % SLICE === 0) yield;
        } else {
            lost.add(key());
            if (!way.length) return null;
            next = way.pop();
            shift(SEARCH_JUMPS[next], -1);
            next++;
        }
    }
}

/**
 * Finds a way through from this position or, if it is lost, from the latest one
 * before it that is not. Returns { back, way }: how many jumps to take back
 * first, and the jumps to make then. `way` is null if nothing was found, and
 * then `back` is the number of positions, from this one, known to be lost.
 */
function* seek(board) {
    const past = { jars: [...board.jars], jumps: [...board.jumps] };
    const lost = new Set();
    const budget = { left: SEARCH_LIMIT };
    for (let back = 0; ; back++) {
        const way = yield* search(past.jars, lost, budget);
        if (way) return { back, way };
        if (way === undefined) return { back, way: null };
        if (!undoLast(past)) return { back: back + 1, way: null };
    }
}
