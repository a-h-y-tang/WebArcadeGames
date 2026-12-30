// Spring Up, O Well: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const REACHED_KEY = 'springup-reached';
const SCORES_KEY = 'springup-scores';
const NAME_KEY = 'springup-name';
const UNSIGNED_KEY = 'springup-unsigned';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Keeper';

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

/** The top five, best first: { name, score, well }, with well counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.well) && s.well >= 1 && s.well <= WELLS.length)
        .map(({ name, score, well }) => ({ name: cleanName(name), score, well }))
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
function addScore(name, points, wellNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, well: wellNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

function loadBest() {
    const [first] = loadScores();
    return first ? first.score : 0;
}

/** How many wells are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= WELLS.length ? n : 1;
}

function saveReached(n) { store.set(REACHED_KEY, n); }

// A browser may close a page in the background without a word. The score of a game
// is therefore put by when the page is hidden, and taken back when it is shown.

function putBy(points, wellNumber) { store.set(UNSIGNED_KEY, JSON.stringify({ score: points, well: wellNumber })); }

function takeBack() { store.set(UNSIGNED_KEY, ''); }

/** Moves a score left by a page that never came back into the list. */
function claimPutBy() {
    let left = null;
    try { left = JSON.parse(store.get(UNSIGNED_KEY)); } catch (_) { /* none, or damaged */ }
    takeBack();
    if (left && isCount(left.score) && isCount(left.well) && left.well >= 1 && left.well <= WELLS.length) {
        addScore(store.get(NAME_KEY), left.score, left.well);
    }
}
