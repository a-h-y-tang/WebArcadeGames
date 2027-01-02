// Nonogram: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const FOUND_KEY = 'nonogram.solved'; // from the first version: names of pictures found
const BESTS_KEY = 'nonogram.bests';
const JOURNEY_KEY = 'nonogram.journey';
const SCORES_KEY = 'nonogram.scores';
const NAME_KEY = 'nonogram.name';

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
    setJSON(key, value) { this.set(key, JSON.stringify(value)); },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isPicture = (n) => isCount(n) && n >= 1 && n <= PICTURES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, found }, where found counts pictures. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isPicture(s.found))
        .map(({ name, score, found }) => ({ name: cleanName(name), score, found }))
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
function addScore(name, points, found) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, found });
    store.setJSON(SCORES_KEY, list.slice(0, TOP));
    return rank;
}

/** The names of the pictures found so far, on any journey. */
function loadFound() {
    const raw = store.getJSON(FOUND_KEY);
    return new Set(Array.isArray(raw) ? raw.filter((name) => PICTURES.some((p) => p.name === name)) : []);
}

/** The most each picture has paid, by name. */
function loadBests() {
    const raw = store.getJSON(BESTS_KEY) || {};
    return Object.fromEntries(PICTURES.filter(({ name }) => isCount(raw[name])).map(({ name }) => [name, raw[name]]));
}

function keepFound(name, points) {
    store.setJSON(FOUND_KEY, [...loadFound().add(name)]);
    const bests = loadBests();
    store.setJSON(BESTS_KEY, { ...bests, [name]: Math.max(points, bests[name] || 0) });
}

/** The journey in hand as it was saved, or null. game.js checks what is in it. */
function loadJourney() {
    const saved = store.getJSON(JOURNEY_KEY);
    return saved && typeof saved === 'object' ? saved : null;
}
