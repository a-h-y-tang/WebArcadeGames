// Lamp unto My Feet: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'lasermaze-best';          // the game's first name; kept so old saves count
const PROGRESS_KEY = 'lasermaze-progress';
const RUN_KEY = 'lampuntomyfeet-run';
const SCORES_KEY = 'lampuntomyfeet-scores';
const NAME_KEY = 'lampuntomyfeet-name';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Pilgrim';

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

// --- Best turns and unlocked boards ----------------------------------------

/** { board number: fewest turns }, for boards solved without a hint. */
function loadBests() {
    const saved = store.getObject(BEST_KEY);
    const raw = saved && !Array.isArray(saved) ? saved : {};
    const out = {};
    LEVELS.forEach((lv, i) => {
        const best = raw[i + 1];
        if (isCount(best) && best >= lv.par) out[i + 1] = best;
    });
    return out;
}

/**
 * The highest board number open, or one more than there are once the last is
 * solved. The game used to end at board eight, so a best there opens the ninth.
 */
function loadProgress(bests) {
    const stored = Number(store.get(PROGRESS_KEY));
    const solved = Math.max(0, ...Object.keys(bests).map(Number));
    const open = Number.isInteger(stored) && stored >= 1 ? Math.min(stored, LEVELS.length + 1) : 1;
    return Math.max(open, solved + 1);
}

// --- The journey in hand ----------------------------------------------------

const newRun = () => ({ level: 0, points: 0, ms: 0, moves: 0, hints: 0, states: '', over: false });

function loadRun() {
    const raw = store.getObject(RUN_KEY);
    if (!raw) return null;
    const run = Object.fromEntries(Object.keys(newRun()).map((k) => [k, raw[k]]));
    const counts = [run.level, run.points, run.moves, run.hints].every(isCount);
    const sane = counts && Number.isFinite(run.ms) && run.ms >= 0
        && typeof run.over === 'boolean' && typeof run.states === 'string'
        && run.level <= (run.over ? LEVELS.length : LEVELS.length - 1)
        && run.points <= run.level * 100;
    return sane ? run : null;
}

const saveRun = (run) => store.set(RUN_KEY, JSON.stringify(run));
const clearRun = () => store.remove(RUN_KEY);

// --- High scores -------------------------------------------------------------

/** Most points first; between equals the quicker journey, then the older. */
const byRank = (a, b) => b.score - a.score || a.ms - b.ms;

function cleanName(text) {
    const letters = [...String(text).replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

function loadScores() {
    const raw = store.getObject(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && Number.isFinite(s.ms) && s.ms >= 0)
        .map(({ name, score, ms }) => ({ name: cleanName(name), score, ms }))
        .sort(byRank)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1 if it would not. */
function rankOf(score, ms) {
    if (!(score > 0)) return -1;
    const ahead = loadScores().filter((s) => byRank(s, { score, ms }) <= 0).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, score, ms) {
    const rank = rankOf(score, ms);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, ms: Math.round(ms) });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

function clock(ms) {
    const s = Math.floor(ms / 1000);
    const two = (n) => String(n).padStart(2, '0');
    const h = Math.floor(s / 3600);
    const m = Math.floor(s / 60) % 60;
    return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
