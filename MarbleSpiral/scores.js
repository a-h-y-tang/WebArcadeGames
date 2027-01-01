// Threefold Cord: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'marble-spiral-best'; // an earlier name; kept so old bests count
const REACHED_KEY = 'marble-spiral-reached';
const SCORES_KEY = 'marble-spiral-scores';
const PENDING_KEY = 'marble-spiral-pending';
const NAME_KEY = 'marble-spiral-name';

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
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, work }, with work counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.work) && s.work >= 1 && s.work <= WORKS.length)
        .map(({ name, score, work }) => ({ name: cleanName(name), score, work }))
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
function addScore(name, points, workNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, work: workNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

function loadBest() {
    const old = Number(store.get(BEST_KEY));
    const [first] = loadScores();
    return Math.max(isCount(old) ? old : 0, first ? first.score : 0);
}

/** How many works are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= WORKS.length ? n : 1;
}

let noted = false; // this tab has a score noted; another tab's is left alone

/** Notes the score of a game that may never be come back to. */
function notePending(points, workNumber) {
    noted = true;
    store.set(PENDING_KEY, JSON.stringify({ score: points, work: workNumber }));
}

function forgetPending() {
    if (noted) store.set(PENDING_KEY, '');
    noted = false;
}

/** A phone can kill a hidden tab without a word: a score noted then is kept now. */
function bankPending() {
    let left = null;
    try { left = JSON.parse(store.get(PENDING_KEY)); } catch (_) { /* empty or damaged */ }
    if (!left) return;
    if (isCount(left.score) && isCount(left.work) && left.work >= 1 && left.work <= WORKS.length) {
        addScore(store.get(NAME_KEY), left.score, left.work);
    }
    store.set(PENDING_KEY, '');
}
bankPending();
