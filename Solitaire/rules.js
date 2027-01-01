// Klondike: the cards and the rules. Nothing here touches the page or changes what it is
// given.
//
// A card is a number from 0 to 51: rank * 4 + suit, with the ace as rank 0 here and the
// suits in the order spades, hearts, diamonds, clubs. A position is
//   cols   7 lists of cards, the lowest in the pile first
//   down   how many cards of each column are still face down
//   stock  the cards to turn, the next one last
//   waste  the cards turned, the one in view last
//   home   how many cards of each suit are home
// A move is [from, to, count]. Places 0 to 6 are the columns, then come the waste, the
// stock and the homes of the four suits. [STOCK, WASTE, 1] turns a card, or turns the
// waste back over when the stock is empty.

const COLUMNS = 7;
const WASTE = COLUMNS;
const STOCK = COLUMNS + 1;
const HOME = COLUMNS + 2; // the first of four, one a suit
const PLACES = HOME + 4;
const TURN = [STOCK, WASTE, 1];

const rankOf = (card) => (card >> 2) + 1;
const suitOf = (card) => card & 3;
const isRed = (card) => suitOf(card) === 1 || suitOf(card) === 2;
const homeOf = (card) => HOME + suitOf(card);

const isColumn = (place) => place >= 0 && place < COLUMNS;
const isHome = (place) => place >= HOME && place < PLACES;

/** The opening position of a numbered game. The numbers mean the same as they always have. */
function dealCards(number) {
    let seed = number >>> 0;
    const random = () => { // mulberry32
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pack = [];
    for (let suit = 0; suit < 4; suit++) for (let rank = 0; rank < 13; rank++) pack.push(rank * 4 + suit);
    for (let i = pack.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pack[i], pack[j]] = [pack[j], pack[i]];
    }
    const cols = Array.from({ length: COLUMNS }, (_, i) => Array.from({ length: i + 1 }, () => pack.pop()));
    return { cols, down: cols.map((col) => col.length - 1), stock: pack, waste: [], home: [0, 0, 0, 0] };
}

/** One rank lower and the other colour: may `card` lie on `under`? */
const goesOn = (card, under) => rankOf(card) === rankOf(under) - 1 && isRed(card) !== isRed(under);

const goesHome = (at, card) => at.home[suitOf(card)] === rankOf(card) - 1;

/** May a card, with any lying on it, be put in a column? Only a king may start an empty one. */
function fitsColumn(at, card, to) {
    const col = at.cols[to];
    return col.length ? goesOn(card, col[col.length - 1]) : rankOf(card) === 13;
}

/** The cards a move would lift, the highest first, or null if they cannot be lifted. */
function lifted(at, from, count = 1) {
    if (isColumn(from)) return count >= 1 && count <= at.cols[from].length - at.down[from] ? at.cols[from].slice(-count) : null;
    if (count !== 1) return null;
    if (from === WASTE) return at.waste.length ? at.waste.slice(-1) : null;
    if (isHome(from) && at.home[from - HOME]) return [(at.home[from - HOME] - 1) * 4 + from - HOME];
    return null;
}

/** Whether the rules allow a move. */
function allowed(at, [from, to, count = 1]) {
    if (from === STOCK) return to === WASTE && count === 1 && at.stock.length + at.waste.length > 0;
    const cards = lifted(at, from, count);
    if (!cards || from === to) return false;
    if (isHome(to)) return count === 1 && to === homeOf(cards[0]) && goesHome(at, cards[0]);
    return isColumn(to) && fitsColumn(at, cards[0], to);
}

/** The position after a move, or null if the move is against the rules. */
function play(at, move) {
    if (!allowed(at, move)) return null;
    const [from, to, count = 1] = move;
    if (from === STOCK) {
        return at.stock.length
            ? { ...at, stock: at.stock.slice(0, -1), waste: at.waste.concat(at.stock[at.stock.length - 1]) }
            : { ...at, stock: at.waste.slice().reverse(), waste: [] };
    }
    const cards = lifted(at, from, count);
    const next = { ...at, cols: at.cols.slice(), down: at.down.slice(), home: at.home.slice() };
    if (from === WASTE) next.waste = at.waste.slice(0, -1);
    else if (isHome(from)) next.home[from - HOME]--;
    else {
        next.cols[from] = at.cols[from].slice(0, -count);
        // A card that is uncovered is turned face up.
        next.down[from] = Math.min(at.down[from], Math.max(0, next.cols[from].length - 1));
    }
    if (isHome(to)) next.home[to - HOME]++;
    else next.cols[to] = next.cols[to].concat(cards);
    return next;
}

const cardsHome = (at) => at.home.reduce((sum, n) => sum + n, 0);
const isWon = (at) => cardsHome(at) === 52;
const isOpen = (at) => at.down.every((n) => n === 0);

/**
 * Whether a card can go home and nothing can need it there. Both cards that could lie on
 * it must be home, and so must all that might want one of those back to lie on.
 */
function isSafeHome(at, card) {
    if (!goesHome(at, card)) return false;
    const rank = rankOf(card);
    return rank <= 2 || at.home.every((n, suit) => n >= rank - (isRed(suit) === isRed(card) ? 3 : 1));
}

/** The next move that Auto makes: a safe card home or, with every card face up, any step to the win. */
function autoMove(at) {
    if (isWon(at)) return null;
    const open = isOpen(at);
    for (let from = 0; from <= WASTE; from++) {
        const cards = lifted(at, from);
        if (cards && (open ? goesHome(at, cards[0]) : isSafeHome(at, cards[0]))) return [from, homeOf(cards[0]), 1];
    }
    return open ? TURN : null;
}
