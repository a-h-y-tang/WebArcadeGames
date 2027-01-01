// Stork in the Heaven: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

// The keys keep the game's first name, so what was saved under it still counts.
const OLD_BEST_KEY = 'lunar-lander-best'; // the best score by the first game's rules: read, never written
const REACHED_KEY = 'lunar-lander-reached';
const SCORES_KEY = 'lunar-lander-scores';
const NAME_KEY = 'lunar-lander-name';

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

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, place }, with place counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.place) && s.place >= 1 && s.place <= PLACES.length)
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
function addScore(name, points, placeNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, place: placeNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The best score in the list. */
function loadBest() {
    const [first] = loadScores();
    return first ? first.score : 0;
}

function loadOldBest() {
    const n = Number(store.get(OLD_BEST_KEY));
    return isCount(n) ? n : 0;
}

/** How many places are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= PLACES.length ? n : 1;
}
