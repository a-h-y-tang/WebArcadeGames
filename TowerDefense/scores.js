// Tower Defense: everything the browser remembers. Whatever is read back is checked,
// because it can be old, cut short or edited by hand.

const SAVE_KEY = 'tower-defense-save';
const SCORES_KEY = 'tower-defense-scores';
const NAME_KEY = 'tower-defense-name';
const KEPT_KEY = 'tower-defense-kept';
const OLD_BEST_KEY = 'tower-defense-best'; // written by the first version: one best score, same points

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Friend';

// localStorage, or memory for as long as the page is open if the browser refuses
// (private windows, blocked cookies, a full disk). null in memory means removed.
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
    remove(key) {
        try {
            window.localStorage.removeItem(key);
            memory.delete(key);
        } catch (_) {
            memory.set(key, null);
        }
    },
    /** The value as JSON, or null if there is none or it is damaged. */
    json(key) {
        try { return JSON.parse(this.get(key)); } catch (_) { return null; }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isPlace = (n) => Number.isInteger(n) && n >= 1 && n <= PLACES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, place }, with place counted from 1. */
function loadScores() {
    const raw = store.json(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isPlace(s.place))
        .map((s) => ({ name: cleanName(s.name), score: s.score, place: s.place }))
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
function addScore(name, points, placeNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, place: placeNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

function loadBest() {
    const [first] = loadScores();
    const old = Number(store.get(OLD_BEST_KEY));
    return Math.max(first ? first.score : 0, isCount(old) ? old : 0);
}

/** The numbers of the places kept. */
function loadKept() {
    const raw = store.json(KEPT_KEY);
    return Array.isArray(raw) ? raw.filter(isPlace) : [];
}

function saveKept(n) {
    store.set(KEPT_KEY, JSON.stringify([...new Set([...loadKept(), n])].sort((a, b) => a - b)));
}
