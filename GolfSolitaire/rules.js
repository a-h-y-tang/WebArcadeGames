// Golf Solitaire: the rules. Nothing here touches the page.
//
// A card is a number from 0 to 51: its suit is card % 4, and its rank, 1 for an ace
// up to 13 for a king, is floor(card / 4) + 1.
//
// A position is { cols, stock, top, under, run, points }: the seven columns with the card
// that can be played last, the stock with the next card to flip last, the card on the
// foundation and the one under it, how many cards have been played since the last flip,
// and what every card played so far has paid.

const COLUMNS = 7;
const DEPTH = 5;
const TABLEAU = COLUMNS * DEPTH;
const FLIP = COLUMNS; // a move is the number of a column, or this

const RUN_PAY = 10; // for the first card of a run, twice this for the second, and so on

const rankOf = (card) => Math.floor(card / 4) + 1;
const suitOf = (card) => card % 4;
const isRed = (card) => suitOf(card) === 1 || suitOf(card) === 2;

/** Whether one card goes on another: one rank apart, and an ace does not meet a king. */
const goesOn = (card, top) => Math.abs(rankOf(card) - rankOf(top)) === 1;

/** Numbers from 0 to 1 that are always the same for the same seed (mulberry32). */
function randomFrom(seed) {
    let a = seed;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** The deal with this number. */
function dealCards(number) {
    const random = randomFrom(number);
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const cols = Array.from({ length: COLUMNS }, () => deck.splice(0, DEPTH));
    const top = deck.pop();
    return { cols, stock: deck, top, under: null, run: 0, points: 0 };
}

const cardsLeft = (at) => at.cols.reduce((sum, col) => sum + col.length, 0);
const canPlay = (at, i) => at.cols[i].length > 0 && goesOn(at.cols[i].at(-1), at.top);
const isStuck = (at) => cardsLeft(at) > 0 && !at.stock.length && !at.cols.some((_, i) => canPlay(at, i));

/** The position after a move, or null if the move is against the rules. */
function play(at, move) {
    if (move === FLIP) {
        if (!at.stock.length) return null;
        return { ...at, stock: at.stock.slice(0, -1), top: at.stock.at(-1), under: at.top, run: 0 };
    }
    if (!at.cols[move] || !canPlay(at, move)) return null;
    const cols = at.cols.map((col, i) => (i === move ? col.slice(0, -1) : col));
    const run = at.run + 1;
    return { cols, stock: at.stock, top: at.cols[move].at(-1), under: at.top, run, points: at.points + RUN_PAY * run };
}

/**
 * Moves that clear every column, or null if nothing can. It tries every way, and leaves
 * out positions it has met before: how much of each column and of the stock is left, and
 * the rank on the foundation, are all that matter. They make a number under 67 million,
 * so one bit for each is quicker to look up than a Set.
 */
function findWay(start) {
    const ranks = start.cols.map((col) => col.map(rankOf));
    const stock = start.stock.map(rankOf);
    const left = ranks.map((col) => col.length);
    const ofStock = 14;                      // ranks run from 1 to 13
    const ofFirst = ofStock * (stock.length + 1);
    const ofColumn = left.map((_, i) => ofFirst * (DEPTH + 1) ** i);
    const met = new Uint8Array(Math.ceil((ofFirst * (DEPTH + 1) ** COLUMNS) / 8));
    const way = [];

    // `place` is the number of this position, less the rank on the foundation.
    const search = (top, flips, cards, place) => {
        if (!cards) return true;
        const key = place + top;
        if (met[key >> 3] & (1 << (key & 7))) return false;
        met[key >> 3] |= 1 << (key & 7);
        for (let i = 0; i < COLUMNS; i++) {
            if (!left[i]) continue;
            const rank = ranks[i][left[i] - 1];
            if (rank - top !== 1 && top - rank !== 1) continue;
            left[i]--;
            way.push(i);
            if (search(rank, flips, cards - 1, place - ofColumn[i])) return true;
            way.pop();
            left[i]++;
        }
        if (!flips) return false;
        way.push(FLIP);
        if (search(stock[flips - 1], flips - 1, cards, place - ofStock)) return true;
        way.pop();
        return false;
    };
    const place = left.reduce((sum, n, i) => sum + n * ofColumn[i], stock.length * ofStock);
    return search(rankOf(start.top), stock.length, cardsLeft(start), place) ? way : null;
}
