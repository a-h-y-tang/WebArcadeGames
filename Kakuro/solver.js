// Kakuro: the reasoning behind hints. It works from the sums and the numbers on the
// board and is never told the answer, so it can say why a number must go where it does.
//
// Cells are numbered along the rows from 0, black ones too: row * size + column. What
// a white square can still hold is a set of bits: bit v is on if it can hold v.

const bit = (v) => 1 << v;
const EVERY = bit(10) - 2; // 1 to 9
const highest = (bits) => 31 - Math.clz32(bits);
const isOne = (bits) => bits !== 0 && (bits & (bits - 1)) === 0;

/** The numbers in a set of bits, from the smallest. */
const listBits = (bits) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => bits & bit(v));

/** For each sum and count of squares, the sets of different numbers that make it. */
const WAYS = new Map();
for (let set = 0; set <= EVERY; set += 2) {
    const values = listBits(set);
    const key = `${values.reduce((a, b) => a + b, 0)} in ${values.length}`;
    WAYS.set(key, [...(WAYS.get(key) || []), set]);
}

/**
 * What each square of a run holds in at least one way of making its sum with no number
 * twice, out of what the squares can hold. All zeros if there is no way.
 */
function waysIn({ squares, sum }, can) {
    const sets = WAYS.get(`${sum} in ${squares.length}`) || [];
    // Every set of numbers that the first k squares can take between them, and then,
    // from the far end, which of those can still go on to make the sum.
    const taken = [new Set([0])];
    squares.forEach((i, k) => {
        taken.push(new Set());
        for (const used of taken[k]) {
            for (let rest = can[i] & ~used; rest; rest &= rest - 1) {
                const next = used | (rest & -rest);
                if (sets.some((set) => (next & ~set) === 0)) taken[k + 1].add(next);
            }
        }
    });
    const held = squares.map(() => 0);
    let good = taken[squares.length];
    for (let k = squares.length - 1; k >= 0; k--) {
        const before = new Set();
        for (const used of taken[k]) {
            for (let rest = can[squares[k]] & ~used; rest; rest &= rest - 1) {
                const v = rest & -rest;
                if (!good.has(used | v)) continue;
                held[k] |= v;
                before.add(used);
            }
        }
        good = before;
    }
    return held;
}

/** Keeps to what every run allows, once round. Returns false if a square is left with nothing. */
function followRuns({ runs }, can) {
    for (const run of runs) {
        const held = waysIn(run, can);
        if (held.includes(0)) return false;
        run.squares.forEach((i, k) => { can[i] = held[k]; });
    }
    return true;
}

/**
 * Reasons from the board to one more number: { square, value, across, down, other }.
 * `across` and `down` are the sets of numbers that each of its runs leaves for the
 * square, given only what is written in that run, and `other` those that both leave
 * but that following the runs round the board rules out. Null if that leads nowhere.
 */
function findNumber(map, numbers) {
    const start = numbers.map((v) => (v ? bit(v) : EVERY));
    const [across, down] = [false, true].map((isDown) => {
        const left = start.slice();
        for (const run of map.runs.filter((r) => r.down === isDown)) {
            waysIn(run, start).forEach((bits, k) => { left[run.squares[k]] = bits; });
        }
        return left;
    });
    const can = start.map((_, i) => across[i] & down[i]);
    const bySight = can.slice();
    if (map.squares.some((i) => !can[i])) return null;
    for (;;) {
        // Every board in boards.js gives way to this; the tests see to it.
        const square = map.squares.find((i) => !numbers[i] && isOne(can[i]));
        if (square !== undefined) {
            return {
                square,
                value: highest(can[square]),
                across: across[square],
                down: down[square],
                other: bySight[square] & ~can[square],
            };
        }
        const before = can.join();
        if (!followRuns(map, can) || before === can.join()) return null;
    }
}
