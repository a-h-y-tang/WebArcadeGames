// Gideon's Few: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BESTS_KEY = 'peg-solitaire-bests';
const PROGRESS_KEY = 'peg-solitaire-progress';
const RUN_KEY = 'peg-solitaire-run';
const SCORES_KEY = 'peg-solitaire-scores';
const NAME_KEY = 'peg-solitaire-name';
const OLD_BEST_KEY = 'peg-solitaire-best';  // most pegs removed, when the last board was the only one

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

// --- Best results and open boards -------------------------------------------

/** Whether result `a` beats `b`: fewer jars left, then the last in the centre. */
const isBetter = (a, b) => !b || a.left < b.left || (a.left === b.left && a.centre && !b.centre);

/** { board number: { left, centre } }, the best result on each board. */
function loadBests() {
    const saved = store.getObject(BESTS_KEY) || {};
    const out = {};
    BOARDS.forEach((_, level) => {
        const best = saved[level + 1];
        if (best && isCount(best.left) && best.left >= 1 && best.left < JAR_COUNTS[level]) {
            out[level + 1] = { left: best.left, centre: best.left === 1 && best.centre === true };
        }
    });
    const removed = Number(store.get(OLD_BEST_KEY));
    if (isCount(removed) && removed >= 1 && removed <= 31) {
        const old = { left: 32 - removed, centre: false };
        if (isBetter(old, out[BOARDS.length])) out[BOARDS.length] = old;
    }
    return out;
}

/** The highest board number open. Clearing a board opens the one after it. */
function loadProgress(bests) {
    const stored = Number(store.get(PROGRESS_KEY));
    const cleared = Math.max(0, ...Object.keys(bests).filter((n) => bests[n].left === 1).map(Number));
    return Math.min(BOARDS.length, Math.max(isCount(stored) ? stored : 1, cleared + 1));
}

// --- The journey in hand ----------------------------------------------------

/**
 * `level` is the board being played, so also the number of boards cleared. `id`
 * and `saves` tell a tab when another has moved the journey on, or ended it.
 */
const newRun = () => ({ id: Math.random().toString(36).slice(2), saves: 0, level: 0, points: 0, ms: 0, board: null, over: false });

/** Plays saved jumps again by the rules. Returns the board, or null if one is wrong. */
function replay(level, saved) {
    if (!saved || !Array.isArray(saved.jumps) || !isCount(saved.back) || !isCount(saved.hints)) return null;
    const board = Object.assign(newBoard(level), { back: saved.back, hints: saved.hints, paid: saved.paid === true });
    const legal = saved.jumps.every((jump) => Array.isArray(jump) && makeJump(board, jump[0], jump[1]));
    return legal && jarsLeft(board) > 1 ? board : null;
}

function loadRun() {
    const raw = store.getObject(RUN_KEY);
    if (!raw) return null;
    const { id = '', saves = 0, level, points, ms, board, over } = raw;
    const sane = typeof id === 'string' && isCount(saves) && isCount(level) && isCount(points) && isTime(ms) && typeof over === 'boolean'
        && level <= (over ? BOARDS.length : BOARDS.length - 1)
        && points <= BOARDS.slice(0, level).reduce((sum, _, i) => sum + mostPoints(i), 0);
    return sane ? { id, saves, level, points, ms, over, board: over ? null : replay(level, board) } : null;
}

const isSameSave = (a, b) => a.id === b.id && a.saves === b.saves;

/** Saves the journey, unless what is stored is not the save it came from. Returns whether it did. */
function saveRun(run) {
    const stored = loadRun();
    if (stored ? !isSameSave(stored, run) : run.saves > 0) return false;
    run.saves++;
    const { board, ...rest } = run;
    const { jumps, back, hints, paid } = board || {};
    const saved = board && { jumps: jumps.map(({ from, to }) => [from, to]), back, hints, paid };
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
