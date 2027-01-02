// Pinball: everything the browser remembers. Whatever is read back is checked,
// because it can be old, cut short or edited by hand.

const SCORES_KEY = 'pinball-scores';
const REACHED_KEY = 'pinball-reached';
const NAME_KEY = 'pinball-name';
const SAVE_KEY = 'pinball-save';
const MUTE_KEY = 'pinball-mute';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Player';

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

/** How many tables are open, from 1. */
const loadReached = () => Math.min(Math.max(loadCount(REACHED_KEY), 1), TABLES.length);

function saveReached(n) {
    if (n > loadReached()) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The name last signed, or '' before anyone has. */
const loadName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five, best first: { name, score, table }, with table counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.table) && within(s.table, 1, TABLES.length))
        .map(({ name, score, table }) => ({ name: cleanName(name), score, table }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const saveScores = (list) => store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, table) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return -1;
    list.splice(rank, 0, { name: cleanName(name), score, table });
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

const loadBest = () => loadScores()[0]?.score ?? 0;

/** Keeps the run just as it stands, with any ball in play, so closing the page never wins one back. */
function saveRun({ table, score, balls, lit, saver, saved, ball }) {
    store.set(SAVE_KEY, JSON.stringify({ table, score, balls, lit, saver, saved, ball }));
}

const clearRun = () => store.remove(SAVE_KEY);

const isBall = (b) => b && within(b.x, EDGE.left, EDGE.right) && within(b.y, EDGE.top, H)
    && within(b.vx, -MAX_SPEED, MAX_SPEED) && within(b.vy, -MAX_SPEED, MAX_SPEED);

/** The run in progress when the page was last closed, or null. */
function loadRun() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !isCount(s.table) || s.table >= TABLES.length || !isCount(s.score)) return null;
    if (!isCount(s.balls) || !within(s.balls, 1, MAX_BALLS) || !within(s.saver, 0, SAVER) || !isBall(s.ball)) return null;
    if (!Array.isArray(s.lit) || s.lit.length !== TABLES[s.table].lamps.length) return null;
    if (!s.lit.every((on) => typeof on === 'boolean') || !s.lit.includes(false)) return null;

    const run = newRun(s.table, s.score, s.balls);
    run.lit = s.lit;
    run.saver = s.saver;
    run.saved = s.saved === true;
    if (!s.ball.held) {
        const { x, y, vx, vy } = s.ball;
        run.ball = { x, y, vx, vy, held: false, out: s.ball.out === true };
    }
    return run;
}

const loadMute = () => store.get(MUTE_KEY) === '1';
const saveMute = (on) => store.set(MUTE_KEY, on ? '1' : '0');
