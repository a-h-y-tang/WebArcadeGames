// Dots and Boxes: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'dotsandboxes-scores';
const NAME_KEY = 'dotsandboxes-name';
const REACHED_KEY = 'dotsandboxes-reached';
const JOURNEY_KEY = 'dotsandboxes-journey';
const PAIR_KEY = 'dotsandboxes-pair';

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
const isField = (n) => isCount(n) && n >= 1 && n <= FIELDS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, field }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isField(s.field))
        .map(({ name, score, field }) => ({ name: cleanName(name), score, field }))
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
function addScore(name, score, field) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, field });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** The last field that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isField(n) ? n : 1;
}

function reach(field) {
    if (field > loadReached()) store.set(REACHED_KEY, field);
}

/** The journey under way, or null. `ended` marks one whose score is not yet signed. */
function loadJourney() {
    const j = store.getJson(JOURNEY_KEY);
    if (!j || !isField(j.field) || !isCount(j.score) || !isCount(j.helps)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    const journey = { field: j.field, score: j.score, tries: j.tries, helps: j.helps, ended: Boolean(j.ended) };
    if (j.pos !== undefined) {
        if (!isPlayable(FIELDS[j.field - 1].board, j.pos)) return null;
        journey.pos = j.pos;
    }
    return journey;
}

const saveJourney = (journey) => store.set(JOURNEY_KEY, JSON.stringify(journey));

/** The two player game left unfinished, or null. */
function loadPair() {
    const pos = store.getJson(PAIR_KEY);
    return isPlayable(PAIR_BOARD, pos) ? pos : null;
}

const savePair = (pos) => store.set(PAIR_KEY, JSON.stringify(pos));

/** Whether this is a position on this board in which every closed box, and no other, has an owner, and some are left. */
function isPlayable(board, pos) {
    const owners = (list, length) => Array.isArray(list) && list.length === length
        && list.every((v) => v === BLUE || v === RED || v === 0);
    return Boolean(pos) && owners(pos.lines, board.lines.length) && owners(pos.boxes, board.boxes.length)
        && (pos.turn === BLUE || pos.turn === RED)
        && pos.boxes.every((owner, b) => Boolean(owner) === !openSides(board, pos, b))
        && !isOver(pos);
}
