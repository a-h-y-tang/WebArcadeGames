// Futoshiki: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const BESTS_KEY = 'futoshiki-bests';
const REACHED_KEY = 'futoshiki-reached';
const JOURNEY_KEY = 'futoshiki-journey';
const SCORES_KEY = 'futoshiki-scores';
const NAME_KEY = 'futoshiki-name';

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
const isBoard = (n) => isCount(n) && n >= 1 && n <= BOARDS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, board }, with boards counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isBoard(s.board))
        .map(({ name, score, board }) => ({ name: cleanName(name), score, board }))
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
function addScore(name, points, boardNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, board: boardNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The most each board has paid, or null for a board not finished yet. */
function loadBests() {
    const raw = store.getJSON(BESTS_KEY);
    return BOARDS.map((_, i) => (Array.isArray(raw) && isCount(raw[i]) ? raw[i] : null));
}

function keepBest(boardNumber, points) {
    const bests = loadBests();
    bests[boardNumber - 1] = Math.max(points, bests[boardNumber - 1] || 0);
    store.set(BESTS_KEY, JSON.stringify(bests));
}

/** How many boards are open, from 1. */
function loadReached() {
    const saved = store.getJSON(REACHED_KEY);
    return isBoard(saved) ? saved : 1;
}

/** The journey in hand as it was saved, or null. game.js checks what is in it. */
function loadJourney() {
    const saved = store.getJSON(JOURNEY_KEY);
    return saved && typeof saved === 'object' ? saved : null;
}
