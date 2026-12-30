// Folds of Gilead: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const OLD_BEST_KEY = 'splitball-best';      // the one score the first version kept
const PROGRESS_KEY = 'foldsofgilead-progress';
const RUN_KEY = 'foldsofgilead-run';
const SCORES_KEY = 'foldsofgilead-scores';
const NAME_KEY = 'foldsofgilead-name';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Shepherd';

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
            memory.set(key, value);
        }
    },
    remove(key) {
        memory.delete(key);
        try { window.localStorage.removeItem(key); } catch (_) { /* nothing was saved */ }
    },
    getObject(key) {
        try {
            const value = JSON.parse(this.get(key));
            return value && typeof value === 'object' ? value : null;
        } catch (_) {
            return null;
        }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isTown = (n) => isCount(n) && n >= 1 && n <= TOWNS.length;

// --- Towns reached -----------------------------------------------------------

/** The furthest town reached, from 1. */
function loadProgress() {
    const n = Number(store.get(PROGRESS_KEY));
    return isTown(n) ? n : 1;
}

function reachTown(n) {
    if (n > loadProgress()) store.set(PROGRESS_KEY, String(n));
}

// --- The journey in hand -----------------------------------------------------
// { town, score, lives, over, won }: the score is the one the town was begun
// with. A journey that is over is kept only until its score has been signed.

function loadRun() {
    const raw = store.getObject(RUN_KEY);
    if (!raw) return null;
    const { town, score, lives, over, won } = raw;
    const sane = isTown(town) && isCount(score) && isCount(lives) && lives <= MAX_LIVES
        && typeof over === 'boolean' && typeof won === 'boolean' && (over || lives > 0);
    return sane ? { town, score, lives, over, won } : null;
}

const saveRun = (run) => store.set(RUN_KEY, JSON.stringify(run));
const clearRun = () => store.remove(RUN_KEY);

// --- High scores -------------------------------------------------------------

function cleanName(text) {
    const letters = [...String(text).replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The best five, best first. `town` is null for a score from before it was kept. */
function loadScores() {
    const raw = store.getObject(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0)
        .map(({ name, score, town }) => ({ name: cleanName(name), score, town: isTown(town) ? town : null }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1 if it would not. The older of two equals stays ahead. */
function rankOf(score) {
    if (!(score > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= score).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, score, town) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, town });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** Moves the first version's single best score into the list, once. */
function adoptOldBest() {
    const old = Number(store.get(OLD_BEST_KEY));
    if (isCount(old) && old > 0) addScore(DEFAULT_NAME, old, null);
    store.remove(OLD_BEST_KEY);
}
