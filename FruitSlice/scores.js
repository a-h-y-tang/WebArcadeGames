// Fruit Slice: everything the browser remembers. Whatever is read back
// is checked, because it can be old, cut short or edited by hand.

const SCORES_KEY = 'fruitslice-scores';
const REACHED_KEY = 'fruitslice-reached';
const NAME_KEY = 'fruitslice-name';
const SAVE_KEY = 'fruitslice-save';
const OLD_BEST_KEY = 'fruitslice-best'; // the one score that the game used to keep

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

/** How many orchards are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) ? clamp(n, 1, ORCHARDS.length) : 1;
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

/** Before there is a list, the best score of the old game stands in it, so that nobody loses theirs. */
function storedScores() {
    if (store.get(SCORES_KEY) !== null) return store.getJSON(SCORES_KEY);
    return [{ name: DEFAULT_NAME, score: Number(store.get(OLD_BEST_KEY)), orchard: 1 }];
}

/** The top five, best first: { name, score, orchard }, with orchard counted from 1. */
function loadScores() {
    const raw = storedScores();
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.orchard) && s.orchard >= 1 && s.orchard <= ORCHARDS.length)
        .map(({ name, score, orchard }) => ({ name: cleanName(name), score, orchard }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const saveScores = (list) => store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, orchard) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return -1;
    list.splice(rank, 0, { name: cleanName(name), score, orchard });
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

/**
 * Keeps the harvest as it stood at the start of its orchard, but with the lives it has now.
 * `earned` is the whole score so far: it counts if the harvest is left for a new one.
 */
const saveRun = ({ orchard, base, lives, score }) => store.set(SAVE_KEY, JSON.stringify({ orchard, score: base, lives, earned: score }));

const clearRun = () => store.remove(SAVE_KEY);

/** The harvest in progress when it was last left, with what it had `earned` by then, or null. */
function loadRun() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !isCount(s.orchard) || s.orchard >= ORCHARDS.length || !isCount(s.score)) return null;
    if (!isCount(s.lives) || s.lives < 1 || s.lives > MAX_LIVES) return null;
    return { ...newRun(s.orchard, s.score, s.lives), earned: isCount(s.earned) ? s.earned : s.score };
}
