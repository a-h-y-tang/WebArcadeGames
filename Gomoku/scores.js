// Gomoku: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'gomoku.scores';
const NAME_KEY = 'gomoku.name';
const REACHED_KEY = 'gomoku.reached';
const JOURNEY_KEY = 'gomoku.journey';
const WINS_KEY = 'gomoku.wins'; // kept since the first version of the game

const TOP = 5;
const TRIES = 3;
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
const isPlace = (n) => isCount(n) && n >= 1 && n <= PLACES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, place }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isPlace(s.place))
        .map(({ name, score, place }) => ({ name: cleanName(name), score, place }))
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
function addScore(name, score, place) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, place });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The last place that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isPlace(n) ? n : 1;
}

function reach(place) {
    if (place > loadReached()) store.set(REACHED_KEY, place);
}

/** Games won, ever. */
function loadWins() {
    const n = Number(store.get(WINS_KEY));
    return isCount(n) ? n : 0;
}

/**
 * The journey under way, or null: { place, score, tries, helps, moves, ended }.
 * `ended` marks a journey whose score is not yet signed.
 */
function loadJourney() {
    const j = store.getJson(JOURNEY_KEY);
    if (!j || !isPlace(j.place) || !isCount(j.score) || !isCount(j.helps)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    const { place, score, tries, helps, moves = [], ended = false } = j;
    return areMoves(PLACES[place - 1], moves) ? { place, score, tries, helps, moves, ended: Boolean(ended) } : null;
}

function saveJourney(j) {
    store.set(JOURNEY_KEY, JSON.stringify(j));
}

/** Whether these could be the moves of a game still being played at a place. */
function areMoves({ size, first }, moves) {
    if (!Array.isArray(moves) || new Set(moves).size !== moves.length) return false;
    if (!moves.every((i) => isCount(i) && i < size * size)) return false;
    return !new Table(size, first, moves).outcome();
}
