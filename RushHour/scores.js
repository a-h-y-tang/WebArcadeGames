// Little Ships: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BESTS_KEY = 'rushhour-bests';
const PROGRESS_KEY = 'rushhour-progress';
const RUN_KEY = 'rushhour-run';
const SCORES_KEY = 'rushhour-scores';
const NAME_KEY = 'rushhour-name';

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

// --- Best results and open harbours -----------------------------------------

/** { harbour number: fewest moves made }. */
function loadBests() {
    const saved = store.getObject(BESTS_KEY) || {};
    const out = {};
    HARBOURS.forEach(({ aim }, level) => {
        const moves = saved[level + 1];
        if (isCount(moves) && moves >= aim) out[level + 1] = moves;
    });
    return out;
}

/** The highest harbour number open. Clearing a harbour opens the one after it. */
function loadProgress(bests) {
    const stored = Number(store.get(PROGRESS_KEY));
    const cleared = Math.max(0, ...Object.keys(bests).map(Number));
    return Math.min(HARBOURS.length, Math.max(isCount(stored) ? stored : 1, cleared + 1));
}

// --- The journey in hand ----------------------------------------------------

/**
 * `level` is the harbour being played, so also the number cleared. `id`
 * and `saves` tell a tab when another has moved the journey on, or ended it.
 */
const newRun = () => ({ id: Math.random().toString(36).slice(2), saves: 0, level: 0, points: 0, ms: 0, board: null, over: false });

/** Makes the saved moves again by the rules. Returns the board, or null if one is wrong. */
function replay(level, saved) {
    if (!saved || !Array.isArray(saved.moves) || !isCount(saved.hints)) return null;
    const board = newBoard(level);
    const legal = saved.moves.every((move) => Array.isArray(move) && slide(board, move[0], move[1]));
    Object.assign(board, { hints: saved.hints, paid: saved.paid === true });
    return legal && !isOut(board.ships) ? board : null;
}

function loadRun() {
    const raw = store.getObject(RUN_KEY);
    if (!raw) return null;
    const { id = '', saves = 0, level, points, ms, board, over } = raw;
    const sane = typeof id === 'string' && isCount(saves) && isCount(level) && isCount(points) && isTime(ms) && typeof over === 'boolean'
        && level <= (over ? HARBOURS.length : HARBOURS.length - 1)
        && points <= HARBOURS.slice(0, level).reduce((sum, _, i) => sum + mostPoints(i), 0);
    return sane ? { id, saves, level, points, ms, over, board: over ? null : replay(level, board) } : null;
}

const isSameSave = (a, b) => a.id === b.id && a.saves === b.saves;

/** Saves the journey, unless what is stored is not the save it came from. Returns whether it did. */
function saveRun(run) {
    const stored = loadRun();
    if (stored ? !isSameSave(stored, run) : run.saves > 0) return false;
    run.saves++;
    const { board, ...rest } = run;
    const saved = board && { moves: board.moves.map(({ id, by }) => [id, by]), hints: board.hints, paid: board.paid };
    store.set(RUN_KEY, JSON.stringify({ ...rest, board: saved }));
    return true;
}

/** Forgets the journey, unless another tab has since begun a new one. */
function clearRun(run) {
    const stored = loadRun();
    if (stored && isSameSave(stored, run)) store.remove(RUN_KEY);
}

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
