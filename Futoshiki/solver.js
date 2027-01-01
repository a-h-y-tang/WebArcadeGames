// Futoshiki: the reasoning behind hints. It works from the numbers on the board
// and is never told the answer, so it can say why a number must go where it does.
//
// Squares are numbered along the rows from 0: row * size + column. What a square
// can still hold is a set of bits: bit v is on if it can hold v.

const bit = (v) => 1 << v;
const every = (size) => bit(size + 1) - 2;
const highest = (bits) => 31 - Math.clz32(bits);
const lowest = (bits) => highest(bits & -bits);
const isOne = (bits) => bits !== 0 && (bits & (bits - 1)) === 0;

function countBits(bits) {
    let count = 0;
    for (let rest = bits; rest; rest &= rest - 1) count++;
    return count;
}

/** The numbers in a set of bits, from the smallest. */
const listBits = (bits) => Array.from({ length: 31 }, (_, v) => v).filter((v) => bits & bit(v));

/**
 * What a board looks like to the rules. `less` lists the signs as [a, b]: square a
 * holds less than square b. `lines` has the rows, then the columns, and `peers[i]`
 * the squares that share a line with square i.
 */
function mapBoard(size, less) {
    const count = [...Array(size).keys()];
    const lines = [
        ...count.map((r) => count.map((c) => r * size + c)),
        ...count.map((c) => count.map((r) => r * size + c)),
    ];
    const peers = Array.from({ length: size * size }, (_, i) => lines.filter((line) => line.includes(i)).flat().filter((j) => j !== i));
    return { size, less, lines, peers };
}

/** Follows the signs as far as they go. Returns false if a square is left with nothing. */
function followSigns({ less }, can) {
    for (let changed = true; changed;) {
        changed = false;
        for (const [a, b] of less) {
            if (!can[a] || !can[b]) return false;
            const low = can[a] & (bit(highest(can[b])) - 1);
            const high = can[b] & ~(bit(lowest(can[a]) + 1) - 1);
            if (low !== can[a] || high !== can[b]) changed = true;
            can[a] = low;
            can[b] = high;
        }
    }
    return can.every(Boolean);
}

/** Follows the signs and every number that is settled. Returns false if that cannot be right. */
function followAll(map, can) {
    const settled = new Set();
    for (let changed = true; changed;) {
        changed = false;
        if (!followSigns(map, can)) return false;
        for (let i = 0; i < can.length; i++) {
            if (settled.has(i) || !isOne(can[i])) continue;
            settled.add(i);
            changed = true;
            for (const j of map.peers[i]) can[j] &= ~can[i];
        }
        for (const line of map.lines) {
            for (let v = 1; v <= map.size; v++) {
                const places = line.filter((i) => can[i] & bit(v));
                if (!places.length) return false;
                if (places.length === 1 && can[places[0]] !== bit(v)) {
                    can[places[0]] = bit(v);
                    changed = true;
                }
            }
        }
    }
    return true;
}

/**
 * Looks for squares of one line that between them can hold only as many numbers as
 * there are squares, and takes those numbers from the rest of the line.
 */
function useSets({ lines, size }, can) {
    for (const line of lines) {
        for (let pick = 1; pick < bit(size) - 1; pick++) {
            const held = line.reduce((bits, i, k) => (pick & bit(k) ? bits | can[i] : bits), 0);
            if (countBits(held) !== countBits(pick)) continue;
            const rest = line.filter((i, k) => !(pick & bit(k)) && can[i] & held);
            for (const i of rest) can[i] &= ~held;
            if (rest.length) return true;
        }
    }
    return false;
}

/** Supposes a number in a square, and strikes it out if that cannot come right. */
function useSuppose(map, can) {
    for (let i = 0; i < can.length; i++) {
        if (isOne(can[i])) continue;
        for (const v of listBits(can[i])) {
            const trial = can.slice();
            trial[i] = bit(v);
            if (followAll(map, trial)) continue;
            can[i] &= ~bit(v);
            return true;
        }
    }
    return false;
}

const narrow = (map, can) => useSets(map, can) || useSuppose(map, can);

/** What each square can hold, given only the numbers that share a line with it. */
function fromNumbers({ size, peers }, numbers) {
    return numbers.map((v, i) => (v ? bit(v) : peers[i].reduce((bits, j) => (numbers[j] ? bits & ~bit(numbers[j]) : bits), every(size))));
}

/** The whole answer by reasoning alone, or null if that does not reach one. */
function solveBoard(map, givens) {
    const can = fromNumbers(map, givens);
    for (;;) {
        if (!followAll(map, can)) return null;
        if (can.every(isOne)) return can.map(highest);
        if (!narrow(map, can)) return null;
    }
}

/**
 * Reasons from the board to one more number: { square, value, line } if it is the
 * last place for that number in a line (an index into map.lines), or else
 * { square, value, seen, signs, other }, which say what rules out each number that
 * will not go there: its row and column, the signs, or longer reasoning. Null if
 * the board cannot be right.
 */
function findNumber(map, numbers) {
    const can = fromNumbers(map, numbers);
    const bySight = can.slice();
    if (!followSigns(map, can)) return null;
    const bySigns = can.slice();
    for (;;) {
        const square = can.findIndex((bits, i) => !numbers[i] && isOne(bits));
        if (square >= 0) {
            return {
                square,
                value: highest(can[square]),
                seen: listBits(every(map.size) & ~bySight[square]),
                signs: listBits(bySight[square] & ~bySigns[square]),
                other: listBits(bySigns[square] & ~can[square]),
            };
        }
        for (const [line, squares] of map.lines.entries()) {
            for (let value = 1; value <= map.size; value++) {
                const places = squares.filter((i) => can[i] & bit(value));
                if (places.length === 1 && !numbers[places[0]]) return { square: places[0], value, line };
            }
        }
        if (!narrow(map, can) || !followSigns(map, can)) return null;
    }
}
