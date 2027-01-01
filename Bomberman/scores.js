// Fallow Ground: everything the browser remembers. Whatever is read back
// is checked, because it can be old, cut short or edited by hand.

const SCORES_KEY = 'fallowground-scores';
const REACHED_KEY = 'fallowground-reached';
const NAME_KEY = 'fallowground-name';
const SAVE_KEY = 'fallowground-save';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Farmer';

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

/** How many fields are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) ? clamp(n, 1, FIELDS.length) : 1;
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

/** The top five, best first: { name, score, field }, with field counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.field) && s.field >= 1 && s.field <= FIELDS.length)
        .map(({ name, score, field }) => ({ name: cleanName(name), score, field }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const saveScores = (list) => store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, field) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return -1;
    list.splice(rank, 0, { name: cleanName(name), score, field });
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

/** Keeps the journey as it stood at the start of its field, but with the lives it has now. */
const saveRun = ({ field, begun, lives }) => store.set(SAVE_KEY, JSON.stringify({ field, lives, ...begun }));

const clearRun = () => store.remove(SAVE_KEY);

/** The journey in progress when the page was last closed, as { field, score, lives, reach, most }, or null. */
function loadRun() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !isCount(s.field) || s.field >= FIELDS.length || !isCount(s.score)) return null;
    if (!isCount(s.lives) || s.lives < 1 || s.lives > MAX_LIVES) return null;
    for (const n of [s.reach, s.most]) if (!isCount(n) || n < 1 || n > MOST) return null;
    return { field: s.field, score: s.score, lives: s.lives, reach: s.reach, most: s.most };
}
