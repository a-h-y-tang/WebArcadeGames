// Hearts: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'hearts-scores';
const NAME_KEY = 'hearts-name';
const TABLE_KEY = 'hearts-table';
const WON_KEY = 'hearts-won';
const GAME_KEY = 'hearts-game';
const OLD_LEVEL_KEY = 'hearts-level'; // what the version before the tables kept

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Friend';

// localStorage, or memory for as long as the page is open if the browser
// refuses (private windows, blocked cookies, a full disk).
const memory = new Map();
const store = {
    get(key) {
        if (memory.has(key)) return memory.get(key);
        try { return window.localStorage.getItem(key); } catch (_) { return null; }
    },
    set(key, value) {
        try {
            window.localStorage.setItem(key, value);
            memory.delete(key);
        } catch (_) {
            memory.set(key, String(value));
        }
    },
    getJson(key) {
        try { return JSON.parse(store.get(key)); } catch (_) { return null; }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isTable = (n) => isCount(n) && n >= 1 && n <= TABLES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, table }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isTable(s.table))
        .map(({ name, score, table }) => ({ name: cleanName(name), score, table }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1. Between equals the older stays ahead. */
function rankOf(points) {
    if (!(points > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= points).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its rank, from 0, or -1. */
function addScore(name, score, table) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, table });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The tables won so far. */
function loadWon() {
    const raw = store.getJson(WON_KEY);
    return Array.isArray(raw) ? raw.filter(isTable) : [];
}

function markWon(n) {
    const won = loadWon();
    if (!won.includes(n)) store.set(WON_KEY, JSON.stringify([...won, n]));
}

/**
 * The table the menu opens at: the last one played or, for somebody back
 * from the version before the tables, the one that is the game they had.
 */
function firstPick() {
    const last = Number(store.get(TABLE_KEY));
    if (isTable(last)) return last;
    const level = store.get(OLD_LEVEL_KEY);
    const same = TABLES.findIndex((t) => t.target === 100 && t.seats.every((s) => s === level));
    return same < 0 ? 1 : same + 1;
}

// ---------------------------------------------------------------------------
// The game under way
// ---------------------------------------------------------------------------

function saveGame() {
    const codes = (cards) => cards.map(cardName);
    const game = { table, scores, handNumber, state };
    if (state === 'passing' || state === 'playing') game.hands = hands.map(codes);
    if (state === 'playing') {
        game.taken = taken.map(codes);
        game.trick = trick.map((t) => [t.player, cardName(t.card)]);
        game.turn = turn;
    }
    store.set(GAME_KEY, JSON.stringify(game));
}

function forgetGame() {
    store.set(GAME_KEY, 'null');
}

const isFour = (list, check) => Array.isArray(list) && list.length === 4 && list.every(check);

/** The saved game, with its cards read, or null if it could not be a real one. */
function loadGame() {
    const j = store.getJson(GAME_KEY);
    if (!j || !isTable(j.table) || !isFour(j.scores, isCount) || !isCount(j.handNumber)) return null;
    const { table, scores, handNumber, state } = j;
    const ended = Math.max(...scores) >= TABLES[table - 1].target;
    const base = { table, scores, handNumber, state };
    if (state === 'over') return ended ? base : null;
    if (ended) return null;
    if (state === 'handover') return base;

    if (state === 'passing') {
        const cards = readCards(j.hands, [[], [], [], []], []);
        return cards && passDirection(handNumber) !== 'none' && cards.hands.every((h) => h.length === 13)
            ? { ...base, ...cards } : null;
    }
    if (state !== 'playing' || ![0, 1, 2, 3].includes(j.turn)) return null;
    const cards = readCards(j.hands, j.taken, j.trick);
    if (!cards || !isDealSound(cards, j.turn)) return null;
    return { ...base, ...cards, turn: j.turn };
}

/** Turns codes into cards, or null unless they are one whole deck. */
function readCards(hands, taken, trick) {
    if (!isFour(hands, Array.isArray) || !isFour(taken, Array.isArray)) return null;
    if (!Array.isArray(trick) || !trick.every((t) => Array.isArray(t) && t.length === 2)) return null;
    const codes = [...hands.flat(), ...taken.flat(), ...trick.map((t) => t[1])];
    const deck = new Set(newDeck().map(cardName));
    if (codes.length !== 52 || new Set(codes).size !== 52 || !codes.every((c) => deck.has(c))) return null;
    return {
        hands: hands.map((h) => sortHand(h.map(parseCard))),
        taken: taken.map((h) => h.map(parseCard)),
        trick: trick.map(([player, code]) => ({ player, card: parseCard(code) })),
    };
}

/** Do the hands agree with the tricks taken, and is it this player's turn? */
function isDealSound({ hands, taken, trick }, turn) {
    if (trick.length > 3 || taken.some((t) => t.length % 4)) return false;
    const left = 13 - taken.flat().length / 4;
    const lead = (turn - trick.length + 4) % 4;
    if (!trick.every((t, i) => t.player === (lead + i) % 4)) return false;
    const played = (p) => trick.some((t) => t.player === p);
    if (!hands.every((h, p) => h.length === left - (played(p) ? 1 : 0))) return false;
    // The very first card is the two of clubs, and its holder's to play.
    if (left < 13) return left > 0;
    const two = trick.length ? [trick[0].card] : hands[turn];
    return two.some((c) => cardName(c) === '2C');
}
