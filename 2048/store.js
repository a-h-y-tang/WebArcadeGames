// 2048: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const SCORES_KEY = '2048-scores';
const GAMES_KEY = '2048-games';
const REACHED_KEY = '2048-reached';
const BOARD_KEY = '2048-board';
const NAME_KEY = '2048-name';
const OLD_BEST_KEY = 'best-2048'; // from before scores were signed

const TOP = 5;
const UNDOS = 3;
const FIRST_OPEN = 2; // Classic and the board after it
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
    /** A saved object, or an empty one. */
    getObject(key) {
        try {
            const value = JSON.parse(store.get(key));
            return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
        } catch (_) {
            return {};
        }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isTile = (n) => isCount(n) && n >= 2 && Number.isInteger(Math.log2(n));

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

// --- Scores ---

/** A board's top five, best first: { name, score, tile }. `tile` is 0 where it is not known. */
function loadScores(id) {
    const list = store.getObject(SCORES_KEY)[id];
    if (!Array.isArray(list)) return [];
    return list
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0)
        .map(({ name, score, tile }) => ({ name: cleanName(name), score, tile: isTile(tile) ? tile : 0 }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in a board's list, from 0, or -1. Between equals the older stays ahead. */
function rankOf(id, score) {
    if (!(score > 0)) return -1;
    const ahead = loadScores(id).filter((s) => s.score >= score).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its rank, from 0, or -1. */
function addScore(id, name, score, tile) {
    const rank = rankOf(id, score);
    if (rank < 0) return -1;
    const list = loadScores(id);
    list.splice(rank, 0, { name: cleanName(name), score, tile });
    store.set(SCORES_KEY, JSON.stringify({ ...store.getObject(SCORES_KEY), [id]: list.slice(0, TOP) }));
    return rank;
}

/** Carries the old version's one best score over to the Classic list, once. */
function importOldBest() {
    if (store.get(SCORES_KEY) !== null) return;
    const best = Number(store.get(OLD_BEST_KEY));
    if (isCount(best) && best > 0) addScore(BOARDS[0].id, DEFAULT_NAME, best, 0);
}

// --- Boards ---

/** How many boards are open. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n <= BOARDS.length ? Math.max(n, FIRST_OPEN) : FIRST_OPEN;
}

function openBoards(count) {
    if (count > loadReached()) store.set(REACHED_KEY, Math.min(count, BOARDS.length));
}

/** The board last chosen. */
const loadBoard = () => Math.max(0, boardIndex(store.get(BOARD_KEY)));

// --- Unfinished games, one for each board ---

function loadGame(index) {
    const { id, board } = BOARDS[index];
    const saved = store.getObject(GAMES_KEY)[id];
    const isTurn = (t) => t && isCount(t.score) && isLayout(board, t.cells);
    if (!isTurn(saved) || !isCount(saved.undos) || saved.undos > UNDOS) return null;
    if (!Array.isArray(saved.past) || saved.past.length > saved.undos || !saved.past.every(isTurn)) return null;
    const { cells, score, undos, past } = saved;
    return { index, cells, score, undos, goalMade: Boolean(saved.goalMade), past };
}

function saveGame({ index, ...rest }) {
    store.set(GAMES_KEY, JSON.stringify({ ...store.getObject(GAMES_KEY), [BOARDS[index].id]: rest }));
}

function forgetGame(index) {
    const { [BOARDS[index].id]: _, ...others } = store.getObject(GAMES_KEY);
    store.set(GAMES_KEY, JSON.stringify(others));
}

/** Whether these could be the tiles on this board: at least one, and none on a stone. */
function isLayout(board, cells) {
    if (!Array.isArray(cells) || cells.length !== board.rows * board.cols) return false;
    const open = new Set(board.open);
    return cells.some(Boolean) && cells.every((v, at) => v === 0 || (open.has(at) && isTile(v)));
}
