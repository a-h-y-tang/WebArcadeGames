// Scribe's Crossword: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'scribes-crossword-scores';
const NAME_KEY = 'scribes-crossword-name';
const POINTS_KEY = 'scribes-crossword-points';
const JOURNEY_KEY = 'scribes-crossword-journey';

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
const isScroll = (n) => isCount(n) && n >= 1 && n <= SCROLLS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, scroll }, with scrolls counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isScroll(s.scroll))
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

/** Takes one such score off the list. */
function dropScore({ name, score: points, scroll: scrollNumber }) {
    const list = loadScores();
    const i = list.findIndex((s) => s.name === name && s.score === points && s.scroll === scrollNumber);
    if (i >= 0) list.splice(i, 1);
    store.set(SCORES_KEY, JSON.stringify(list));
}

/** The most each scroll has paid, or null for one not finished yet. */
function loadPoints() {
    const raw = store.getJSON(POINTS_KEY) || [];
    return SCROLLS.map((_, i) => (isCount(raw[i]) ? raw[i] : null));
}

function keepPoints(scrollNumber, points) {
    const records = loadPoints();
    records[scrollNumber - 1] = Math.max(records[scrollNumber - 1] || 0, points);
    store.set(POINTS_KEY, JSON.stringify(records));
}

/** The journey in hand as it was saved, or null. game.js checks what is in it. */
function loadJourney() {
    const saved = store.getJSON(JOURNEY_KEY);
    return saved && typeof saved === 'object' ? saved : null;
}
