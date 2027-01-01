// Hedge of Thorns: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'hedgeofthorns-scores';
const NAME_KEY = 'hedgeofthorns-name';
const REACHED_KEY = 'hedgeofthorns-reached';
const JOURNEY_KEY = 'hedgeofthorns-journey';

const TOP = 5;
const TRIES = 3;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Traveller';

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

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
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

/**
 * The journey under way, or null. `board` is there only once this field has been
 * opened; `ended` marks one whose score is not yet signed.
 */
function loadJourney() {
    const j = store.getJson(JOURNEY_KEY);
    if (!j || !isField(j.field) || !isCount(j.score) || !isCount(j.helps)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    if (j.board !== undefined && !unpackPosition(j.field, j.board)) return null;
    const { field, score, helps, tries, board, ended } = j;
    return { field, score, helps, tries, board, ended: Boolean(ended) };
}

function saveJourney(j) {
    store.set(JOURNEY_KEY, JSON.stringify(j));
}

/** A position as it is saved. The old hedges are left out: they belong to the field. */
function packPosition(pos) {
    return {
        at: pos.at.slice(), turn: pos.turn,
        planted: pos.hedges.filter((h) => h.by >= 0).map((h) => `${h.o}${h.r}${h.c}${h.by}`),
    };
}

/** Rebuilds a saved position, checking each hedge as if it were planted now. Null if anything is wrong. */
function unpackPosition(field, saved) {
    if (!saved || !Array.isArray(saved.at) || !Array.isArray(saved.planted)) return null;
    const pos = newPosition(FIELDS[field - 1]);
    const [you, them] = saved.at;
    if (![you, them].every((i) => isCount(i) && i < pos.size ** 2) || you === them) return null;
    // Stand them where they were first: a hedge may since have shut off the square they started on.
    pos.at = [you, them];
    for (const text of saved.planted) {
        if (typeof text !== 'string' || !/^[hv]\d\d[01]$/.test(text)) return null;
        pos.turn = Number(text[3]);
        const hedge = parseHedge(text);
        if (!canPlant(pos, hedge)) return null;
        playMove(pos, hedge);
    }
    if (saved.turn !== YOU && saved.turn !== THEM) return null;
    pos.turn = saved.turn;
    return winnerOf(pos) < 0 && distance(pos, YOU) >= 0 && distance(pos, THEM) >= 0 ? pos : null;
}
