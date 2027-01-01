// Stone upon Stone: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'tower-of-hanoi-best'; // the game's first name; kept so old bests count
const SCORES_KEY = 'stoneuponstone-scores';
const REACHED_KEY = 'stoneuponstone-reached';
const SAVE_KEY = 'stoneuponstone-save';
const NAME_KEY = 'stoneuponstone-name';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Builder';
const MIN_STONES = 3;
const MAX_STONES = 8;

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
        // If it cannot be removed, remember that it is gone.
        try { window.localStorage.removeItem(key); } catch (_) { memory.set(key, null); }
    },
    json(key) {
        try { return JSON.parse(store.get(key)); } catch (_) { return null; }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, course }, with course counted from 1. */
function loadScores() {
    const raw = store.json(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.course) && s.course >= 1 && s.course <= COURSES.length)
        .map(({ name, score, course }) => ({ name: cleanName(name), score, course }))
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
function addScore(name, points, course) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, course });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** How many courses are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= COURSES.length ? n : 1;
}

/** Practice: the fewest moves for each number of stones, { 3: 7, ... }. */
function loadBest() {
    const raw = store.json(BEST_KEY) || {};
    const best = {};
    for (let n = MIN_STONES; n <= MAX_STONES; n++) {
        if (isCount(raw[n]) && raw[n] >= 2 ** n - 1) best[n] = raw[n];
    }
    return best;
}

/**
 * The saved journey, or null. `log` holds the moves that lead to the board, so
 * replaying it both rebuilds the board and proves that it is a legal one.
 */
function loadSave() {
    const s = store.json(SAVE_KEY);
    if (!s || ![s.course, s.total, s.moves, s.hints, s.restarts].every(isCount)) return null;
    if (s.course >= COURSES.length || !Array.isArray(s.log) || s.log.length > s.moves) return null;
    const finished = s.finished === true;
    if (s.total > COURSE_POINTS * (s.course + (finished ? 1 : 0))) return null;
    const course = COURSES[s.course];
    const pegs = startPegs(course);
    for (const move of s.log) {
        if (!Array.isArray(move) || !isLegal(pegs, move[0], move[1], course.road)) return null;
        pegs[move[1]].push(pegs[move[0]].pop());
    }
    if (!finished && pegs[course.places - 1].length === course.stones) return null;
    return { ...s, finished, pegs, log: s.log.map(([from, to]) => [from, to]) };
}
