// Unto the Hills: the rules of the cards, and a search for a way to the top.
// Nothing here touches the page or keeps anything between calls.
//
// A table is a deal as it was laid out, and never changes. A position is what has
// become of it: { hill, pack, dealt, turn }, where `hill` and `pack` have one bit
// for each card still there, `dealt` is how far through the pack we are, and
// `turn` counts the times through it, from 1.
//
// A move is a list of cards: [] turns the pack, [a] takes a King, [a, b] takes a
// pair. A card is its place on the hill, or WASTE for the card face up beside it.

const PACK = 24;
const WASTE = -1;
const TARGET = 13;

const rankOf = (id) => (id % 13) + 1; // Ace 1 to King 13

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

/** Lays out a hill: `shape` has a row of 1, 2, 3... places, with # where a card goes. */
function layOut(shape, turns, seed) {
    const deck = shuffled(seed);
    const spots = [];
    shape.forEach((row, r) => [...row].forEach((mark, c) => { if (mark === '#') spots.push({ r, c }); }));
    const bitAt = (r, c) => {
        const i = spots.findIndex((s) => s.r === r && s.c === c);
        return i < 0 ? 0 : 1 << i;
    };
    return {
        turns,
        spots: spots.map(({ r, c }, i) => ({ r, c, id: deck[i], covers: bitAt(r + 1, c) | bitAt(r + 1, c + 1) })),
        pack: deck.slice(spots.length, spots.length + PACK),
    };
}

const opening = (table) => ({ hill: 2 ** table.spots.length - 1, pack: 2 ** table.pack.length - 1, dealt: 0, turn: 1 });

const isOpen = (table, at, i) => {
    const spot = table.spots[i]; // none, if a damaged save asks
    return Boolean(spot && at.hill & (1 << i)) && !(at.hill & spot.covers);
};

/** Where in the pack the face-up card is, or -1. */
const wasteTop = (at) => 31 - Math.clz32(at.pack & ((1 << at.dealt) - 1));

/** Where in the pack the next card to turn is, or -1. */
const nextInPack = (at) => {
    const ahead = at.pack & ~((1 << at.dealt) - 1);
    return ahead ? 31 - Math.clz32(ahead & -ahead) : -1;
};

function countBits(n) {
    let count = 0;
    for (; n; n &= n - 1) count++;
    return count;
}

const canPlay = (table, at, card) => (card === WASTE ? wasteTop(at) >= 0 : isOpen(table, at, card));
const cardAt = (table, at, card) => (card === WASTE ? table.pack[wasteTop(at)] : table.spots[card].id);

function turnPack(table, at) {
    const next = nextInPack(at);
    if (next >= 0) return { ...at, dealt: next + 1 };
    if (at.pack && at.turn < table.turns) return { ...at, dealt: 0, turn: at.turn + 1 };
    return null;
}

/** The position after a move, or null if the rules do not allow it. */
function play(table, at, move) {
    if (!move.length) return turnPack(table, at);
    if (move.length > 2 || move[0] === move[1] || !move.every((card) => canPlay(table, at, card))) return null;
    if (move.reduce((sum, card) => sum + rankOf(cardAt(table, at, card)), 0) !== TARGET) return null;
    let { hill, pack } = at;
    for (const card of move) {
        if (card === WASTE) pack &= ~(1 << wasteTop(at));
        else hill &= ~(1 << card);
    }
    return { ...at, hill, pack };
}

/** Every move that takes cards away. */
function takes(table, at) {
    const cards = table.spots.map((_, i) => i).filter((i) => isOpen(table, at, i));
    if (wasteTop(at) >= 0) cards.push(WASTE);
    const ranks = cards.map((card) => rankOf(cardAt(table, at, card)));
    const found = [];
    for (let i = 0; i < cards.length; i++) {
        if (ranks[i] === TARGET) found.push([cards[i]]);
        for (let j = i + 1; j < cards.length; j++) if (ranks[i] + ranks[j] === TARGET) found.push([cards[i], cards[j]]);
    }
    return found;
}

const isStuck = (table, at) => at.hill !== 0 && !takes(table, at).length && !turnPack(table, at);

/**
 * Looks for a way to clear the hill. Returns the moves, or null if there is none,
 * or undefined if it gave up after looking at `limit` positions.
 */
function findWay(table, from, limit = Infinity) {
    const seen = new Map(); // by turn and place in the pack, then by the cards left
    let looked = 0;
    const search = (at) => {
        if (!at.hill) return [];
        const slot = at.turn * 32 + at.dealt;
        if (!seen.has(slot)) seen.set(slot, new Set());
        const key = at.hill * 2 ** PACK + at.pack;
        if (seen.get(slot).has(key)) return null;
        seen.get(slot).add(key);
        if (++looked > limit) return undefined;

        const taking = takes(table, at);
        const king = taking.find((move) => move.length === 1); // never worth leaving
        for (const move of king ? [king] : [...taking, []]) {
            const next = play(table, at, move);
            const rest = next && search(next);
            if (rest) return [move, ...rest];
            if (rest === undefined) return undefined;
        }
        return null;
    };
    return search(from);
}
