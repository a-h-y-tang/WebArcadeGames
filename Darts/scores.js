// Jonathan's Arrows: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

// The game was first called Darts; the keys keep that name so old bests count.
const BEST_KEY = 'darts-best';       // fewest arrows to finish Classic 501
const FIELD_KEY = 'darts-field';     // furthest field reached, from 1
const SCORES_KEY = 'darts-scores';
const NAME_KEY = 'darts-name';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Archer';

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

/** A saved whole number from min to max, or `otherwise`. */
function loadNumber(key, min, max, otherwise) {
    const n = Number(store.get(key));
    return Number.isInteger(n) && n >= min && n <= max ? n : otherwise;
}

const loadBest = () => loadNumber(BEST_KEY, 9, Number.MAX_SAFE_INTEGER, null); // 501 takes nine at least
const loadReached = () => loadNumber(FIELD_KEY, 1, FIELDS.length, 1);

/** Keeps a finished Classic 501 if it is the best yet; says whether it was. */
function saveBest(arrows) {
    const best = loadBest();
    if (best !== null && best <= arrows) return false;
    store.set(BEST_KEY, arrows);
    return true;
}

function saveReached(field) {
    if (field > loadReached()) store.set(FIELD_KEY, field);
}

function cleanName(text) {
    const letters = [...String(text).replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

const loadName = () => cleanName(store.get(NAME_KEY) || '');

/** The best five, highest first; between equals the older comes first. */
function loadScores() {
    let raw;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { return []; }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && Number.isSafeInteger(s.score) && s.score > 0
            && Number.isInteger(s.field) && s.field >= 1 && s.field <= FIELDS.length)
        .map(({ name, score, field }) => ({ name: cleanName(name), score, field }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1 if it would not. */
function rankOf(score) {
    if (!(score > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= score).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, score, field) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, field });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    store.set(NAME_KEY, cleanName(name));
    return rank;
}
