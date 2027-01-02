// Four Anchors: everything the browser remembers. Whatever is read back
// is checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'four-anchors-topfive';
const NAME_KEY = 'four-anchors-name';
const REACHED_KEY = 'four-anchors-reached';
const VOYAGE_KEY = 'four-anchors-voyage';
const RECORD_KEY = 'connect-four-score'; // the first version's key, still counting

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

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, score, place) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, place });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** Games ever won by each side against the computer, and drawn: { red, yellow, draws }. */
function loadRecord() {
    const raw = store.getJson(RECORD_KEY) || {};
    const count = (n) => (isCount(n) ? n : 0);
    return { red: count(raw.red), yellow: count(raw.yellow), draws: count(raw.draws) };
}

/** Counts one more game: 'red', 'yellow' or 'draws'. */
function addToRecord(kind) {
    const record = loadRecord();
    record[kind]++;
    store.set(RECORD_KEY, JSON.stringify(record));
}

/** The last place that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isPlace(n) ? n : 1;
}

function reach(place) {
    if (place > loadReached()) store.set(REACHED_KEY, place);
}

/** The position in a save, or null if it is not one that can be played on. */
function savedPosition({ place, cells, turn }) {
    if (typeof cells !== 'string' || !/^[0-3]{42}$/.test(cells) || (turn !== RED && turn !== YELLOW)) return null;
    const start = makePosition(PLACES[place - 1]);
    const pos = makePosition({ rows: [cells], turn });
    const count = (side) => pos.cells.filter((v) => v === side).length;
    const [mine, theirs] = [count(start.turn), count(other(start.turn))];
    const possible = pos.cells.every((v, i) => (v === ROCK) === (start.cells[i] === ROCK)) // the same rocks
        && pos.cells.every((v, i) => !v || i + COLS >= pos.cells.length || pos.cells[i + COLS]) // nothing floats
        && mine === theirs + (turn === start.turn ? 0 : 1); // and the turns were taken fairly
    return possible && outcome(pos) === EMPTY ? pos : null;
}

/**
 * The voyage under way, or null. `cells` and `turn` hold the game being
 * played, if one is; `ended` marks a voyage whose score is not yet signed.
 */
function loadVoyage() {
    const j = store.getJson(VOYAGE_KEY);
    if (!j || !isPlace(j.place) || !isCount(j.score) || !isCount(j.helps)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    if (j.cells !== undefined && !savedPosition(j)) return null;
    const { place, score, helps, tries, cells, turn, ended } = j;
    return { place, score, helps, tries, cells, turn, ended: Boolean(ended) };
}

function saveVoyage(j) {
    store.set(VOYAGE_KEY, JSON.stringify(j));
}
