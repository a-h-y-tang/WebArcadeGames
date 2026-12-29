// Shepherd's Sling: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'pooyan-best'; // an earlier name; kept so old bests count
const REACHED_KEY = 'shepherdssling-reached';
const SCORES_KEY = 'shepherdssling-scores';
const PENDING_KEY = 'shepherdssling-pending';
const NAME_KEY = 'shepherdssling-name';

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

/** The top five, best first: { name, score, fold }, with fold counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.fold) && s.fold >= 1 && s.fold <= FOLDS.length)
        .map(({ name, score, fold }) => ({ name: cleanName(name), score, fold }))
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
function addScore(name, points, foldNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, fold: foldNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

function loadBest() {
    const old = Number(store.get(BEST_KEY));
    const [first] = loadScores();
    return Math.max(isCount(old) ? old : 0, first ? first.score : 0);
}

/** How many folds are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= FOLDS.length ? n : 1;
}

let noted = false; // this tab has a score noted; another tab's is left alone

/** Notes the score of a game that may never be come back to. */
function notePending(points, foldNumber) {
    noted = true;
    store.set(PENDING_KEY, JSON.stringify({ score: points, fold: foldNumber }));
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
    if (isCount(left.score) && isCount(left.fold) && left.fold >= 1 && left.fold <= FOLDS.length) {
        addScore(store.get(NAME_KEY), left.score, left.fold);
    }
    store.set(PENDING_KEY, '');
}
bankPending();
