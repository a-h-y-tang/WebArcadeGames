// Mini Golf: everything the browser remembers. Whatever is read back is
// checked, because it can be old, cut short or edited by hand.

const SCORES_KEY = 'minigolf-scores';
const NAME_KEY = 'minigolf-name';
const ROUND_KEY = 'minigolf-round';

const TOP_COUNT = 5;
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
    remove(key) {
        memory.delete(key);
        try { window.localStorage.removeItem(key); } catch (_) { memory.set(key, null); }
    },
    getJSON(key) {
        try { return JSON.parse(this.get(key)); } catch (_) { return null; }
    },
};

/** A number of strokes: a hole takes at least one. */
const isStrokes = (n, holes = 1) => Number.isSafeInteger(n) && n >= holes;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five rounds, fewest strokes first: { name, strokes }. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isStrokes(s.strokes, HOLES.length))
        .map(({ name, strokes }) => ({ name: cleanName(name), strokes }))
        .sort((a, b) => a.strokes - b.strokes)
        .slice(0, TOP_COUNT);
}

/** Where a round would come in the list, from 0, or -1. Between equals the older stays ahead. */
function rankOf(strokes) {
    const ahead = loadScores().filter((s) => s.strokes <= strokes).length;
    return ahead < TOP_COUNT ? ahead : -1;
}

/** Adds a round if it makes the list. Returns its row, from 0, or -1. */
function addScore(name, strokes) {
    const rank = rankOf(strokes);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), strokes });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP_COUNT)));
    return rank;
}
