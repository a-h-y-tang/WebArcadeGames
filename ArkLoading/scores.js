// Ark Loading: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const REACHED_KEY = 'ark-loading-reached';
const SCORES_KEY = 'ark-loading-scores';
const GAME_KEY = 'ark-loading-game';
const FEWEST_KEY = 'ark-loading-fewest';
const NAME_KEY = 'ark-loading-name';
const OLD_BEST_KEY = 'sokoban.best.'; // and the room from 0: the first version's records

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
    remove(key) {
        memory.delete(key);
        try { window.localStorage.removeItem(key); } catch (_) { /* nothing was kept there */ }
    },
    read(key) {
        try { return JSON.parse(this.get(key)); } catch (_) { return null; } // damaged
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isRoom = (n) => isCount(n) && n >= 1 && n <= ROOMS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, room }, with room counted from 1. */
function loadScores() {
    const raw = store.read(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isRoom(s.room))
        .map(({ name, score, room }) => ({ name: cleanName(name), score, room }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1. Between equals the older stays ahead. */
function rankOf(points) {
    if (!(points > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= points).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, points, room) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, room });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** How many rooms are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isRoom(n) ? n : 1;
}

/** The fewest moves each room was ever loaded in, or 0. Records of the first version count. */
function loadFewest() {
    const raw = store.read(FEWEST_KEY);
    return ROOMS.map(({ aim }, i) => {
        const old = store.get(OLD_BEST_KEY + i);
        const kept = [Array.isArray(raw) ? raw[i] : 0, Number(old)].filter((n) => isCount(n) && n >= aim);
        return kept.length ? Math.min(...kept) : 0;
    });
}

function keepFewest(room, moves) {
    const list = loadFewest();
    const before = list[room - 1];
    if (before && before <= moves) return;
    list[room - 1] = moves;
    store.set(FEWEST_KEY, JSON.stringify(list));
}

/**
 * The game as it was last saved, or null: { room, score }, with { spent, path } too if
 * the room was begun, or `ended` if it is over and only its score is still to be
 * entered. The path itself is checked when play goes on.
 */
function savedGame() {
    const saved = store.read(GAME_KEY);
    if (!saved || !isRoom(saved.room)) return null;
    let most = 0;
    for (let n = 1; n < saved.room + (saved.ended ? 1 : 0); n++) most += worthOf(n);
    return isCount(saved.score) && saved.score <= most ? saved : null;
}

/** The game left halfway, or null. */
function loadGame() {
    const saved = savedGame();
    return saved && !saved.ended ? saved : null;
}

/** Enters the score of a game that ended, if the page closed before it was signed. */
function enterEndedGame() {
    const saved = savedGame();
    if (!saved || !saved.ended) return;
    addScore(store.get(NAME_KEY), saved.score, saved.room);
    store.remove(GAME_KEY);
}
