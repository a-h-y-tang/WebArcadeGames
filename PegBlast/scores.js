// Peg Blast: everything the browser remembers. Whatever is read back is checked,
// because it can be old, cut short or edited by hand.

const SCORES_KEY = 'peg-blast-scores';
const REACHED_KEY = 'peg-blast-reached';
const NAME_KEY = 'peg-blast-name';
const SAVE_KEY = 'peg-blast-save';
const SOUND_KEY = 'peg-blast-sound';
const OLD_BEST_KEY = 'peg-blast-best'; // from before there was a list, worth the same points

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Trumpeter';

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

/** How many calls are open, from 1. */
const loadReached = () => Math.min(Math.max(loadCount(REACHED_KEY), 1), CALLS.length);

function saveReached(n) {
    if (n > loadReached()) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The name last signed, or '' before anyone has. */
const loadName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five, best first: { name, score, call }, with call counted from 1. */
function loadScores() {
    const raw = store.getJSON(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.call) && within(s.call, 1, CALLS.length))
        .map(({ name, score, call }) => ({ name: cleanName(name), score, call }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

const saveScores = (list) => store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, call) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return -1;
    list.splice(rank, 0, { name: cleanName(name), score, call });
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

const loadSound = () => store.get(SOUND_KEY) !== 'off';
const saveSound = (on) => store.set(SOUND_KEY, on ? 'on' : 'off');

/** Keeps the run just as it stands, with any ball in flight, so closing the page never wins one back. */
function saveRun(run) {
    const ids = (pegs) => pegs.map((p) => p.id);
    store.set(SAVE_KEY, JSON.stringify({ ...run, pegs: ids(run.pegs), lit: ids(run.pegs.filter((p) => p.lit)) }));
}

const clearRun = () => store.remove(SAVE_KEY);

/** A copy of a stored ball, or null if it is not one. */
function readBall(b) {
    if (!b || !b.rest || !within(b.age, 0, SHOT_LIMIT) || !within(b.rest.age, 0, b.age)) return null;
    if (![b, b.rest].every(({ x, y }) => within(x, 0, W) && within(y, 0, H + BALL_R))) return null;
    if (!within(Math.hypot(b.vx, b.vy), 0, 2 * MAX_SPEED)) return null;
    const { x, y, vx, vy, age, rest } = b;
    return { x, y, vx, vy, age, rest: { x: rest.x, y: rest.y, age: rest.age } };
}

/** The run in progress when the page was last closed, or null. */
function loadRun() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !isCount(s.call) || s.call >= CALLS.length || !isCount(s.score) || !isCount(s.balls)) return null;
    if (!within(s.aim, -AIM_LIMIT, AIM_LIMIT) || !Array.isArray(s.pegs) || !Array.isArray(s.lit)) return null;
    if (!s.bucket || !within(s.bucket.x, BUCKET.w / 2, W - BUCKET.w / 2) || Math.abs(s.bucket.dir) !== 1) return null;

    const standing = new Set(s.pegs);
    const lit = new Set(s.lit);
    const run = newRun(s.call, s.score);
    run.pegs = run.pegs.filter((p) => standing.has(p.id));
    if (run.pegs.length !== s.pegs.length || ![...lit].every((id) => standing.has(id))) return null;
    for (const p of run.pegs) p.lit = lit.has(p.id);
    run.balls = s.balls;
    run.aim = s.aim;
    run.bucket = { x: s.bucket.x, dir: s.bucket.dir };
    if (s.ball) {
        run.ball = readBall(s.ball);
        return run.ball && run;
    }
    // Between shots nothing is lit, and there is something left to do.
    return lit.size || !run.balls || !goldLeft(run) ? null : run;
}
