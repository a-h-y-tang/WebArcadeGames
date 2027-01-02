// Abundance of Rain: everything the browser remembers. Whatever is read back is
// checked, because it can be old, cut short or edited by hand.

const SCORES_KEY = 'abundanceofrain-scores';
const REACHED_KEY = 'abundanceofrain-reached';
const NAME_KEY = 'abundanceofrain-name';
const OLD_BEST_KEY = 'roadracer-best'; // from when the game was Road Racer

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
};

const isCount = (n) => Number.isSafeInteger(n) && n > 0;

/** The place furthest along that has been reached, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n <= PLACES.length ? n : 1;
}

function saveReached(n) {
    if (n > loadReached()) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The last name used, or '' if there is none. */
const lastName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five, best first: { id, name, score, place }, with place counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && isCount(s.place) && s.place <= PLACES.length)
        .map(({ id, name, score, place }) => ({ id: String(id), name: cleanName(name), score, place }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const loadBest = () => loadScores()[0]?.score || 0;

/**
 * Puts a run in the list if it belongs there, in place of what the list already has under
 * its id. So a run can be written down when it is paused, when it ends and when it is
 * signed, and is still there only once. Returns its row, from 0, or -1.
 */
function recordScore({ id, name, score, place }) {
    if (!isCount(score)) return -1;
    const list = loadScores().filter((s) => s.id !== id);
    const row = list.filter((s) => s.score >= score).length; // between equals the older stays ahead
    if (row >= TOP) return -1;
    list.splice(row, 0, { id, name: cleanName(name), score, place });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return row;
}

/** The best score of Road Racer, which counted the road the same way, is a run like any other. */
function recordOldBest() {
    const score = Number(store.get(OLD_BEST_KEY));
    if (!isCount(score)) return;
    const place = placeAt(score * SCORE_UNIT);
    recordScore({ id: 'road-racer', name: DEFAULT_NAME, score, place });
    saveReached(place);
}
