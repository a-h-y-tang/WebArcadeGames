// Noah's Ark Pairs: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BESTS_KEY = 'noahsarkpairs-bests';
const PROGRESS_KEY = 'noahsarkpairs-progress';
const RUN_KEY = 'noahsarkpairs-run';
const SCORES_KEY = 'noahsarkpairs-scores';
const NAME_KEY = 'noahsarkpairs-name';
const OLD_BEST_KEY = 'memory-match-best';   // from when the game was one board of eight pairs
const OLD_BEST_BOARD = 3;                   // which is now this one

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
const isTime = (n) => Number.isFinite(n) && n >= 0;

// --- Best moves and open boards ---------------------------------------------

/** { board number: fewest moves }. */
function loadBests() {
    const saved = store.getObject(BESTS_KEY) || {};
    const out = {};
    BOARDS.forEach(({ pairs }, i) => {
        const number = i + 1;
        const old = number === OLD_BEST_BOARD ? Number(store.get(OLD_BEST_KEY)) : NaN;
        const valid = [saved[number], old].filter((n) => isCount(n) && n >= pairs);
        if (valid.length) out[number] = Math.min(...valid);
    });
    return out;
}

/** The highest board number open. Clearing a board opens the one after it. */
function loadProgress(bests) {
    const stored = Number(store.get(PROGRESS_KEY));
    const cleared = Math.max(0, ...Object.keys(bests).map(Number));
    return Math.min(BOARDS.length, Math.max(isCount(stored) ? stored : 1, cleared + 1));
}

// --- The voyage in hand -----------------------------------------------------

/** `level` is the board being played, so also the number of boards cleared. */
const newRun = () => ({ level: 0, points: 0, ms: 0, board: null, over: false });

function isBoard(b, level) {
    if (!b || b.level !== level || ![b.deck, b.found, b.seen].every(Array.isArray)) return false;
    const { pairs } = BOARDS[level];
    const places = (list) => list.every((i) => Number.isInteger(i) && i >= 0 && i < pairs * 2)
        && new Set(list).size === list.length;
    const tally = new Map();
    for (const id of b.deck) tally.set(id, (tally.get(id) || 0) + 1);
    const deckOk = b.deck.length === pairs * 2 && tally.size === pairs
        && [...tally].every(([id, n]) => n === 2 && typeof id === 'string' && Object.hasOwn(KINDS, id));
    return deckOk
        && places(b.found) && places(b.seen) && b.found.length < b.deck.length
        && b.deck.every((id, i) => !b.found.includes(i) || b.found.some((j) => j !== i && b.deck[j] === id))
        && (b.first === null || (Number.isInteger(b.first) && b.first in b.deck && !b.found.includes(b.first)))
        && isCount(b.moves) && isCount(b.slips);
}

function loadRun() {
    const raw = store.getObject(RUN_KEY);
    if (!raw) return null;
    const { level, points, ms, board, over } = raw;
    const sane = isCount(level) && isCount(points) && isTime(ms) && typeof over === 'boolean'
        && level <= (over ? BOARDS.length : BOARDS.length - 1)
        && points <= BOARDS.slice(0, level).reduce((sum, b) => sum + b.pairs * PAIR_POINTS, 0);
    if (!sane) return null;
    return { level, points, ms, over, board: !over && isBoard(board, level) ? board : null };
}

const saveRun = (run) => store.set(RUN_KEY, JSON.stringify(run));
const clearRun = () => store.remove(RUN_KEY);

// --- High scores -------------------------------------------------------------

/** Most points first; between equals the quicker voyage, then the older. */
const byRank = (a, b) => b.score - a.score || a.ms - b.ms;

function cleanName(text) {
    const letters = [...String(text).replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

function loadScores() {
    const raw = store.getObject(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isTime(s.ms))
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
    list.splice(rank, 0, { name: cleanName(name), score, ms });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}
