// Wilderness Wanderings: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'wilderness-best';
const REACHED_KEY = 'wilderness-reached';
const SCORES_KEY = 'wilderness-scores';
const NAME_KEY = 'wilderness-name';
const OLD_BEST_KEY = 'maze-best'; // the first version counted mazes solved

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

/** The top five, best first: { name, score, camp }, with camp counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.camp) && s.camp >= 1 && s.camp <= STAGES.length)
        .map(({ name, score, camp }) => ({ name: cleanName(name), score, camp }))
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
function addScore(name, points, campNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, camp: campNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

function loadBest() {
    const saved = Number(store.get(BEST_KEY));
    const [first] = loadScores();
    return Math.max(isCount(saved) ? saved : 0, first ? first.score : 0);
}

/** How many camps are open, from 1. */
function loadReached() {
    const saved = Number(store.get(REACHED_KEY));
    if (isCount(saved) && saved >= 1 && saved <= STAGES.length) return saved;
    const solved = Number(store.get(OLD_BEST_KEY));
    return isCount(solved) ? Math.min(solved + 1, STAGES.length) : 1;
}
