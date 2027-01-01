// Hand to the Plough: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

// The keys keep the game's first name, so what was saved under it still counts.
const RUN_KEY = 'light-cycles-best'; // the longest run of rounds won
const REACHED_KEY = 'light-cycles-reached';
const SCORES_KEY = 'light-cycles-scores';
const NAME_KEY = 'light-cycles-name';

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

/** The top five, best first: { name, score, field }, with field counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.field) && s.field >= 1 && s.field <= FIELDS.length)
        .map(({ name, score, field }) => ({ name: cleanName(name), score, field }))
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
function addScore(name, points, fieldNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, field: fieldNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The best score in the list. */
function loadBest() {
    const [first] = loadScores();
    return first ? first.score : 0;
}

function loadBestRun() {
    const n = Number(store.get(RUN_KEY));
    return isCount(n) ? n : 0;
}

/** How many fields are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= FIELDS.length ? n : 1;
}
