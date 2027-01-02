// Temple Vessels: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'temple-vessels-best';
const OLD_BEST_KEY = 'lode-runner-best'; // where the first version kept it; only read
const REACHED_KEY = 'temple-vessels-reached';
const SCORES_KEY = 'temple-vessels-scores';
const NAME_KEY = 'temple-vessels-name';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Levite';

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

/** The top five, best first: { name, score, level }, with level counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.level) && s.level >= 1 && s.level <= LEVELS.length)
        .map(({ name, score, level }) => ({ name: cleanName(name), score, level }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1. Between equals the older stays ahead. */
function rankOf(points) {
    if (!(points > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= points).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, points, levelNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, level: levelNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

function loadBest() {
    const kept = [BEST_KEY, OLD_BEST_KEY].map((key) => Number(store.get(key))).filter(isCount);
    return Math.max(0, ...kept, ...loadScores().map((s) => s.score));
}

/** How many storehouses are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= LEVELS.length ? n : 1;
}
