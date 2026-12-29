// Seedtime and Harvest: everything the browser remembers. Whatever is read back
// is checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'mancala-scores';
const NAME_KEY = 'mancala-name';
const REACHED_KEY = 'mancala-reached';
const JOURNEY_KEY = 'mancala-journey';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Friend';
const START_TRIES = 3;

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
    json(key) {
        try { return JSON.parse(this.get(key)); } catch (_) { return null; }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isField = (n) => isCount(n) && n >= 1 && n <= FIELDS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

const lastName = () => cleanName(store.get(NAME_KEY));

/** The top five, best first: { name, score, field }. */
function loadScores() {
    const raw = store.json(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isField(s.field))
        .map(({ name, score, field }) => ({ name: cleanName(name), score, field }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Adds a score under the last name used, if it makes the list. Returns its place, from 0, or -1. */
function addScore(score, field) {
    if (!(score > 0)) return -1;
    const list = loadScores();
    const place = list.filter((s) => s.score >= score).length; // between equals the older stays ahead
    if (place >= TOP) return -1;
    list.splice(place, 0, { name: lastName(), score, field });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return place;
}

/** Puts a name to a score already in the list, and remembers it for next time. */
function signScore(place, text) {
    const list = loadScores();
    if (!list[place]) return;
    list[place].name = cleanName(text);
    store.set(SCORES_KEY, JSON.stringify(list));
    store.set(NAME_KEY, list[place].name);
}

/** The last field that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isField(n) ? n : 1;
}

function saveJourney(j) {
    store.set(JOURNEY_KEY, JSON.stringify(j));
}

/** The journey left unfinished, or null. */
function loadJourney() {
    const j = store.json(JOURNEY_KEY);
    if (!j || !isField(j.field) || !isCount(j.score) || !isCount(j.helps)) return null;
    if (!isCount(j.tries) || j.tries < 1 || j.tries > START_TRIES) return null;
    if (!['play', 'won', 'lost', 'tied'].includes(j.phase)) return null;
    const { field, score, tries, helps, phase, turn, board } = j;
    if (phase === 'play') {
        if (turn !== 1 && turn !== 2) return null;
        if (!Array.isArray(board) || board.length !== 14 || !board.every(isCount)) return null;
        const seeds = (b) => b.reduce((a, n) => a + n, 0);
        if (seeds(board) !== seeds(newBoard(FIELDS[field - 1].furrows))) return null;
        if (!legalMoves(board, 1).length || !legalMoves(board, 2).length) return null;
    }
    return { field, score, tries, helps, phase, turn, board };
}
