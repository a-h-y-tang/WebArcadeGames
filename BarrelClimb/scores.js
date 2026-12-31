// Barrel Climb: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'barrel-climb-best';
const REACHED_KEY = 'barrel-climb-reached';
const SCORES_KEY = 'barrel-climb-scores';
const NAME_KEY = 'barrel-climb-name';
const HIDDEN_KEY = 'barrel-climb-hidden'; // an unfinished game whose page is hidden

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Watchman';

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

/** The top five, best first: { name, score, tower }, with tower counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.tower) && s.tower >= 1 && s.tower <= TOWERS.length)
        .map(({ name, score, tower }) => ({ name: cleanName(name), score, tower }))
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
function addScore(name, points, towerNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, tower: towerNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** Notes an unfinished game, since a phone may drop a hidden page without warning. */
function noteHiddenGame(points, towerNumber) {
    store.set(HIDDEN_KEY, JSON.stringify({ score: points, tower: towerNumber }));
}

function forgetHiddenGame() {
    if (store.get(HIDDEN_KEY)) store.set(HIDDEN_KEY, '');
}

/** Lists a game whose page was dropped, under the last name used. */
function keepHiddenGame() {
    let game = null;
    try { game = JSON.parse(store.get(HIDDEN_KEY) || 'null'); } catch (_) { /* damaged */ }
    forgetHiddenGame();
    if (game && isCount(game.score) && isCount(game.tower) && game.tower >= 1 && game.tower <= TOWERS.length) {
        addScore(store.get(NAME_KEY), game.score, game.tower);
    }
}

function loadBest() {
    const old = Number(store.get(BEST_KEY));
    const [first] = loadScores();
    return Math.max(isCount(old) ? old : 0, first ? first.score : 0);
}

/** How many towers are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= TOWERS.length ? n : 1;
}
