// Checkers: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'checkers-scores';
const NAME_KEY = 'checkers-name';
const REACHED_KEY = 'checkers-reached';
const RUN_KEY = 'checkers-run';

const TOP = 5;
const TRIES = 3;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Friend';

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
    getJson(key) {
        try { return JSON.parse(store.get(key)); } catch (_) { return null; }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isTable = (n) => isCount(n) && n >= 1 && n <= TABLES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, table }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isTable(s.table))
        .map(({ name, score, table }) => ({ name: cleanName(name), score, table }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1. Between equals the older stays ahead. */
function rankOf(points) {
    if (!(points > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= points).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its rank, from 0, or -1. */
function addScore(name, score, table) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, table });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The last table that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isTable(n) ? n : 1;
}

function reach(table) {
    if (table > loadReached()) store.set(REACHED_KEY, table);
}

/**
 * The run under way, or null: { table, score, tries, helps, pos, ended }.
 * `pos` is there only once a board has been opened; `ended` marks a run
 * whose score is not yet signed.
 */
function loadRun() {
    const j = store.getJson(RUN_KEY);
    if (!j || !isTable(j.table) || !isCount(j.score) || !isCount(j.helps)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    const run = { table: j.table, score: j.score, tries: j.tries, helps: j.helps, ended: Boolean(j.ended) };
    if (j.cells === undefined) return run;
    const pos = readPosition(j);
    return pos && { ...run, pos };
}

function saveRun(j) {
    if (!j) {
        store.set(RUN_KEY, 'null');
        return;
    }
    const { pos, ...rest } = j;
    store.set(RUN_KEY, JSON.stringify(pos ? { ...rest, cells: pos.cells.join(''), turn: pos.turn } : rest));
}

/** A saved position, or null if it could not be one still being played. */
function readPosition({ cells: text, turn }) {
    if (typeof text !== 'string' || !/^[0-4]{32}$/.test(text) || (turn !== RED && turn !== BLACK)) return null;
    const cells = [...text].map(Number);
    if ([RED, BLACK].some((side) => piecesLeft(cells, side) > MEN)) return null;
    if (cells.some((p, i) => p !== EMPTY && !isKing(p) && isFarRow(p, i))) return null; // it would be a king
    const pos = newPosition(cells, turn);
    return outcome(pos) ? null : pos;
}
