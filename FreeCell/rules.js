// FreeCell: the cards, the rules and the search for a way to win. Nothing here
// touches the page or changes what it is given.
//
// A card is a number from 0 to 51: rank * 4 + suit, with the ace as rank 0 here and
// the suits in the order clubs, diamonds, hearts, spades. A position is
//   { cols: 8 lists of cards, cells: 4 cards or nulls, home: cards home in each suit }
// A move is [from, to, count]. Places 0 to 7 are the columns, 8 to 11 the free cells
// and 12 is home, whichever the suit.

const COLUMNS = 8;
const CELLS = 4;
const HOME = COLUMNS + CELLS;

const rankOf = (card) => (card >> 2) + 1;
const suitOf = (card) => card & 3;
const isRed = (card) => suitOf(card) === 1 || suitOf(card) === 2;

const isColumn = (place) => place >= 0 && place < COLUMNS;
const isCell = (place) => place >= COLUMNS && place < HOME;

/** The opening position of a numbered game, by Microsoft's well known shuffle. */
function dealCards(number) {
    let seed = number >>> 0;
    const pack = Array.from({ length: 52 }, (_, card) => card);
    const cols = Array.from({ length: COLUMNS }, () => []);
    for (let i = 0; i < 52; i++) {
        seed = (Math.imul(seed, 214013) + 2531011) >>> 0;
        const pick = ((seed >>> 16) & 0x7fff) % pack.length;
        cols[i % COLUMNS].push(pack[pick]);
        pack[pick] = pack[pack.length - 1];
        pack.pop();
    }
    return { cols, cells: Array(CELLS).fill(null), home: [0, 0, 0, 0] };
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** One rank lower and the other colour: may `card` lie on `under`? */
const goesOn = (card, under) => rankOf(card) === rankOf(under) - 1 && isRed(card) !== isRed(under);

const goesHome = (at, card) => at.home[suitOf(card)] === rankOf(card) - 1;

const emptyCells = (at) => at.cells.filter((card) => card === null).length;

/** How many cards at the foot of a column are in order, and so can move together. */
function runLength(col) {
    let n = Math.min(1, col.length);
    while (n && n < col.length && goesOn(col[col.length - n], col[col.length - n - 1])) n++;
    return n;
}

/** The most cards that can go to a column at once, by way of the empty cells and columns. */
function mostAtOnce(at, to) {
    const spare = at.cols.filter((col, i) => !col.length && i !== to).length;
    return (emptyCells(at) + 1) * 2 ** spare;
}

/** The cards a move would lift, the highest first, or null if they cannot be lifted. */
function lifted(at, from, count = 1) {
    if (isCell(from)) return count === 1 && at.cells[from - COLUMNS] !== null ? [at.cells[from - COLUMNS]] : null;
    if (!isColumn(from) || !(count >= 1) || count > runLength(at.cols[from])) return null;
    return at.cols[from].slice(-count);
}

/** Why a move is against the rules: 'lift', 'fit' or 'room'. Null if it is allowed. */
function fault(at, [from, to, count = 1]) {
    const cards = lifted(at, from, count);
    if (!cards || from === to) return 'lift';
    if (to === HOME) return count === 1 && goesHome(at, cards[0]) ? null : 'fit';
    if (isCell(to)) return count === 1 && at.cells[to - COLUMNS] === null ? null : 'room';
    if (!isColumn(to)) return 'fit';
    const col = at.cols[to];
    if (col.length && !goesOn(cards[0], col[col.length - 1])) return 'fit';
    return count <= mostAtOnce(at, to) ? null : 'room';
}

/** The position after a move, or null if the move is against the rules. */
function play(at, move) {
    if (fault(at, move)) return null;
    const [from, to, count = 1] = move;
    const cards = lifted(at, from, count);
    const next = { cols: at.cols.slice(), cells: at.cells.slice(), home: at.home.slice() };
    if (isCell(from)) next.cells[from - COLUMNS] = null;
    else next.cols[from] = at.cols[from].slice(0, -count);
    if (to === HOME) next.home[suitOf(cards[0])]++;
    else if (isCell(to)) [next.cells[to - COLUMNS]] = cards;
    else next.cols[to] = next.cols[to].concat(cards);
    return next;
}

const cardsHome = (at) => at.home.reduce((sum, n) => sum + n, 0);
const isWon = (at) => cardsHome(at) === 52;

/** Every place with a card that can be picked up. */
function fullPlaces(at) {
    const places = [];
    for (let i = 0; i < COLUMNS; i++) if (at.cols[i].length) places.push(i);
    for (let i = 0; i < CELLS; i++) if (at.cells[i] !== null) places.push(COLUMNS + i);
    return places;
}

/**
 * A move that sends home a card nothing else can need: both cards of the other colour
 * that could lie on it are home already. Aces and twos are never needed. Null if none.
 */
function safeMove(at) {
    for (const from of fullPlaces(at)) {
        const [card] = lifted(at, from);
        const others = isRed(card) ? [0, 3] : [1, 2];
        const needed = rankOf(card) > 2 && others.some((suit) => at.home[suit] < rankOf(card) - 1);
        if (goesHome(at, card) && !needed) return [from, HOME, 1];
    }
    return null;
}

/** Every move worth making. Of places that are all alike only the first is given. */
function movesFrom(at) {
    const moves = [];
    const cell = at.cells.indexOf(null);
    const gap = at.cols.findIndex((col) => !col.length);
    for (const from of fullPlaces(at)) {
        const longest = isColumn(from) ? runLength(at.cols[from]) : 1;
        if (goesHome(at, lifted(at, from)[0])) moves.push([from, HOME, 1]);
        for (let to = 0; to < COLUMNS; to++) {
            const under = at.cols[to][at.cols[to].length - 1];
            if (to === from || under === undefined) continue;
            // Only one card of the run can fit, so its rank gives the count.
            const count = rankOf(under) - rankOf(lifted(at, from)[0]);
            if (count >= 1 && count <= longest && !fault(at, [from, to, count])) moves.push([from, to, count]);
        }
        if (gap >= 0) {
            const most = Math.min(longest, mostAtOnce(at, gap));
            const whole = isColumn(from) ? at.cols[from].length : 0;
            // A whole column moved to an empty one changes nothing.
            for (let count = 1; count <= most; count++) if (count !== whole) moves.push([from, gap, count]);
        }
        if (cell >= 0 && isColumn(from)) moves.push([from, COLUMNS + cell, 1]);
    }
    return moves;
}

const isStuck = (at) => !isWon(at) && !movesFrom(at).length;

// ---------------------------------------------------------------------------
// The way to win
// ---------------------------------------------------------------------------

/** The same for positions that differ only in the order of the columns or the cells. */
function keyOf(at) {
    const cols = at.cols.map((col) => String.fromCharCode(...col.map((card) => card + 40))).sort().join(' ');
    return `${cols}|${at.cells.map((card) => (card === null ? 99 : card)).sort((a, b) => a - b)}`;
}

/** How far a position looks from won. A guess, used only to choose what to try first. */
function distance(at) {
    let far = 4 * (52 - cardsHome(at));
    for (const col of at.cols) {
        let lowest = 99;
        for (let i = 0; i < col.length; i++) {
            if (lowest < rankOf(col[i])) far += 2; // it lies on a card that must go home first
            lowest = Math.min(lowest, rankOf(col[i]));
            if (i && !goesOn(col[i], col[i - 1])) far += 1;
        }
        if (!col.length) far -= 3;
        // What lies on the next card wanted home has to be moved off it.
        const next = col.findIndex((card) => goesHome(at, card));
        if (next >= 0) far += 2 * (col.length - 1 - next);
    }
    return far + 2 * (CELLS - emptyCells(at));
}

/**
 * A list of moves that wins from here. False if there is certainly none, and null if
 * none was found within `limit` positions.
 */
function findWay(start, limit = Infinity) {
    const buckets = []; // the positions to look at, in lists by how far they look
    let nearest = 0;
    const seen = new Set();
    const add = (node) => {
        const key = keyOf(node.at);
        if (seen.has(key)) return;
        seen.add(key);
        const far = Math.max(0, distance(node.at) + (node.depth >> 2));
        (buckets[far] = buckets[far] || []).push(node);
        nearest = Math.min(nearest, far);
    };
    add({ at: start, move: null, from: null, depth: 0 });
    for (let looked = 0; ; looked++) {
        while (nearest < buckets.length && !(buckets[nearest] && buckets[nearest].length)) nearest++;
        if (nearest >= buckets.length) return false;
        if (looked >= limit) return null;
        const node = buckets[nearest].pop();
        if (isWon(node.at)) {
            const way = [];
            for (let n = node; n.move; n = n.from) way.unshift(n.move);
            return way;
        }
        const safe = safeMove(node.at);
        for (const move of safe ? [safe] : movesFrom(node.at)) {
            add({ at: play(node.at, move), move, from: node, depth: node.depth + 1 });
        }
    }
}
