// Sudoku: the reasoning behind hints. It works from the numbers on the board and is
// never told the answer, so it can say why a number must go where it does.
//
// Squares are numbered along the rows from 0 to 80. What a square can still hold is a
// set of bits: bit v is on if it can hold v.

const bit = (v) => 1 << v;
const EVERY = bit(10) - 2;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const isOne = (bits) => bits !== 0 && (bits & (bits - 1)) === 0;
/** The numbers in a set of bits, from the smallest. */
const listBits = (bits) => DIGITS.filter((v) => bits & bit(v));

const rowOf = (i) => Math.floor(i / 9);
const columnOf = (i) => i % 9;
const boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(columnOf(i) / 3);

/** The 27 groups that hold each number once: nine rows, nine columns, nine boxes. */
const GROUPS = [rowOf, columnOf, boxOf].flatMap((of) => [...Array(9).keys()]
    .map((n) => [...Array(81).keys()].filter((i) => of(i) === n)));
/** For each square, the twenty others that share a group with it. */
const PEERS = Array.from({ length: 81 }, (_, i) => [...new Set(GROUPS.filter((g) => g.includes(i)).flat())].filter((j) => j !== i));

/** Every way to pick `count` things from a list. */
function choose(list, count) {
    if (!count) return [[]];
    return list.flatMap((first, k) => choose(list.slice(k + 1), count - 1).map((rest) => [first, ...rest]));
}

/** What each square can hold, given only the numbers that share a group with it. */
function bySight(numbers) {
    return numbers.map((v, i) => (v ? bit(v) : PEERS[i].reduce((bits, j) => (numbers[j] ? bits & ~bit(numbers[j]) : bits), EVERY)));
}

// ---------------------------------------------------------------------------
// Ways to narrow the choices. Each returns what it saw, with `out`, the numbers it
// takes away as [square, bits], or null if it finds nothing new.
// ---------------------------------------------------------------------------

/** A number whose places in one group are all in a second goes nowhere else in the second. */
function findLocked(can) {
    for (const [from, group] of GROUPS.entries()) {
        for (const v of DIGITS) {
            const places = group.filter((i) => can[i] & bit(v));
            if (places.length < 2 || places.length > 3) continue;
            for (const [to, other] of GROUPS.entries()) {
                if (to === from || !places.every((i) => other.includes(i))) continue;
                const out = other.filter((i) => can[i] & bit(v) && !places.includes(i)).map((i) => [i, bit(v)]);
                if (out.length) return { kind: 'locked', value: v, from, to, out };
            }
        }
    }
    return null;
}

/** Two or three squares of a group that must share out as many numbers between them. */
function findSet(can) {
    for (const count of [2, 3]) {
        for (const [group, squares] of GROUPS.entries()) {
            const open = squares.filter((i) => !isOne(can[i]));
            if (open.length <= count) continue;
            const holds = (list) => list.reduce((bits, i) => bits | can[i], 0);
            const set = (chosen, bits, out) => ({ kind: 'set', group, squares: chosen, values: listBits(bits), out });

            for (const chosen of choose(open, count)) { // they can hold nothing else
                const bits = holds(chosen);
                if (listBits(bits).length !== count) continue;
                const out = open.filter((i) => !chosen.includes(i) && can[i] & bits).map((i) => [i, can[i] & bits]);
                if (out.length) return set(chosen, bits, out);
            }
            for (const values of choose(listBits(holds(open)), count)) { // the numbers have nowhere else
                const bits = values.reduce((all, v) => all | bit(v), 0);
                const chosen = open.filter((i) => can[i] & bits);
                if (chosen.length !== count) continue;
                const out = chosen.filter((i) => can[i] & ~bits).map((i) => [i, can[i] & ~bits]);
                if (out.length) return set(chosen, bits, out);
            }
        }
    }
    return null;
}

// ---------------------------------------------------------------------------

/**
 * Reasons from the board to one more number: { square, value, group, steps }. With a
 * `group` (an index into GROUPS), it is the last place there for that number; without
 * one, it is the last number for that square. `steps` are the narrowings above that
 * the last deduction rests on, beyond what can be seen. Null if this reasoning leads no
 * further.
 */
function findNumber(numbers) {
    const can = bySight(numbers);
    const why = new Map(); // "square,value" to the step that took it away
    const stepsFor = (pairs) => [...new Set(pairs.map(([i, v]) => why.get(`${i},${v}`)).filter(Boolean))];
    for (;;) {
        if (can.includes(0)) return null;
        for (const [group, squares] of GROUPS.entries()) {
            for (const value of DIGITS) {
                const places = squares.filter((i) => can[i] & bit(value));
                if (!places.length) return null;
                if (places.length > 1 || numbers[places[0]]) continue;
                return { square: places[0], value, group, steps: stepsFor(squares.map((i) => [i, value])) };
            }
        }
        const square = can.findIndex((bits, i) => !numbers[i] && isOne(bits));
        if (square >= 0) {
            return { square, value: listBits(can[square])[0], steps: stepsFor(DIGITS.map((v) => [square, v])) };
        }
        const step = findLocked(can) || findSet(can);
        if (!step) return null;
        for (const [i, bits] of step.out) {
            can[i] &= ~bits;
            for (const v of listBits(bits)) why.set(`${i},${v}`, step);
        }
    }
}

/**
 * The whole answer by reasoning alone, or null if that does not reach one. As nothing
 * is ever guessed, a board that has an answer here has no other.
 */
function solveBoard(givens) {
    const numbers = givens.slice();
    while (numbers.includes(0)) {
        const found = findNumber(numbers);
        if (!found) return null;
        numbers[found.square] = found.value;
    }
    const sound = GROUPS.every((g) => new Set(g.map((i) => numbers[i])).size === 9);
    return sound ? numbers : null;
}
