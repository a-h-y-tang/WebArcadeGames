// Nine Men's Morris: the boards, the rules and the computer. Nothing here
// touches the page.
//
// Sets of points are also kept as bits in a number (point 3 is 1 << 3), which
// makes the computer's search quick.

const EMPTY = 0, WHITE = 1, BLACK = 2;
const QUIET_LIMIT = 50; // turns without a mill before a game is drawn

const other = (side) => 3 - side;
const bitsOf = (list) => list.reduce((bits, i) => bits | (1 << i), 0);

function countBits(bits) {
    let n = 0;
    for (; bits; bits &= bits - 1) n++;
    return n;
}

/** The lowest point in a set. */
const firstBit = (bits) => 31 - Math.clz32(bits & -bits);

/**
 * Builds a board of nested squares. Points are numbered in reading order on a
 * grid `span` steps wide. `lines` are what is drawn, `near` the points next to
 * each point, and `mills` the lines three points long.
 */
function makeBoard({ label, squares, men, flies, corners = false }) {
    const span = squares * 2;
    const points = [];
    for (let y = 0; y <= span; y++) {
        for (let x = 0; x <= span; x++) {
            const dx = Math.abs(x - squares), dy = Math.abs(y - squares);
            if ((dx || dy) && (dx === dy || !dx || !dy)) points.push([x, y]);
        }
    }
    const at = (x, y) => points.findIndex((p) => p[0] === x && p[1] === y);

    const lines = [];
    for (let k = 0; k < squares; k++) {
        const far = span - k;
        const [a, b, c] = [k, squares, far];
        lines.push([at(a, k), at(b, k), at(c, k)], [at(a, far), at(b, far), at(c, far)]);
        lines.push([at(k, a), at(k, b), at(k, c)], [at(far, a), at(far, b), at(far, c)]);
    }
    const spokes = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    if (corners) spokes.push([-1, -1], [1, -1], [-1, 1], [1, 1]);
    for (const [dx, dy] of spokes) {
        lines.push(Array.from({ length: squares }, (_, k) => at(squares + dx * (squares - k), squares + dy * (squares - k))));
    }

    const near = points.map(() => []);
    for (const line of lines) {
        for (let k = 1; k < line.length; k++) {
            near[line[k - 1]].push(line[k]);
            near[line[k]].push(line[k - 1]);
        }
    }
    near.forEach((list) => list.sort((a, b) => a - b));

    const mills = lines.filter((line) => line.length === 3);
    return {
        label, span, men, flies, points, lines, near, mills,
        all: bitsOf([...points.keys()]),
        nearBits: near.map(bitsOf),
        millBits: mills.map(bitsOf),
        millsAt: points.map((_, i) => mills.filter((m) => m.includes(i)).map(bitsOf)),
    };
}

const BOARDS = {
    six: makeBoard({ label: 'six men’s morris', squares: 2, men: 6, flies: false }),
    nine: makeBoard({ label: 'nine men’s morris', squares: 3, men: 9, flies: true }),
    twelve: makeBoard({ label: 'twelve men’s morris', squares: 3, men: 12, flies: true, corners: true }),
};

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
// A position is { cells, hand, turn, trail }: what is on each point, the stones
// each side has still to place (by side), whose turn it is, and a key for every
// position since the last stone was placed or taken, for spotting a draw.
//
// A turn is { from, to, take }. `from` is -1 when placing, and `take` is -1
// when no mill is made.

function newPosition(board) {
    return { cells: board.points.map(() => EMPTY), hand: [0, board.men, board.men], turn: WHITE, trail: [] };
}

const bitsHeld = (cells, side) => cells.reduce((bits, v, i) => (v === side ? bits | (1 << i) : bits), 0);
const stonesLeft = (pos, side) => pos.hand[side] + pos.cells.filter((v) => v === side).length;

const mayFly = (board, held, hand) => board.flies && !hand && countBits(held) === 3;

/** 'placing', 'moving' or 'flying'. */
function phaseOf(board, pos, side) {
    if (pos.hand[side]) return 'placing';
    return mayFly(board, bitsHeld(pos.cells, side), 0) ? 'flying' : 'moving';
}

const makesMill = (board, held, i) => board.millsAt[i].some((m) => (held & m) === m);

/** The stones that a mill may take: those outside a mill, or all if none is. */
function openTo(board, held) {
    let safe = 0;
    for (const m of board.millBits) if ((held & m) === m) safe |= m;
    return (held & ~safe) || held;
}

/** Calls each(from, to, take) for every turn the side holding `mine` may play. */
function eachTurn(board, mine, theirs, hand, each) {
    const empty = board.all & ~(mine | theirs);
    const open = openTo(board, theirs);
    const land = (from, targets) => {
        const rest = from < 0 ? mine : mine & ~(1 << from);
        for (let t = targets; t; t &= t - 1) {
            const to = firstBit(t);
            if (open && makesMill(board, rest | (1 << to), to)) {
                for (let o = open; o; o &= o - 1) each(from, to, firstBit(o));
            } else {
                each(from, to, -1);
            }
        }
    };
    if (hand) {
        land(-1, empty);
        return;
    }
    const fly = mayFly(board, mine, hand);
    for (let m = mine; m; m &= m - 1) {
        const from = firstBit(m);
        land(from, fly ? empty : empty & board.nearBits[from]);
    }
}

function turnsFor(board, pos) {
    const turns = [];
    eachTurn(board, bitsHeld(pos.cells, pos.turn), bitsHeld(pos.cells, other(pos.turn)), pos.hand[pos.turn],
        (from, to, take) => turns.push({ from, to, take }));
    return turns;
}

const keyOf = (cells, turn) => cells.join('') + turn;

/** The position after a turn, which must be a legal one. */
function playTurn(board, pos, { from, to, take }) {
    const cells = pos.cells.slice();
    const hand = pos.hand.slice();
    if (from < 0) hand[pos.turn]--; else cells[from] = EMPTY;
    cells[to] = pos.turn;
    if (take >= 0) cells[take] = EMPTY;
    const turn = other(pos.turn);
    const trail = from < 0 || take >= 0 ? [] : [...pos.trail, keyOf(cells, turn)];
    return { cells, hand, turn, trail };
}

/** Null while the game goes on, or { winner, why }, where winner 0 is a draw. */
function outcome(board, pos) {
    if (!pos.cells.includes(EMPTY)) return { winner: 0, why: 'full' };
    if (stonesLeft(pos, pos.turn) < 3) return { winner: other(pos.turn), why: 'few' };
    if (!turnsFor(board, pos).length) return { winner: other(pos.turn), why: 'stuck' };
    const now = pos.trail.at(-1);
    if (pos.trail.filter((key) => key === now).length >= 3) return { winner: 0, why: 'repeat' };
    if (pos.trail.length >= QUIET_LIMIT) return { winner: 0, why: 'quiet' };
    return null;
}

// ---------------------------------------------------------------------------
// The computer
// ---------------------------------------------------------------------------

const WIN = 100000;
const DEEPEST = 12;

/**
 * The computer's turn, or null if there is none. `skill` sets how well it plays:
 *   slip   the share of turns played without thinking
 *   nodes  how many positions it may look at
 * `random` returns 0 to 1, as Math.random does. `begun` is a { from, to }
 * already played, when only the stone to take is left to choose.
 */
function bestTurn(board, pos, { nodes, slip = 0 }, random = Math.random, begun = null) {
    const mine = bitsHeld(pos.cells, pos.turn), theirs = bitsHeld(pos.cells, other(pos.turn));
    const hand = pos.hand[pos.turn], theirHand = pos.hand[other(pos.turn)];
    let turns = turnsFor(board, pos);
    if (begun) turns = turns.filter((t) => t.from === begun.from && t.to === begun.to);
    if (!turns.length) return null;
    if (random() < slip) return turns[Math.floor(random() * turns.length)];

    // Shuffled, so that equal turns are not always settled the same way.
    const ranked = turns.map((turn) => ({ turn, luck: random(), again: comesBack(board, pos, turn) }))
        .sort((a, b) => a.luck - b.luck);
    // Look one turn further each time until the allowance is spent. A search cut
    // short is dropped, and the best turn so far goes first in the next.
    const budget = { left: nodes };
    let best = ranked[0];
    for (let depth = 1; depth <= DEEPEST; depth++) {
        if (depth === 1) budget.left += ranked.length; // always enough to see one turn ahead
        let alpha = -Infinity, found = null;
        for (const choice of ranked) {
            const { from, to, take } = choice.turn;
            let value = -search(board, take < 0 ? theirs : theirs & ~(1 << take), moved(mine, from, to),
                theirHand, from < 0 ? hand - 1 : hand, depth - 1, 1, -Infinity, -alpha, budget);
            if (budget.left < 0) break;
            if (choice.again) value = Math.min(value, 0); // on the way to a draw
            if (value > alpha) { alpha = value; found = choice; }
        }
        if (budget.left < 0) break;
        best = found;
        ranked.splice(ranked.indexOf(best), 1);
        ranked.unshift(best);
        if (Math.abs(alpha) > WIN / 2) break; // settled, one way or the other
    }
    return best.turn;
}

const moved = (held, from, to) => (from < 0 ? held : held & ~(1 << from)) | (1 << to);

/** Whether a turn leads to a position already seen since the last mill. */
function comesBack(board, pos, turn) {
    return pos.trail.length > 0 && pos.trail.includes(playTurn(board, pos, turn).trail.at(-1));
}

/** Alpha-beta search: what a position is worth to the side holding `mine`, who is to play. */
function search(board, mine, theirs, hand, theirHand, depth, ply, alpha, beta, budget) {
    if (--budget.left < 0) return 0; // the caller throws this search away
    if ((mine | theirs) === board.all) return 0;
    if (hand + countBits(mine) < 3) return ply - WIN;
    if (depth <= 0) return judge(board, mine, theirs, hand, theirHand);

    const mills = [], plain = [];
    eachTurn(board, mine, theirs, hand, (from, to, take) => (take < 0 ? plain : mills).push([from, to, take]));
    if (!mills.length && !plain.length) return ply - WIN;
    for (const list of [mills, plain]) {
        for (const [from, to, take] of list) {
            const value = -search(board, take < 0 ? theirs : theirs & ~(1 << take), moved(mine, from, to),
                theirHand, from < 0 ? hand - 1 : hand, depth - 1, ply + 1, -beta, -alpha, budget);
            if (value > alpha) alpha = value;
            if (alpha >= beta || budget.left < 0) return alpha;
        }
    }
    return alpha;
}

/** An unfinished position: stones first, then lines nearly made, then room to move. */
function judge(board, mine, theirs, hand, theirHand) {
    let value = 100 * (hand + countBits(mine) - theirHand - countBits(theirs));
    for (const m of board.millBits) {
        const a = countBits(mine & m), b = countBits(theirs & m);
        if (!b) value += [0, 1, 12, 10][a];
        else if (!a) value -= [0, 1, 12, 10][b];
    }
    return value + 3 * (room(board, mine, theirs) - room(board, theirs, mine));
}

/** How many empty points a side's stones are next to. */
function room(board, held, others) {
    let reach = 0;
    for (let h = held; h; h &= h - 1) reach |= board.nearBits[firstBit(h)];
    return countBits(reach & ~(held | others));
}
