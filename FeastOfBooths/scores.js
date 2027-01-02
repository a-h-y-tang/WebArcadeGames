// Feast of Booths: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const BESTS_KEY = 'feastofbooths-bests';
const REACHED_KEY = 'feastofbooths-reached';
const JOURNEY_KEY = 'feastofbooths-journey';
const SCORES_KEY = 'feastofbooths-scores';
const NAME_KEY = 'feastofbooths-name';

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
const isCamp = (n) => isCount(n) && n >= 1 && n <= CAMPS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, camp }, with camps counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isCamp(s.camp))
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

/** The most each camp has paid, or null for a camp not finished yet. */
function loadBests() {
    const raw = store.getJSON(BESTS_KEY);
    return CAMPS.map((_, i) => (Array.isArray(raw) && isCount(raw[i]) ? raw[i] : null));
}

function keepBest(campNumber, points) {
    const bests = loadBests();
    bests[campNumber - 1] = Math.max(points, bests[campNumber - 1] || 0);
    store.set(BESTS_KEY, JSON.stringify(bests));
}

/** How many camps are open, from 1. */
function loadReached() {
    const saved = store.getJSON(REACHED_KEY);
    return isCamp(saved) ? saved : 1;
}

/** The journey in hand as it was saved, or null. game.js checks what is in it. */
function loadJourney() {
    const saved = store.getJSON(JOURNEY_KEY);
    return saved && typeof saved === 'object' ? saved : null;
}
