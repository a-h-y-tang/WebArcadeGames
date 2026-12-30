// Tents of Abraham: the rules of the cards, and a search for a way to clear a camp.
// Nothing here touches the page or keeps anything between calls.
//
// A table is a deal as it was laid out, and never changes. A position is what has
// become of it: { left, dealt, top, run, points }. `left` has one bit for each card
// still on the tents, `dealt` is how many cards of the pack have been turned, `top`
// is the card face up beside it, `run` is how many cards have been taken since the
// last turn, and `points` is what the cards taken have paid.
//
// A move is a place on the tents, to take that card, or TURN, to turn the pack.

const TURN = -1;
const PAY = { card: 10, tent: 50, clear: 100, pack: 20, undo: 10, hint: 10, restart: 50 };

const rankOf = (id) => (id % 13) + 1; // Ace 1 to King 13

/** One above or one below. An Ace is next to a King as well as a 2. */
const isNext = (a, b) => [1, 12].includes(Math.abs(rankOf(a) - rankOf(b)));

function seeded(a) {
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffled(seed) {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    const random = seeded(seed);
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}

/**
 * Lays out a camp. `shape` has a # for each card, and its columns are half a card
 * wide, so a card lies under those one row down and one column to either side.
 */
function layOut(shape, packSize, seed) {
    const deck = shuffled(seed);
    const places = shape.flatMap((row, r) => [...row].flatMap((mark, c) => (mark === '#' ? [{ r, c }] : [])));
    const bitAt = (r, c) => {
        const i = places.findIndex((p) => p.r === r && p.c === c);
        return i < 0 ? 0 : 1 << i;
    };
    return {
        rows: shape.length,
        columns: (shape[0].length + 1) / 2,
        spots: places.map(({ r, c }, i) => ({
            r,
            c,
            id: deck[i],
            under: bitAt(r + 1, c - 1) | bitAt(r + 1, c + 1),
            peak: !bitAt(r - 1, c - 1) && !bitAt(r - 1, c + 1),
        })),
        first: deck[places.length],
        pack: deck.slice(places.length + 1, places.length + 1 + packSize),
    };
}

const opening = (table) => ({ left: 2 ** table.spots.length - 1, dealt: 0, top: table.first, run: 0, points: 0 });

const isOpen = (table, at, i) => {
    const spot = table.spots[i]; // none, if a damaged save asks
    return Boolean(spot && at.left & (1 << i)) && !(at.left & spot.under);
};

const canTake = (table, at, i) => isOpen(table, at, i) && isNext(at.top, table.spots[i].id);

const packLeft = (table, at) => table.pack.length - at.dealt;

/** What the next card taken will pay, leaving out the tent it may bring down. */
const nextPay = (at) => (at.run + 1) * PAY.card;

/** The position after a move, or null if the rules do not allow it. */
function play(table, at, move) {
    if (move === TURN) {
        return packLeft(table, at) > 0 ? { ...at, dealt: at.dealt + 1, top: table.pack[at.dealt], run: 0 } : null;
    }
    if (!Number.isInteger(move) || !canTake(table, at, move)) return null;
    const { id, peak } = table.spots[move];
    return {
        left: at.left & ~(1 << move),
        dealt: at.dealt,
        top: id,
        run: at.run + 1,
        points: at.points + nextPay(at) + (peak ? PAY.tent : 0),
    };
}

/** Every card that can be taken. */
const takes = (table, at) => table.spots.map((_, i) => i).filter((i) => canTake(table, at, i));

const isStuck = (table, at) => at.left !== 0 && !packLeft(table, at) && !takes(table, at).length;

/**
 * Looks for a way to clear the camp. Returns the moves, or null if there is none,
 * or undefined if it gave up after looking at `limit` positions.
 */
function findWay(table, from, limit = Infinity) {
    const seen = new Set();
    let looked = 0;
    const search = (at) => {
        if (!at.left) return [];
        const key = (at.left * 32 + at.dealt) * 16 + rankOf(at.top); // all that matters to what follows
        if (seen.has(key)) return null;
        seen.add(key);
        if (++looked > limit) return undefined;

        for (const move of [...takes(table, at), TURN]) {
            const next = play(table, at, move);
            const rest = next && search(next);
            if (rest) return [move, ...rest];
            if (rest === undefined) return undefined;
        }
        return null;
    };
    return search(from);
}
