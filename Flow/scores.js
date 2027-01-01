// Streams in the Desert: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const FEWEST_KEY = 'flow-best-'; // and the number of the place
const REACHED_KEY = 'flow-reached';
const JOURNEY_KEY = 'flow-journey';
const SCORES_KEY = 'flow-scores';
const NAME_KEY = 'flow-name';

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

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, points, placeNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, place: placeNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The fewest strokes a place has been cleared in, or 0. The older game saved these too. */
function loadFewest(n) {
    const strokes = Number(store.get(FEWEST_KEY + n));
    return isCount(strokes) ? strokes : 0;
}

/** How many places are open, from 1. A place cleared in the older game opens the next. */
function loadReached() {
    const saved = Number(store.get(REACHED_KEY));
    let open = isCount(saved) && saved >= 1 && saved <= PLACES.length ? saved : 1;
    while (open < PLACES.length && loadFewest(open)) open++;
    return open;
}

/** The journey in hand as it was saved, or null. game.js checks what is in it. */
function loadJourney() {
    try {
        const saved = JSON.parse(store.get(JOURNEY_KEY));
        return saved && typeof saved === 'object' ? saved : null;
    } catch (_) {
        return null;
    }
}
