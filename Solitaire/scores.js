// Klondike: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const GAME_KEY = 'solitaire.game';
const WINS_KEY = 'solitaire.wins';
const BEST_KEY = 'solitaire.best';
const SCORES_KEY = 'solitaire.scores';
const NAME_KEY = 'solitaire.name';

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

/** What was saved under a key, or null if there is nothing there that can be read. */
function load(key) {
    try { return JSON.parse(store.get(key)); } catch (_) { return null; }
}
const save = (key, value) => store.set(key, JSON.stringify(value));

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isDeal = (n) => isCount(n) && n <= DEALS.length; // 0 is a random deal

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, deal }. */
function loadScores() {
    const saved = load(SCORES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isDeal(s.deal))
        .map(({ name, score, deal }) => ({ name: cleanName(name), score, deal }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, deal) {
    const list = loadScores();
    const place = list.filter((s) => s.score >= score).length;
    if (place >= TOP) return -1;
    list.splice(place, 0, { name: cleanName(name), score, deal });
    save(SCORES_KEY, list.slice(0, TOP));
    return place;
}

/** Renames the score at a place, unless another tab has since put a different one there. */
function renameScore(place, score, name) {
    const list = loadScores();
    if (!list[place] || list[place].score !== score) return;
    list[place].name = cleanName(name);
    save(SCORES_KEY, list);
}

/** The fewest moves each of the twelve deals was won in, or 0 if it has not been won. */
function loadWins() {
    const saved = load(WINS_KEY);
    return DEALS.map((_, i) => (Array.isArray(saved) && isCount(saved[i]) ? saved[i] : 0));
}

/** The fewest moves any game was won in, or 0. The game has kept this since it was first made. */
function loadBest() {
    const saved = load(BEST_KEY);
    return isCount(saved) ? saved : 0;
}

function addWin(deal, moves) {
    const fewest = (old) => (old ? Math.min(old, moves) : moves);
    save(BEST_KEY, fewest(loadBest()));
    if (!deal) return;
    const wins = loadWins();
    wins[deal - 1] = fewest(wins[deal - 1]);
    save(WINS_KEY, wins);
}

/** How many of the twelve deals are open: those won, and the next. */
function loadReached() {
    const ahead = loadWins().indexOf(0);
    return ahead < 0 ? DEALS.length : ahead + 1;
}
