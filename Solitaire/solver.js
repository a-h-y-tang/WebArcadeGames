// Klondike: the search for a way to win. It knows what the face-down cards are.
//
// The stock can be gone through as often as the player likes, so any card in the stock or
// the waste can be had at any time. The search therefore keeps no order for them: they are
// simply the cards that are neither in a column nor home. The turns are put in afterwards.

/** The same for positions that differ only in the order of the columns. */
const keyOf = (node) => node.cols
    .map((col, i) => String.fromCharCode(node.down[i] + 1, ...col.map((card) => card + 40)))
    .sort().join(' ') + String.fromCharCode(...node.home);

// Two ways to guess how far a position is from won: what each card not yet home counts,
// each not yet played, each still face down, each lying on a lower one of its own suit, and
// each empty column. Some games give way to one and some to the other.
const PLAIN_GUESS = { away: 4, rest: 0, down: 7, buried: 2, gap: 2 };
const STOCK_GUESS = { away: 4, rest: 4, down: 12, buried: 4, gap: 0 };

function distance(node, guess) {
    let far = guess.away * (52 - cardsHome(node)) + guess.rest * node.rest.length;
    for (let c = 0; c < COLUMNS; c++) {
        const col = node.cols[c];
        if (!col.length) far -= guess.gap;
        far += guess.down * node.down[c];
        for (let i = 0; i < node.down[c]; i++) {
            for (let j = i + 1; j < col.length; j++) {
                if (suitOf(col[j]) === suitOf(col[i]) && col[j] > col[i]) far += guess.buried;
            }
        }
    }
    return far;
}

/** Every step worth trying: [card, from, to, count], where from is WASTE for any card not yet played. */
function stepsFrom(node) {
    const steps = [];
    const gap = node.cols.findIndex((col) => !col.length);
    const tops = node.cols.map((col) => col[col.length - 1]);
    const lay = (card, from) => {
        for (let to = 0; to < COLUMNS; to++) {
            if (tops[to] !== undefined && goesOn(card, tops[to])) steps.push([card, from, to, 1]);
        }
        // Empty columns are all alike.
        if (gap >= 0 && rankOf(card) === 13) steps.push([card, from, gap, 1]);
    };
    for (let from = 0; from < COLUMNS; from++) {
        const col = node.cols[from];
        if (!col.length) continue;
        if (goesHome(node, tops[from])) steps.push([tops[from], from, homeOf(tops[from]), 1]);
        for (let i = node.down[from]; i < col.length; i++) {
            const count = col.length - i;
            for (let to = 0; to < COLUMNS; to++) {
                if (to !== from && tops[to] !== undefined && goesOn(col[i], tops[to])) steps.push([col[i], from, to, count]);
            }
            // A whole column moved to an empty one changes nothing.
            if (gap >= 0 && i > 0 && rankOf(col[i]) === 13) steps.push([col[i], from, gap, count]);
        }
    }
    for (const card of node.rest) {
        if (goesHome(node, card)) steps.push([card, WASTE, homeOf(card), 1]);
        lay(card, WASTE);
    }
    for (let suit = 0; suit < 4; suit++) {
        // An ace is of no use in a column.
        if (node.home[suit] > 1) lay((node.home[suit] - 1) * 4 + suit, HOME + suit);
    }
    return steps;
}

function takeStep(node, [card, from, to, count]) {
    const next = { ...node, cols: node.cols.slice(), down: node.down.slice(), home: node.home.slice() };
    let cards = [card];
    if (from === WASTE) next.rest = node.rest.filter((other) => other !== card);
    else if (isHome(from)) next.home[from - HOME]--;
    else {
        cards = node.cols[from].slice(-count);
        next.cols[from] = node.cols[from].slice(0, -count);
        next.down[from] = Math.min(node.down[from], Math.max(0, next.cols[from].length - 1));
    }
    if (isHome(to)) next.home[to - HOME]++;
    else next.cols[to] = node.cols[to].concat(cards);
    return next;
}

/** A step that can do no harm, and so need not be weighed against others. */
function safeStep(node) {
    for (let from = 0; from < COLUMNS; from++) {
        const col = node.cols[from];
        if (col.length && isSafeHome(node, col[col.length - 1])) return [col[col.length - 1], from, homeOf(col[col.length - 1]), 1];
    }
    const card = node.rest.find((c) => isSafeHome(node, c));
    return card === undefined ? null : [card, WASTE, homeOf(card), 1];
}

/** The moves that make these steps from a position, with every turn of the stock put in. */
function asMoves(start, steps) {
    const moves = [];
    let at = start;
    const make = (move) => { moves.push(move); at = play(at, move); };
    for (const [card, from, to, count] of steps) {
        while (from === WASTE && at.waste[at.waste.length - 1] !== card) make(TURN);
        make([from, to, count]);
    }
    while (!isWon(at)) make(autoMove(at));
    return moves;
}

const DEPTH = 200; // steps looked ahead; the longest win seen took about half as many

/**
 * Looks ahead one step at a time, keeping only the `width` positions that look best after
 * each. Returns the steps to a win, false if there is certainly none, or null if there may
 * be one. With `strict` it gives up as soon as it would have to leave a position out.
 */
function search(start, width, guess, strict = false) {
    const { cols, down, home, stock, waste } = start;
    let layer = [{ cols, down, home, rest: [...stock, ...waste], step: null, before: null }];
    const seen = new Set(layer.map(keyOf));
    let whole = true; // nothing has been left out
    for (let depth = 0; layer.length && depth < DEPTH; depth++) {
        const next = [];
        for (const node of layer) {
            if (isOpen(node)) { // with every card face up the rest plays itself
                const steps = [];
                for (let n = node; n.step; n = n.before) steps.unshift(n.step);
                return steps;
            }
            const safe = safeStep(node);
            for (const step of safe ? [safe] : stepsFrom(node)) {
                const reached = takeStep(node, step);
                const key = keyOf(reached);
                if (seen.has(key)) continue;
                seen.add(key);
                next.push({ ...reached, step, before: node, far: distance(reached, guess) });
            }
        }
        if (next.length > width) {
            if (strict) return null;
            whole = false;
            next.sort((a, b) => a.far - b.far);
            next.length = width;
        }
        layer = next;
    }
    return whole && !layer.length ? false : null;
}

const QUICK_SEARCH = [[30, PLAIN_GUESS], [30, STOCK_GUESS]];
const FULL_SEARCH = [...QUICK_SEARCH, [200, PLAIN_GUESS], [200, STOCK_GUESS]];

/** A list of moves that wins from here, false if there is certainly none, or null if none was found. */
function findWay(start, searches = FULL_SEARCH) {
    for (const [width, guess] of searches) {
        const steps = search(start, width, guess);
        if (steps) return asMoves(start, steps);
        if (steps === false) return false;
    }
    return null;
}

/** Whether the game is certainly lost, if that can be told at a glance. */
const isLost = (at) => search(at, 30, PLAIN_GUESS, true) === false;
