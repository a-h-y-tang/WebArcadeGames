// Prepare the Way: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'marbleloop-best'; // from when the game was Marble Loop, so old bests count
const REACHED_KEY = 'marbleloop-reached';
const SCORES_KEY = 'marbleloop-scores';
const NAME_KEY = 'marbleloop-name';

const TOP = 5;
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
            memory.set(key, value);
        }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

function cleanName(text) {
    const letters = [...String(text ?? '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The high scores, best first; between equals the older comes first. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged: start again */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && Number.isInteger(s.road) && s.road >= 1 && s.road <= ROADS.length)
        .map(({ name, score, road }) => ({ name: cleanName(name), score, road }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1 if it would not. */
function rankOf(points) {
    if (!(points > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= points).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, points, road) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, road });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

function loadBest() {
    const saved = Number(store.get(BEST_KEY));
    const top = loadScores()[0];
    return Math.max(isCount(saved) ? saved : 0, top ? top.score : 0);
}

/** How many roads may be started from the menu: 1 to 12. */
function loadReached() {
    const saved = Number(store.get(REACHED_KEY));
    return Number.isInteger(saved) ? Math.min(ROADS.length, Math.max(1, saved)) : 1;
}
