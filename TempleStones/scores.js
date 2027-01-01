// Temple Stones: everything the browser remembers. Whatever is read back is
// checked, because it can be old, cut short or edited by hand.

const SCORES_KEY = 'temple-stones-scores';
const NAME_KEY = 'temple-stones-name';
const REACHED_KEY = 'temple-stones-reached';
const GAME_KEY = 'temple-stones-game';
// Where earlier versions kept a single best score, newest first.
const OLD_BEST_KEYS = ['temple-stones-best', 'tetris-best'];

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
        try { window.localStorage.removeItem(key); } catch (_) { /* nothing was kept */ }
    },
};

/** What was saved under a key, or null if there is nothing there that can be read. */
function load(key) {
    try { return JSON.parse(store.get(key)); } catch (_) { return null; }
}
const save = (key, value) => store.set(key, JSON.stringify(value));

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/**
 * The top five, best first: { name, score, course }. Course 0 means the score
 * is older than the list, from when no course was kept with it.
 */
function loadScores() {
    if (store.get(SCORES_KEY) === null) return oldBest();
    const saved = load(SCORES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.course) && s.course <= MAX_LEVEL)
        .map(({ name, score, course }) => ({ name: cleanName(name), score, course }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** The best score of an earlier version, which counted points the same way. */
function oldBest() {
    for (const key of OLD_BEST_KEYS) {
        const score = Number(store.get(key));
        if (isCount(score) && score > 0) return [{ name: 'Earlier best', score, course: 0 }];
    }
    return [];
}

const bestScore = () => (loadScores()[0] || { score: 0 }).score;

/** Adds a score if it makes the list. Returns its place, from 0, or -1. A tie goes to the older. */
function addScore(points, course) {
    const list = loadScores();
    const place = list.filter((s) => s.score >= points).length;
    if (!(points > 0) || place >= TOP) return -1;
    list.splice(place, 0, { name: lastName(), score: points, course });
    save(SCORES_KEY, list.slice(0, TOP));
    return place;
}

/** Signs the score at a place, unless another tab has since put a different one there. */
function signScore(place, points, name) {
    const list = loadScores();
    if (!list[place] || list[place].score !== points) return;
    list[place].name = cleanName(name);
    save(SCORES_KEY, list);
    store.set(NAME_KEY, list[place].name);
}

const lastName = () => cleanName(store.get(NAME_KEY));

/** The furthest course reached; a game can be started from any up to it. */
function loadReached() {
    const n = load(REACHED_KEY);
    return isCount(n) && n >= 1 && n <= MAX_LEVEL ? n : 1;
}

function addReached(level) {
    if (level > loadReached()) save(REACHED_KEY, level);
}
