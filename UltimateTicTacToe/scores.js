// Ultimate Tic-Tac-Toe: everything the browser remembers. Whatever is read back
// is checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'uttt-topfive';
const NAME_KEY = 'uttt-name';
const REACHED_KEY = 'uttt-reached';
const JOURNEY_KEY = 'uttt-journey';
const RECORD_KEY = 'uttt-score'; // the first version's key, still counting

const TOP = 5;
const TRIES = 3;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Player';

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
const isRound = (n) => isCount(n) && n >= 1 && n <= ROUNDS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, round }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isRound(s.round))
        .map(({ name, score, round }) => ({ name: cleanName(name), score, round }))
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
function addScore(name, score, round) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, round });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** Games ever won by each side against the computer, and drawn: { x, o, draws }. */
function loadRecord() {
    const raw = store.getJson(RECORD_KEY) || {};
    const count = (n) => (isCount(n) ? n : 0);
    return { x: count(raw.x), o: count(raw.o), draws: count(raw.draws) };
}

/** Counts one more game: 'x', 'o' or 'draws'. */
function addToRecord(kind) {
    const record = loadRecord();
    record[kind]++;
    store.set(RECORD_KEY, JSON.stringify(record));
}

/** The last round that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isRound(n) ? n : 1;
}

function reach(round) {
    if (round > loadReached()) store.set(REACHED_KEY, round);
}

/** The position in a save, or null if it is not one that can be played on. */
function savedPosition({ round, cells, active, turn }) {
    if (typeof cells !== 'string' || !/^[012]{81}$/.test(cells)) return null;
    if ((turn !== X && turn !== O) || !Number.isInteger(active)) return null;
    const marks = Array.from({ length: 9 }, (_, b) => cells.slice(b * 9, b * 9 + 9));
    const pos = makePosition({ marks, closed: ROUNDS[round - 1].closed, active, turn });
    return outcome(pos) === EMPTY && (active === ANY || pos.boards[active] === EMPTY) ? pos : null;
}

/**
 * The journey under way, or null. `cells`, `active` and `turn` hold the game being
 * played, if one is; `ended` marks a journey whose score is not yet signed.
 */
function loadJourney() {
    const j = store.getJson(JOURNEY_KEY);
    if (!j || !isRound(j.round) || !isCount(j.score) || !isCount(j.helps)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    if (j.cells !== undefined && !savedPosition(j)) return null;
    const { round, score, helps, tries, cells, active, turn, ended } = j;
    return { round, score, helps, tries, cells, active, turn, ended: Boolean(ended) };
}

function saveJourney(j) {
    store.set(JOURNEY_KEY, JSON.stringify(j));
}
