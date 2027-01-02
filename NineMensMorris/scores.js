// Nine Men's Morris: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'ninemensmorris-scores';
const NAME_KEY = 'ninemensmorris-name';
const REACHED_KEY = 'ninemensmorris-reached';
const JOURNEY_KEY = 'ninemensmorris-journey';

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
const isPlace = (n) => isCount(n) && n >= 1 && n <= PLACES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, place }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isPlace(s.place))
        .map(({ name, score, place }) => ({ name: cleanName(name), score, place }))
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
function addScore(name, score, place) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, place });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The last place that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isPlace(n) ? n : 1;
}

function reach(place) {
    if (place > loadReached()) store.set(REACHED_KEY, place);
}

/**
 * The journey under way, or null: { place, score, tries, helps, pos, ended }.
 * `pos` is there only once a board has been opened; `ended` marks a journey
 * whose score is not yet signed.
 */
function loadJourney() {
    const j = store.getJson(JOURNEY_KEY);
    if (!j || !isPlace(j.place) || !isCount(j.score) || !isCount(j.helps)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    const journey = { place: j.place, score: j.score, tries: j.tries, helps: j.helps, ended: Boolean(j.ended) };
    if (j.cells === undefined) return journey;
    const pos = readPosition(BOARDS[PLACES[j.place - 1].board], j);
    return pos && { ...journey, pos };
}

function saveJourney(j) {
    if (!j) {
        store.set(JOURNEY_KEY, 'null');
        return;
    }
    const { pos, ...rest } = j;
    store.set(JOURNEY_KEY, JSON.stringify(pos
        ? { ...rest, cells: pos.cells.join(''), hand: pos.hand.slice(1), turn: pos.turn }
        : rest));
}

/** A saved position, or null if it could not be one still being played on this board. */
function readPosition(board, { cells, hand, turn }) {
    if (typeof cells !== 'string' || cells.length !== board.points.length || !/^[012]+$/.test(cells)) return null;
    if (!Array.isArray(hand) || hand.length !== 2 || !hand.every(isCount)) return null;
    if (turn !== WHITE && turn !== BLACK) return null;
    const pos = { cells: [...cells].map(Number), hand: [0, ...hand], turn, trail: [] };
    if ([WHITE, BLACK].some((side) => stonesLeft(pos, side) > board.men)) return null;
    return outcome(board, pos) ? null : pos;
}
