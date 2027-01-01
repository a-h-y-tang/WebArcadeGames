// Sudoku: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const GAMES_KEY = 'sudoku-games';
const LEVEL_KEY = 'sudoku-level';
const BESTS_KEY = 'sudoku-bests';
const SCORES_KEY = 'sudoku-scores';
const NAME_KEY = 'sudoku-name';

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
const isLevel = (n) => isCount(n) && n >= 1 && n <= PUZZLES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, level, time }, the time in seconds. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isLevel(s.level) && isCount(s.time))
        .map(({ name, score, level, time }) => ({ name: cleanName(name), score, level, time }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1. Between equals the older stays ahead. */
function rankOf(points) {
    if (!(points > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= points).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds { name, score, level, time } if it makes the list. Returns its place, from 0, or -1. */
function addScore(entry) {
    const rank = rankOf(entry.score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { ...entry, name: cleanName(entry.name) });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The most each puzzle has paid, or null for one not solved yet. */
function loadBests() {
    const raw = store.getJSON(BESTS_KEY);
    return PUZZLES.map((_, i) => (Array.isArray(raw) && isCount(raw[i]) ? raw[i] : null));
}

function keepBest(n, points) {
    const bests = loadBests();
    bests[n - 1] = Math.max(points, bests[n - 1] || 0);
    store.set(BESTS_KEY, JSON.stringify(bests));
}

/** The puzzle last played. */
function loadLevel() {
    const saved = store.getJSON(LEVEL_KEY);
    return isLevel(saved) ? saved : 1;
}

/** The puzzles begun, by level, as they were saved. game.js checks what is in them. */
function loadGames() {
    const raw = store.getJSON(GAMES_KEY);
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw).filter(([n, g]) => isLevel(Number(n)) && g && typeof g === 'object'));
}

/** Saves a puzzle that has been begun, or with null forgets it. The rest are left as they are. */
function keepGame(n, game) {
    const games = loadGames();
    if (game) games[n] = game;
    else delete games[n];
    store.set(GAMES_KEY, JSON.stringify(games));
}
