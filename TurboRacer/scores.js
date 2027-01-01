// On His Way Rejoicing: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'rejoicing-best';
const OLD_BEST_KEY = 'turboRacerBest'; // from when the game was Turbo Racer; still counts
const REACHED_KEY = 'rejoicing-reached';
const SCORES_KEY = 'rejoicing-scores';
const NAME_KEY = 'rejoicing-name';

const PENDING_KEY = 'rejoicing-pending'; // in sessionStorage: see keepPending()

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

function loadBest() {
    const saved = [BEST_KEY, OLD_BEST_KEY].map((key) => Number(store.get(key))).filter(isCount);
    return Math.max(0, ...saved, ...loadScores().map((s) => s.score));
}

// A phone may throw a hidden page away without a word. The score it would have signed is
// kept aside until it is in the list, and put there when the page comes back. It is kept
// for this tab alone, so that another tab does not add it while this one plays on.

function keepPending(pending) {
    try {
        if (pending) window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
        else window.sessionStorage.removeItem(PENDING_KEY);
    } catch (_) { /* blocked: then it cannot be kept */ }
}

function addPending() {
    try {
        const { score, place } = JSON.parse(window.sessionStorage.getItem(PENDING_KEY)) || {};
        if (isCount(score) && place >= 1 && place <= PLACES.length) addScore(store.get(NAME_KEY), score, place);
    } catch (_) { /* damaged or blocked */ }
    keepPending(null);
}

/** How many stretches are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= PLACES.length ? n : 1;
}
