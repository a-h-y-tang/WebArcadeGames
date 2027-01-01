// Golf Solitaire: everything the browser remembers. Whatever is read back is checked,
// because a save can be old, cut short or edited by hand.

const GAME_KEY = 'golf-solitaire-game';
const HOLES_KEY = 'golf-solitaire-holes';
const BEST_KEY = 'golf-solitaire-best';
const SCORES_KEY = 'golf-solitaire-scores';
const NAME_KEY = 'golf-solitaire-name';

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
const isHole = (n) => isCount(n) && n <= HOLES.length; // 0 is a random deal

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, hole }. */
function loadScores() {
    const saved = load(SCORES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isHole(s.hole))
        .map(({ name, score, hole }) => ({ name: cleanName(name), score, hole }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, hole) {
    const list = loadScores();
    const place = list.filter((s) => s.score >= score).length;
    if (!score || place >= TOP) return -1;
    list.splice(place, 0, { name: cleanName(name), score, hole });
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

/** The best score each of the twelve holes was cleared with, or 0 if it has not been cleared. */
function loadHoles() {
    const saved = load(HOLES_KEY);
    return HOLES.map((_, i) => (Array.isArray(saved) && isCount(saved[i]) ? saved[i] : 0));
}

function addCleared(hole, score) {
    if (!hole) return;
    const holes = loadHoles();
    holes[hole - 1] = Math.max(holes[hole - 1], score);
    save(HOLES_KEY, holes);
}

/** How many of the twelve holes are open: those cleared, and the next. */
function loadReached() {
    const ahead = loadHoles().indexOf(0);
    return ahead < 0 ? HOLES.length : ahead + 1;
}

/** The most cards cleared in one deal. The game has kept this since it was first made. */
function loadMost() {
    const saved = load(BEST_KEY);
    return isCount(saved) ? Math.min(saved, TABLEAU) : 0;
}
function addMost(cards) {
    if (cards > loadMost()) save(BEST_KEY, cards);
}
