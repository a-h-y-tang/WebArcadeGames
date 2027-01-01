// Light Up: the reasoning behind hints. It works from the lamps and marks on the
// board and never sees the answer, so it can say why a lamp must go where it does.
//
// Squares are numbered along the rows from 0: row * size + column.

const OPEN = 0; // nothing is known about the square yet
const LAMP = 1;
const BARE = 2; // there can be no lamp here

/**
 * What a room looks like to the rules. `stones[i]` is null for floor, -1 for a
 * plain stone and 0 to 4 for a numbered one. `sees[i]` lists the floor a lamp on
 * square i would light, and `beside[i]` the floor next to it.
 */
function mapRoom(size, stones) {
    const sees = [];
    const beside = [];
    for (let i = 0; i < size * size; i++) {
        sees.push([]);
        beside.push([]);
        for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
            let [r, c] = [Math.floor(i / size) + dr, (i % size) + dc];
            for (let far = 1; r >= 0 && c >= 0 && r < size && c < size; far++) {
                const j = r * size + c;
                if (stones[j] !== null) break;
                sees[i].push(j);
                if (far === 1) beside[i].push(j);
                r += dr;
                c += dc;
            }
        }
    }
    return { size, stones, sees, beside };
}

/**
 * One step by the plain rules: { squares, value, kind, from }, { broken: true } if
 * the squares cannot be right, or null when the rules have nothing more to say.
 * `from` is the stone or the dark square the step was worked out from.
 */
function ruleStep({ stones, sees, beside }, known) {
    const open = (list) => list.filter((i) => known[i] === OPEN);
    const lamps = (list) => list.filter((i) => known[i] === LAMP).length;

    for (let i = 0; i < stones.length; i++) {
        if (known[i] !== LAMP) continue;
        if (lamps(sees[i])) return { broken: true };
        const squares = open(sees[i]);
        if (squares.length) return { squares, value: BARE, kind: 'lit', from: i };
    }
    for (let i = 0; i < stones.length; i++) {
        if (stones[i] === null || stones[i] < 0) continue;
        const wanted = stones[i] - lamps(beside[i]);
        const squares = open(beside[i]);
        if (wanted < 0 || wanted > squares.length) return { broken: true };
        if (!squares.length) continue;
        if (wanted === 0) return { squares, value: BARE, kind: 'full', from: i };
        if (wanted === squares.length) return { squares, value: LAMP, kind: 'stone', from: i };
    }
    for (let i = 0; i < stones.length; i++) {
        if (stones[i] !== null || known[i] === LAMP || lamps(sees[i])) continue;
        const squares = open([i, ...sees[i]]);
        if (!squares.length) return { broken: true };
        if (squares.length === 1) return { squares, value: LAMP, kind: 'only', from: i };
    }
    return null;
}

function take(known, { squares, value }) {
    for (const i of squares) known[i] = value;
}

/** How many steps it takes to show that a square cannot have this value, or 0 if they never do. */
function stepsToBreak(room, known, square, value, limit) {
    const trial = known.slice();
    trial[square] = value;
    for (let steps = 1; steps <= limit; steps++) {
        const step = ruleStep(room, trial);
        if (!step) return 0;
        if (step.broken) return steps;
        take(trial, step);
    }
    return 0;
}

/**
 * The next thing that must be true. When the plain rules run out, it supposes each
 * open square both ways and keeps the shortest line of thought that fails.
 */
function nextStep(room, known) {
    const step = ruleStep(room, known);
    if (step) return step;
    let best = null;
    let limit = 200;
    for (let i = 0; i < known.length; i++) {
        if (known[i] !== OPEN) continue;
        for (const [tried, value] of [[BARE, LAMP], [LAMP, BARE]]) {
            const steps = stepsToBreak(room, known, i, tried, limit);
            if (!steps) continue;
            best = { squares: [i], value, kind: 'suppose', from: i, steps };
            limit = steps - 1;
        }
        if (!limit) break;
    }
    return best;
}

/** What is known before any reasoning: stones hold no lamp, and marks are believed. */
const firstKnown = ({ stones }, lamps = [], marks = []) => {
    const known = stones.map((s) => (s === null ? OPEN : BARE));
    for (const i of marks) known[i] = BARE;
    for (const i of lamps) known[i] = LAMP;
    return known;
};

/**
 * Reasons from the board to the next lamp: { lamp, kind, from, marks }, where marks
 * are the squares found to be bare on the way and not simply lit. Null if it cannot.
 */
function findLamp(room, lamps, marks) {
    const known = firstKnown(room, lamps, marks);
    const bare = [];
    for (;;) {
        const step = nextStep(room, known);
        if (!step || step.broken) return null;
        if (step.value === LAMP) return { lamp: step.squares[0], kind: step.kind, from: step.from, marks: bare };
        if (step.kind !== 'lit') bare.push(...step.squares);
        take(known, step);
    }
}
