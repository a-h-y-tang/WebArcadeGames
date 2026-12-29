// Hedge of Thorns: the rules, and the computer that plays the other traveller.
// Nothing here touches the page.
//
// A position is { size, at, left, turn, hedges, open, slots }:
//   at      the square each traveller stands on, as row * size + column
//   left    hedges each still has to plant
//   hedges  { r, c, o, by }, oldest first; `by` is a side, or -1 if it was there already
//   open    which ways out of each square are clear: one bit for each of WAYS
//   slots   1 where a hedge is centred, so another cannot be
//
// A hedge is two squares long and centred on the corner below and to the right
// of square (r, c). Lying flat ('h') it parts row r from row r + 1; upright
// ('v') it parts column c from column c + 1.
//
// A move is { walk: square } or a hedge, { r, c, o }.

const YOU = 0;    // starts at the bottom, bound for the top
const THEM = 1;

const WAYS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
const [NORTH, EAST, SOUTH, WEST] = [1, 2, 4, 8];

const cellIndex = (pos, r, c) => r * pos.size + c;
const cellPlace = (pos, i) => [Math.floor(i / pos.size), i % pos.size];
const parseHedge = (text) => ({ o: text[0], r: Number(text[1]), c: Number(text[2]) });
const goalRow = (pos, side) => (side === YOU ? 0 : pos.size - 1);
const isHome = (pos, side) => cellPlace(pos, pos.at[side])[0] === goalRow(pos, side);

/** The side that is home, or -1. */
const winnerOf = (pos) => [YOU, THEM].findIndex((side) => isHome(pos, side));

/** A field ready to play: see fields.js. Theirs is always your own start and hedges, turned about the middle. */
function newPosition({ size, stock, start = (size - 1) / 2, old = [] }) {
    const pos = {
        size, turn: YOU, hedges: [],
        at: [(size - 1) * size + start, size - 1 - start],
        left: [stock, stock],
        open: Array.from({ length: size * size }, (_, i) => {
            const [r, c] = [Math.floor(i / size), i % size];
            return (r > 0 && NORTH) | (c < size - 1 && EAST) | (r < size - 1 && SOUTH) | (c > 0 && WEST);
        }),
        slots: Array((size - 1) ** 2).fill(0),
    };
    for (const text of old) {
        const h = parseHedge(text);
        addHedge(pos, { ...h, by: -1 });
        addHedge(pos, { o: h.o, r: size - 2 - h.r, c: size - 2 - h.c, by: -1 });
    }
    return pos;
}

function clonePosition(pos) {
    return {
        ...pos, at: pos.at.slice(), left: pos.left.slice(), hedges: pos.hedges.slice(),
        open: pos.open.slice(), slots: pos.slots.slice(),
    };
}

// ---------------------------------------------------------------------------
// Hedges
// ---------------------------------------------------------------------------

/** Closes the four ways a hedge stands across, or opens them if it is being removed. */
function flipWays({ size, open, slots }, { r, c, o }) {
    const i = r * size + c;
    if (o === 'h') {
        open[i] ^= SOUTH;
        open[i + 1] ^= SOUTH;
        open[i + size] ^= NORTH;
        open[i + size + 1] ^= NORTH;
    } else {
        open[i] ^= EAST;
        open[i + size] ^= EAST;
        open[i + 1] ^= WEST;
        open[i + size + 1] ^= WEST;
    }
    slots[r * (size - 1) + c] ^= 1;
}

function addHedge(pos, hedge) {
    pos.hedges.push(hedge);
    flipWays(pos, hedge);
}

function removeLastHedge(pos) {
    flipWays(pos, pos.hedges.pop());
}

/** Whether a hedge lies inside the field without crossing or overlapping another. */
function fits(pos, { r, c, o }) {
    const { size, open } = pos;
    if ((o !== 'h' && o !== 'v') || !(r >= 0 && c >= 0 && r < size - 1 && c < size - 1)) return false;
    if (pos.slots[r * (size - 1) + c]) return false;
    const i = r * size + c;
    return o === 'h'
        ? Boolean(open[i] & open[i + 1] & SOUTH)
        : Boolean(open[i] & open[i + size] & EAST);
}

/** Whether the side to move may plant this: it fits, there is one left, and nobody is shut in. */
function canPlant(pos, hedge) {
    if (pos.left[pos.turn] <= 0 || !fits(pos, hedge)) return false;
    addHedge(pos, hedge);
    const ok = distance(pos, YOU) >= 0 && distance(pos, THEM) >= 0;
    removeLastHedge(pos);
    return ok;
}

// ---------------------------------------------------------------------------
// Walking
// ---------------------------------------------------------------------------

function isBlocked(pos, r1, c1, r2, c2) {
    const way = WAYS.findIndex(([dr, dc]) => r1 + dr === r2 && c1 + dc === c2);
    return way < 0 || !(pos.open[cellIndex(pos, r1, c1)] & (1 << way));
}

/** The squares a traveller may walk to, passing over or round the other when face to face. */
function walksFor(pos, side) {
    const { size, open } = pos;
    const me = pos.at[side];
    const foe = pos.at[1 - side];
    const step = [-size, 1, size, -1];
    const out = [];
    for (let w = 0; w < 4; w++) {
        if (!(open[me] & (1 << w))) continue;
        const to = me + step[w];
        if (to !== foe) {
            out.push(to);
        } else if (open[foe] & (1 << w)) {
            out.push(foe + step[w]);
        } else {
            for (const turn of [(w + 1) % 4, (w + 3) % 4]) {
                if (open[foe] & (1 << turn)) out.push(foe + step[turn]);
            }
        }
    }
    return out;
}

const queue = new Int16Array(81);

/**
 * How many steps every square is from a side's home row, or -1. The other
 * traveller is left out of it: they can be passed, and will not stand still.
 */
function stepsHome(pos, side) {
    const { size, open } = pos;
    const steps = new Int16Array(size * size).fill(-1);
    const step = [-size, 1, size, -1];
    const first = goalRow(pos, side) * size;
    let end = 0;
    for (let c = 0; c < size; c++) {
        steps[first + c] = 0;
        queue[end++] = first + c;
    }
    for (let i = 0; i < end; i++) {
        const cell = queue[i];
        for (let w = 0; w < 4; w++) {
            const to = cell + step[w];
            if (open[cell] & (1 << w) && steps[to] < 0) {
                steps[to] = steps[cell] + 1;
                queue[end++] = to;
            }
        }
    }
    return steps;
}

/** Steps a side has left to walk, or -1 if it is shut in. */
const distance = (pos, side) => stepsHome(pos, side)[pos.at[side]];

/** Plays a move for the side to move. It must be allowed. */
function playMove(pos, move) {
    const side = pos.turn;
    if (move.walk === undefined) {
        addHedge(pos, { r: move.r, c: move.c, o: move.o, by: side });
        pos.left[side]--;
    } else {
        pos.at[side] = move.walk;
    }
    pos.turn = 1 - side;
}

// ---------------------------------------------------------------------------
// The computer
// ---------------------------------------------------------------------------

const WON = 10000;

/**
 * How good a position is for the side to move, where a step is worth 10. A hedge
 * in hand is worth more than a step: in simulated games, weights that spent them
 * freely lost most games to weights that saved them.
 */
function weigh(pos, mine, theirs) {
    const me = pos.turn;
    if (!pos.left[0] && !pos.left[1]) { // nothing left but the walk
        return mine <= theirs ? WON / 2 - mine : theirs - WON / 2;
    }
    return 10 * (theirs - mine) + 5 + 14 * (pos.left[me] - pos.left[1 - me]);
}

/** The hedges worth looking at: those across the other side's shortest way home. */
function hedgesAcross(pos, steps) {
    const { size, open } = pos;
    const step = [-size, 1, size, -1];
    const out = [];
    const add = (r, c, o) => {
        const h = { r, c, o };
        if (fits(pos, h) && !out.some((x) => x.r === r && x.c === c && x.o === o)) out.push(h);
    };
    let cell = pos.at[1 - pos.turn];
    while (steps[cell] > 0) {
        const way = step.findIndex((d, w) => open[cell] & (1 << w) && steps[cell + d] === steps[cell] - 1);
        const to = cell + step[way];
        const [r, c] = cellPlace(pos, Math.min(cell, to));
        if (way % 2) { add(r, c, 'v'); add(r - 1, c, 'v'); } else { add(r, c, 'h'); add(r, c - 1, 'h'); }
        cell = to;
    }
    return out;
}

/** Every move worth looking at, likeliest first. */
function movesWorthTrying(pos, mySteps, theirSteps) {
    const walks = walksFor(pos, pos.turn).sort((a, b) => mySteps[a] - mySteps[b]).map((walk) => ({ walk }));
    return pos.left[pos.turn] ? walks.concat(hedgesAcross(pos, theirSteps)) : walks;
}

/** Negamax with alpha-beta. Returns null once more than `budget.nodes` positions have been looked at. */
function search(pos, depth, alpha, beta, budget) {
    if (--budget.nodes < 0) return null;
    const me = pos.turn;
    if (isHome(pos, 1 - me)) return -WON - depth; // sooner is worse
    const mySteps = stepsHome(pos, me);
    const theirSteps = stepsHome(pos, 1 - me);
    if (!depth) return weigh(pos, mySteps[pos.at[me]], theirSteps[pos.at[1 - me]]);
    let best = -Infinity;
    for (const move of movesWorthTrying(pos, mySteps, theirSteps)) {
        const score = scoreMove(pos, move, depth, alpha, beta, budget);
        if (score === null) return null;
        if (score > best) best = score;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
    }
    return best;
}

/** What a move is worth to the side making it, or -Infinity if it would shut somebody in. */
function scoreMove(pos, move, depth, alpha, beta, budget) {
    const me = pos.turn;
    const from = pos.at[me];
    const isHedge = move.walk === undefined;
    playMove(pos, move);
    let score = -Infinity;
    if (!isHedge || (distance(pos, YOU) >= 0 && distance(pos, THEM) >= 0)) {
        const reply = search(pos, depth - 1, -beta, -alpha, budget);
        score = reply === null ? null : -reply;
    }
    if (isHedge) {
        removeLastHedge(pos);
        pos.left[me]++;
    }
    pos.at[me] = from;
    pos.turn = me;
    return score;
}

/**
 * The computer's move. It looks one move further ahead each time until it has
 * seen `nodes` positions, so it is as strong on a slow phone as on a fast
 * computer. `slip` is the share of its turns on which it only walks.
 */
function bestMove(pos, { nodes, slip }, random) {
    const mySteps = stepsHome(pos, pos.turn);
    const moves = movesWorthTrying(pos, mySteps, stepsHome(pos, 1 - pos.turn));
    if (random() < slip) return moves[0];

    // Moves of equal worth are tried in a different order each time, so games differ.
    const order = moves.map((move) => ({ move, worth: 0, tie: random() }));
    let best = moves[0];
    for (let depth = 1; depth <= 12; depth++) {
        const budget = { nodes: depth === 1 ? Infinity : nodes };
        let alpha = -Infinity;
        let found = null;
        for (const entry of order) {
            const score = scoreMove(pos, entry.move, depth, alpha, Infinity, budget);
            if (score === null) return best;
            entry.worth = score;
            if (score > alpha) { alpha = score; found = entry.move; }
        }
        best = found;
        nodes = budget.nodes === Infinity ? nodes : budget.nodes;
        if (Math.abs(alpha) >= WON) return best;
        order.sort((a, b) => b.worth - a.worth || a.tie - b.tie);
    }
    return best;
}
