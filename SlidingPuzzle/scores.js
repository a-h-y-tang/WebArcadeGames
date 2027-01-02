// Pitch the Camp: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const REACHED_KEY = 'sliding-puzzle-reached';
const SCORES_KEY = 'sliding-puzzle-scores';
const JOURNEY_KEY = 'sliding-puzzle-journey';
const NAME_KEY = 'sliding-puzzle-name';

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
        try { window.localStorage.removeItem(key); } catch (_) { /* nothing was kept there */ }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, camp }, with camp counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.camp) && s.camp >= 1 && s.camp <= CAMPS.length)
        .map(({ name, score, camp }) => ({ name: cleanName(name), score, camp }))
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
function addScore(name, points, campNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, camp: campNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

const loadBest = () => (loadScores()[0] || { score: 0 }).score;

/** How many camps are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= CAMPS.length ? n : 1;
}

/**
 * The journey as it was last saved, or null: { camp, score }, with { board, moves,
 * aim } too if a camp was begun, or `ended` if it is over and only its score is
 * still to be entered. The board itself is checked when play goes on.
 */
function savedJourney() {
    let saved = null;
    try { saved = JSON.parse(store.get(JOURNEY_KEY)); } catch (_) { /* damaged */ }
    if (!saved || !isCount(saved.camp) || saved.camp < 1 || saved.camp > CAMPS.length) return null;
    let most = 0;
    for (let n = 1; n < saved.camp + (saved.ended ? 1 : 0); n++) most += worthOf(n);
    return isCount(saved.score) && saved.score <= most ? saved : null;
}

/** The journey left halfway, or null. */
function loadJourney() {
    const saved = savedJourney();
    return saved && !saved.ended ? saved : null;
}

/** Enters the score of a journey that ended, if the page closed before it was signed. */
function enterEndedJourney() {
    const saved = savedJourney();
    if (!saved || !saved.ended) return;
    addScore(store.get(NAME_KEY), saved.score, saved.camp);
    store.remove(JOURNEY_KEY);
}
