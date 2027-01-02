// Calcudoku: the reasoning behind hints. It works from the numbers on the board
// and is never told the answer, so it can say why a number must go where it does.
//
// Squares are numbered along the rows from 0: row * size + column. What a square
// can still hold is a set of bits: bit v is on if it can hold v.

const bit = (v) => 1 << v;
const every = (size) => bit(size + 1) - 2;
const highest = (bits) => 31 - Math.clz32(bits);
const isOne = (bits) => bits !== 0 && (bits & (bits - 1)) === 0;

function countBits(bits) {
    let count = 0;
    for (let rest = bits; rest; rest &= rest - 1) count++;
    return count;
}

/** The numbers in a set of bits, from the smallest. */
const listBits = (bits) => Array.from({ length: 31 }, (_, v) => v).filter((v) => bits & bit(v));

/** Whether these numbers, in any order, make what a cage asks for. */
function makes({ op, target }, values) {
    switch (op) {
    case '+': return values.reduce((a, b) => a + b) === target;
    case 'x': return values.reduce((a, b) => a * b) === target;
    case '-': return Math.abs(values[0] - values[1]) === target;
    case '/': return Math.max(...values) === Math.min(...values) * target;
    default: return values[0] === target;
    }
}

/**
 * What a board looks like to the rules. `cages` lists { squares, op, target }, and
 * `cageOf[i]` is the one that square i is in. `lines` has the rows, then the columns,
 * and `peers[i]` the squares that share a line with square i.
 */
function mapBoard(size, cages) {
    const count = [...Array(size).keys()];
    const lines = [
        ...count.map((r) => count.map((c) => r * size + c)),
        ...count.map((c) => count.map((r) => r * size + c)),
    ];
    const peers = Array.from({ length: size * size }, (_, i) => lines.filter((line) => line.includes(i)).flat().filter((j) => j !== i));
    const cageOf = peers.map((_, i) => cages.find((cage) => cage.squares.includes(i)));
    return { size, cages, cageOf, lines, peers };
}

/** What each square of a cage holds in at least one way of making its target. */
function waysIn({ peers }, cage, can) {
    const { squares } = cage;
    const held = squares.map(() => 0);
    const values = [];
    const fill = (k) => {
        if (k === squares.length) {
            if (makes(cage, values)) values.forEach((v, n) => { held[n] |= bit(v); });
            return;
        }
        for (const v of listBits(can[squares[k]])) {
            if (values.some((w, n) => n < k && w === v && peers[squares[k]].includes(squares[n]))) continue;
            values[k] = v;
            fill(k + 1);
            values.length = k;
        }
    };
    fill(0);
    return held;
}

/** Keeps to what the cages allow. Returns false if a square is left with nothing. */
function followCages(map, can) {
    for (const cage of map.cages) {
        const held = waysIn(map, cage, can);
        cage.squares.forEach((i, k) => { can[i] = held[k]; });
    }
    return can.every(Boolean);
}

/** Follows the cages and every number that is settled. Returns false if that cannot be right. */
function followAll(map, can) {
    const settled = new Set();
    for (let before = ''; before !== can.join();) {
        before = can.join();
        if (!followCages(map, can)) return false;
        for (let i = 0; i < can.length; i++) {
            if (settled.has(i) || !isOne(can[i])) continue;
            settled.add(i);
            for (const j of map.peers[i]) can[j] &= ~can[i];
        }
        for (const line of map.lines) {
            for (let v = 1; v <= map.size; v++) {
                const places = line.filter((i) => can[i] & bit(v));
                if (!places.length) return false;
                if (places.length === 1) can[places[0]] = bit(v);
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
function solveBoard(map) {
    const can = fromNumbers(map, map.peers.map(() => 0));
    for (;;) {
        if (!followAll(map, can)) return null;
        if (can.every(isOne)) return can.map(highest);
        if (!narrow(map, can)) return null;
    }
}

/**
 * Reasons from the board to one more number, and says what rules out the rest: what
 * can be seen, a cage, or longer reasoning. Null if the board cannot be right.
 *
 * { square, value, seen, cage, other } lists the numbers that will not go in the square.
 * { square, value, line, cage, other } is for the last place for a number in a line (an
 * index into map.lines), and lists the squares it will not go in, but for those seen.
 */
function findNumber(map, numbers) {
    const can = fromNumbers(map, numbers);
    const bySight = can.slice();
    if (!followCages(map, can)) return null;
    const byCages = can.slice();
    for (;;) {
        const square = can.findIndex((bits, i) => !numbers[i] && isOne(bits));
        if (square >= 0) {
            return {
                square,
                value: highest(can[square]),
                seen: listBits(every(map.size) & ~bySight[square]),
                cage: listBits(bySight[square] & ~byCages[square]),
                other: listBits(byCages[square] & ~can[square]),
            };
        }
        for (const [line, squares] of map.lines.entries()) {
            for (let value = 1; value <= map.size; value++) {
                const places = squares.filter((i) => can[i] & bit(value));
                if (places.length !== 1 || numbers[places[0]]) continue;
                const [square] = places;
                const open = squares.filter((i) => i !== square && bySight[i] & bit(value));
                return {
                    square,
                    value,
                    line,
                    cage: open.filter((i) => !(byCages[i] & bit(value))),
                    other: open.filter((i) => byCages[i] & bit(value)),
                };
            }
        }
        if (!narrow(map, can) || !followCages(map, can)) return null;
    }
}
