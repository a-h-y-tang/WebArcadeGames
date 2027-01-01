// Mahjong Solitaire: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const GAME_KEY = 'mahjong-game';
const BOARDS_KEY = 'mahjong-boards';
const OLD_BEST_KEY = 'mahjong-best'; // seconds, from before there were twelve boards
const SCORES_KEY = 'mahjong-scores';
const NAME_KEY = 'mahjong-name';

const TOP = 5;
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
};

/** What was saved under a key, or null if there is nothing there that can be read. */
function load(key) {
    try { return JSON.parse(store.get(key)); } catch (_) { return null; }
}
const save = (key, value) => store.set(key, JSON.stringify(value));

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isBoard = (n) => isCount(n) && n > 0 && n <= BOARDS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, board }. */
function loadScores() {
    const saved = load(SCORES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isBoard(s.board))
        .map(({ name, score, board }) => ({ name: cleanName(name), score, board }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, board) {
    const list = loadScores();
    const place = list.filter((s) => s.score >= score).length;
    if (!score || place >= TOP) return -1;
    list.splice(place, 0, { name: cleanName(name), score, board });
    save(SCORES_KEY, list.slice(0, TOP));
    return place;
}

/** Renames the score at a place, unless another tab has since put a different one there. */
function renameScore(place, score, name) {
    const list = loadScores();
    if (!list[place] || list[place].score !== score) return;
    list[place].name = cleanName(name);
    save(SCORES_KEY, list);
}

/** For each of the twelve boards, the best it was cleared with: { score, time }, or null if it has not been. */
function loadBoards() {
    const saved = load(BOARDS_KEY);
    const boards = BOARDS.map((_, i) => {
        const was = Array.isArray(saved) && saved[i];
        return was && isCount(was.score) && isCount(was.time) ? { score: was.score, time: was.time } : null;
    });
    const old = load(OLD_BEST_KEY);
    if (!boards[0] && Number.isFinite(old) && old > 0) boards[0] = { score: 0, time: Math.round(old * 1000) };
    return boards;
}

function addCleared(board, score, time) {
    const boards = loadBoards();
    const was = boards[board - 1];
    boards[board - 1] = was ? { score: Math.max(was.score, score), time: Math.min(was.time, time) } : { score, time };
    save(BOARDS_KEY, boards);
}

/** How many of the twelve boards are open: those cleared, and the next. */
function loadReached() {
    const ahead = loadBoards().indexOf(null);
    return ahead < 0 ? BOARDS.length : ahead + 1;
}
