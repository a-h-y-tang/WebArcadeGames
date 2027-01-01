// Marble Shooter: everything the browser remembers. Whatever is read back is checked,
// because it can be old, cut short or edited by hand.

const SCORES_KEY = 'marbleshooter-scores';
const REACHED_KEY = 'marbleshooter-reached';
const NAME_KEY = 'marbleshooter-name';
const SAVE_KEY = 'marbleshooter-save';
const OLD_BEST_KEY = 'marbleshooter-best'; // from before there was a list, worth the same points

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Mason';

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
const within = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;

function loadCount(key) {
    const n = Number(store.get(key));
    return isCount(n) ? n : 0;
}

/** How many stages are open, from 1. */
const loadReached = () => Math.min(Math.max(loadCount(REACHED_KEY), 1), STAGES.length);

function saveReached(n) {
    if (n > loadReached()) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The name last signed, or '' before anyone has. */
const loadName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five, best first: { name, score, stage }, with stage counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.stage) && within(s.stage, 1, STAGES.length))
        .map(({ name, score, stage }) => ({ name: cleanName(name), score, stage }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const saveScores = (list) => store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, stage) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return -1;
    list.splice(rank, 0, { name: cleanName(name), score, stage });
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

const loadBest = () => Math.max(loadScores()[0]?.score ?? 0, loadCount(OLD_BEST_KEY));

/** Keeps the run just as it stands, so closing the page never wins anything back. */
const saveRun = (run) => store.set(SAVE_KEY, JSON.stringify(run));

const clearRun = () => store.remove(SAVE_KEY);

const isColor = (c) => isCount(c) && c < COLORS;
const isMarble = (m) => m && isColor(m.color) && within(m.d, -1e5, 1e5) && isCount(m.link);
const isShot = (s) => s && isColor(s.color) && [s.x, s.y, s.vx, s.vy].every(Number.isFinite);

// `head` is a little below 0 while the only marble in the line has yet to roll in.
/** The run in progress when the page was last closed, or null. */
function loadRun() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !isCount(s.stage) || s.stage >= STAGES.length || !isCount(s.score) || !isCount(s.seed) || !isCount(s.link)) return null;
    if (!isCount(s.queue) || s.queue > STAGES[s.stage].marbles || !within(s.head, -D, trackFor(s.stage).length)) return null;
    if (!isColor(s.loaded) || !isColor(s.next) || !Number.isFinite(s.aim)) return null;
    if (!Array.isArray(s.line) || !s.line.every(isMarble) || !Array.isArray(s.shots) || !s.shots.every(isShot)) return null;
    if (s.queue + s.line.length === 0) return null; // already over
    return s;
}
