// Ophir Gold: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const BEST_KEY = 'goldrunner-best'; // an early working name, kept so that old scores are
const REACHED_KEY = 'ophir-gold-reached';
const SCORES_KEY = 'ophir-gold-scores';
const NAME_KEY = 'ophir-gold-name';
const HIDDEN_KEY = 'ophir-gold-hidden'; // an unfinished game whose page is hidden

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Miner';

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

/** The top five, best first: { name, score, mine }, with mine counted from 1. */
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.mine) && s.mine >= 1 && s.mine <= MINES.length)
        .map(({ name, score, mine }) => ({ name: cleanName(name), score, mine }))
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
function addScore(name, points, mineNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, mine: mineNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}

/** Notes an unfinished game, since a phone may drop a hidden page without warning. */
function noteHiddenGame(points, mineNumber) {
    store.set(HIDDEN_KEY, JSON.stringify({ score: points, mine: mineNumber }));
}

function forgetHiddenGame() {
    if (store.get(HIDDEN_KEY)) store.set(HIDDEN_KEY, '');
}

/** Lists a game whose page was dropped, under the last name used. */
function keepHiddenGame() {
    let game = null;
    try { game = JSON.parse(store.get(HIDDEN_KEY) || 'null'); } catch (_) { /* damaged */ }
    forgetHiddenGame();
    if (game && isCount(game.score) && isCount(game.mine) && game.mine >= 1 && game.mine <= MINES.length) {
        addScore(store.get(NAME_KEY), game.score, game.mine);
    }
}

function loadBest() {
    const old = Number(store.get(BEST_KEY));
    const [first] = loadScores();
    return Math.max(isCount(old) ? old : 0, first ? first.score : 0);
}

/** How many mines are open, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isCount(n) && n >= 1 && n <= MINES.length ? n : 1;
}
