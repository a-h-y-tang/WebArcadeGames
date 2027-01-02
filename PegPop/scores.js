// Peg Pop: everything the browser remembers. Whatever is read back is checked,
// because it can be old, cut short or edited by hand.

const SCORES_KEY = 'pegpop-scores';
const REACHED_KEY = 'pegpop-reached';
const NAME_KEY = 'pegpop-name';
const SAVE_KEY = 'pegpop-save';
const OLD_BEST_KEY = 'pegpop-best'; // from before there was a list, worth the same points

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Camper';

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

/** How many camps are open, from 1. */
const loadReached = () => Math.min(Math.max(loadCount(REACHED_KEY), 1), CAMPS.length);

function saveReached(n) {
    if (n > loadReached()) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The name last signed, or '' before anyone has. */
const loadName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five, best first: { name, score, camp }, with camp counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.camp) && within(s.camp, 1, CAMPS.length))
        .map(({ name, score, camp }) => ({ name: cleanName(name), score, camp }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const saveScores = (list) => store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, camp) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return -1;
    list.splice(rank, 0, { name: cleanName(name), score, camp });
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

/** Keeps the run just as it stands, with any ball in flight, so closing the page never wins one back. */
const saveRun = (run) => store.set(SAVE_KEY, JSON.stringify({ ...run, pegs: run.pegs.map((p) => p.id) }));

const clearRun = () => store.remove(SAVE_KEY);

const isBall = (b) => b && within(b.x, 0, W) && within(b.y, 0, H + BALL_R) && within(b.age, 0, SHOT_LIMIT)
    && Number.isFinite(b.vx) && Number.isFinite(b.vy);

/** The run in progress when the page was last closed, or null. */
function loadRun() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !isCount(s.camp) || s.camp >= CAMPS.length || !isCount(s.score) || !isCount(s.balls)) return null;
    if (!within(s.aim, -AIM_LIMIT, AIM_LIMIT) || !Array.isArray(s.pegs)) return null;
    if (!s.basket || !within(s.basket.x, 0, W - BASKET.w) || Math.abs(s.basket.dir) !== 1) return null;

    const ids = new Set(s.pegs);
    const pegs = CAMPS[s.camp].pegs.filter((p) => ids.has(p.id));
    if (pegs.length !== s.pegs.length) return null; // unknown or repeated pegs

    const run = {
        camp: s.camp, score: s.score, balls: s.balls, aim: s.aim, pegs, ball: null,
        basket: { x: s.basket.x, dir: s.basket.dir },
    };
    if (s.ball) {
        if (!isBall(s.ball)) return null;
        const { x, y, vx, vy, age } = s.ball;
        run.ball = { x, y, vx, vy, age };
    } else if (run.balls === 0 || brassLeft(run) === 0) {
        return null; // already over
    }
    return run;
}
