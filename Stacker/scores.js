// Count the Cost: everything the browser remembers. Whatever is read back is
// checked, because it can be old, cut short or edited by hand.

const SCORES_KEY = 'countthecost-scores';
const REACHED_KEY = 'countthecost-reached';
const NAME_KEY = 'countthecost-name';
const SAVE_KEY = 'countthecost-save';
const OLD_BEST_KEY = 'stacker-best'; // from the game's first name, counted in blocks

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Builder';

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

function loadCount(key) {
    const n = Number(store.get(key));
    return isCount(n) ? n : 0;
}

/** How many storeys are open, from 1. */
const loadReached = () => Math.min(Math.max(loadCount(REACHED_KEY), 1), STOREYS.length);

function saveReached(n) {
    if (n > loadReached()) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The name last signed, or '' before anyone has. */
const loadName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five, best first: { name, score, storey }, with storey counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.storey) && s.storey >= 1 && s.storey <= STOREYS.length)
        .map(({ name, score, storey }) => ({ name: cleanName(name), score, storey }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const saveScores = (list) => store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, storey) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return -1;
    list.splice(rank, 0, { name: cleanName(name), score, storey });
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

/** The best score. An old best was a number of blocks, each worth ten points at least. */
const loadBest = () => Math.max(loadScores()[0]?.score ?? 0, loadCount(OLD_BEST_KEY) * COURSE_POINTS);

function saveRun({ tower, score, lives, stage, placed, streak }) {
    store.set(SAVE_KEY, JSON.stringify({ tower: tower.map(({ x, w }) => [x, w]), score, lives, stage, placed, streak }));
}

const clearRun = () => store.remove(SAVE_KEY);

const isBlock = (b) => Array.isArray(b) && b.length === 2 && b.every(Number.isFinite)
    && b[0] >= 0 && b[1] > 0 && b[1] <= BASE_W && b[0] + b[1] <= WIDTH + 0.001;

/** The run in progress when the page was last closed, or null. Its block slides in afresh. */
function loadRun() {
    const s = store.getJSON(SAVE_KEY);
    const ok = s && Array.isArray(s.tower) && s.tower.every(isBlock)
        && [s.score, s.lives, s.stage, s.placed, s.streak].every(isCount)
        && s.lives >= 1 && s.lives <= LIVES
        && s.stage < STOREYS.length && s.placed < STOREYS[s.stage].courses
        && s.tower.length === coursesBelow(s.stage) + s.placed + 1;
    if (!ok) return null;
    const { score, lives, stage, placed, streak } = s;
    const run = { tower: s.tower.map(([x, w]) => ({ x, w })), active: null, score, lives, stage, placed, streak };
    nextBlock(run);
    return run;
}
