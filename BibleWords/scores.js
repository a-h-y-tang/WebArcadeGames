// Bible Words: everything the browser remembers. Whatever is read back is
// checked, because it can be old, cut short or edited by hand.

const STREAK_KEY = 'wordguess-streak'; // the game's first name; kept so old streaks count
const LONGEST_KEY = 'wordguess-best';
const SCORES_KEY = 'biblewords-scores';
const REACHED_KEY = 'biblewords-reached';
const NAME_KEY = 'biblewords-name';
const LAST_KEY = 'biblewords-last';
const SAVE_KEY = 'biblewords-save';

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
    getJSON(key) {
        try { return JSON.parse(this.get(key)); } catch (_) { return null; }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

function loadCount(key) {
    const n = Number(store.get(key));
    return isCount(n) ? n : 0;
}

const loadStreak = () => loadCount(STREAK_KEY);
const loadLongest = () => Math.max(loadCount(LONGEST_KEY), loadStreak());

function saveStreak(n) {
    const longest = Math.max(loadLongest(), n);
    store.set(STREAK_KEY, String(n));
    store.set(LONGEST_KEY, String(longest));
}

/** How many scrolls are open, from 1. */
const loadReached = () => Math.min(Math.max(loadCount(REACHED_KEY), 1), SCROLLS.length);

function saveReached(n) {
    if (n > loadReached() && n <= SCROLLS.length) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, scroll }, with scroll counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.scroll) && s.scroll >= 1 && s.scroll <= SCROLLS.length)
        .map(({ name, score, scroll }) => ({ name: cleanName(name), score, scroll }))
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
function addScore(name, points, scrollNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, scroll: scrollNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}
