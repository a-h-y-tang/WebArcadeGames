// Wheat and Tares: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'wheatandtares-scores';
const NAME_KEY = 'wheatandtares-name';
const REACHED_KEY = 'wheatandtares-reached';
const JOURNEY_KEY = 'wheatandtares-journey';
// The first version had one board, now the fourth field, and its best time still counts.
const bestKey = (field) => (field === 4 ? 'minesweeper-best' : `wheatandtares-best-${field}`);

const TOP = 5;
const TRIES = 3;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Reaper';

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
    getJson(key) {
        try { return JSON.parse(store.get(key)); } catch (_) { return null; }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isField = (n) => isCount(n) && n >= 1 && n <= FIELDS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, field }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isField(s.field))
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

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, score, field) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, field });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The last field that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isField(n) ? n : 1;
}

function reach(field) {
    if (field > loadReached()) store.set(REACHED_KEY, field);
}

/** The quickest a field has been cleared, in seconds, or null. */
function loadBest(field) {
    const text = store.get(bestKey(field));
    return /^\d{1,7}$/.test(text || '') ? Number(text) : null;
}

/** Keeps a time if it is the best yet, and says whether it was. */
function keepBest(field, secs) {
    const best = loadBest(field);
    if (best !== null && best <= secs) return false;
    store.set(bestKey(field), secs);
    return true;
}

/**
 * The journey under way, or null. `plot` is null unless a field is half gathered;
 * `ended` marks a journey whose score is not yet signed.
 */
function loadJourney() {
    const j = store.getJson(JOURNEY_KEY);
    if (!j || !isField(j.field) || ![j.score, j.tries, j.hints, j.secs].every(isCount)
        || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    const { field, score, tries, ended } = j;
    const plot = ended ? null : unpackPlot(field, j.plot);
    // Without its plot a field starts again, and so do its clock and hints.
    return { field, score, tries, hints: plot ? j.hints : 0, secs: plot ? j.secs : 0, plot, ended: Boolean(ended) };
}

function saveJourney(j, plot) {
    store.set(JOURNEY_KEY, JSON.stringify(j && { ...j, plot: plot && packPlot(plot) }));
}

/** A plot as a digit for each square: 1 for a tare, 2 if open, 4 if marked, added together. */
function packPlot({ tare, open, mark }) {
    return open.map((isOpen, i) => (tare && tare[i] ? 1 : 0) + (isOpen ? 2 : 0) + (mark[i] ? 4 : 0)).join('');
}

/** Rebuilds a saved plot. Null if it could not have come from a field still being gathered. */
function unpackPlot(field, text) {
    const plot = newPlot(FIELDS[field - 1]);
    if (typeof text !== 'string' || text.length !== plot.w * plot.h || !/^[01245]+$/.test(text)) return null;
    const bits = [...text].map(Number);
    const sown = bits.flatMap((b, i) => (b & 1 ? [i] : []));
    if (sown.length !== 0 && sown.length !== plot.tares) return null;
    if (sown.length) setTares(plot, sown);
    else if (bits.some((b) => b & 2)) return null;
    plot.open = bits.map((b) => Boolean(b & 2));
    plot.mark = bits.map((b) => Boolean(b & 4));
    return isCleared(plot) ? null : plot;
}
