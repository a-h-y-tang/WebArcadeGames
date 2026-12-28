// Two Great Lights: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'twogreatlights-scores';
const NAME_KEY = 'twogreatlights-name';
const REACHED_KEY = 'twogreatlights-reached';
const JOURNEY_KEY = 'twogreatlights-journey';

const TOP = 5;
const TRIES = 3;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Stargazer';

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
const isSky = (n) => isCount(n) && n >= 1 && n <= SKIES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, sky }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isSky(s.sky))
        .map(({ name, score, sky }) => ({ name: cleanName(name), score, sky }))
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
function addScore(name, score, sky) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, sky });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The last sky that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isSky(n) ? n : 1;
}

function reach(sky) {
    if (sky > loadReached()) store.set(REACHED_KEY, sky);
}

/**
 * The journey under way, or null. `board` and `turn` are there only once a move
 * has been played in this sky; `ended` marks one whose score is not yet signed.
 */
function loadJourney() {
    const j = store.getJson(JOURNEY_KEY);
    if (!j || !isSky(j.sky) || !isCount(j.score) || !isCount(j.helps)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    if (j.board !== undefined && !isPosition(j)) return null;
    const { sky, score, helps, tries, board, turn, ended } = j;
    return { sky, score, helps, tries, board, turn, ended: Boolean(ended) };
}

function saveJourney(j) {
    store.set(JOURNEY_KEY, JSON.stringify(j));
}

/** Whether a saved board has the clouds of its sky, and a move for whoever's turn it is. */
function isPosition({ board, turn, sky }) {
    if (turn !== SUN && turn !== MOON) return false;
    const { cells } = parseSky(SKIES[sky - 1].map);
    return typeof board === 'string' && board.length === cells.length
        && cells.every((v, i) => (v === CLOUD ? board[i] === '3' : '012'.includes(board[i])))
        && movesFor(Int8Array.from(board, Number), turn).length > 0;
}
