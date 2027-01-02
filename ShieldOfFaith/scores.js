// Shield of Faith: everything the browser remembers. Whatever is read back
// is checked, because it can be old, cut short or edited by hand.

const SCORES_KEY = 'shieldoffaith-scores';
const REACHED_KEY = 'shieldoffaith-reached';
const NAME_KEY = 'shieldoffaith-name';
const SAVE_KEY = 'shieldoffaith-save';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Watchman';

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
        try {
            window.localStorage.removeItem(key);
            memory.delete(key);
        } catch (_) {
            memory.set(key, null);
        }
    },
    getJSON(key) {
        try { return JSON.parse(this.get(key)); } catch (_) { return null; }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

/** How many places are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) ? clamp(n, 1, PLACES.length) : 1;
}

function saveReached(n) {
    if (n > loadReached()) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The name last signed, or '' before anyone has. */
const loadName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five, best first: { name, score, place }, with place counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.place) && s.place >= 1 && s.place <= PLACES.length)
        .map(({ name, score, place }) => ({ name: cleanName(name), score, place }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const saveScores = (list) => store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, place) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return -1;
    list.splice(rank, 0, { name: cleanName(name), score, place });
    saveScores(list);
    return rank;
}

/** Signs a score already in the list, if it is still where it was put. */
function renameScore(rank, score, name) {
    const list = loadScores();
    if (!list[rank] || list[rank].score !== score) return;
    list[rank].name = cleanName(name);
    saveScores(list);
}

/** Keeps the journey as it stood at the start of its place, but with the villages it has now. */
const saveRun = ({ place, begun, lit }) => store.set(SAVE_KEY, JSON.stringify({ place, score: begun, lit }));

const clearRun = () => store.remove(SAVE_KEY);

/** The journey in progress when the page was last closed, as { place, score, lit }, or null. */
function loadRun() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !isCount(s.place) || s.place >= PLACES.length || !isCount(s.score)) return null;
    if (!Array.isArray(s.lit) || s.lit.length !== VILLAGES.length) return null;
    if (!s.lit.every((v) => typeof v === 'boolean') || !s.lit.includes(true)) return null;
    return { place: s.place, score: s.score, lit: s.lit };
}
