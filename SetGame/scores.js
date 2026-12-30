// Blue, Purple and Scarlet: everything the browser remembers. Whatever is read back
// is checked, because a save can be old, cut short or edited by hand.

const TOPS_KEY = 'setgame-tops';
const JOURNEY_KEY = 'setgame-journey';
const SCORES_KEY = 'setgame-scores';
const NAME_KEY = 'setgame-name';
const LETTERS_KEY = 'setgame-letters';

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
const isLevel = (n) => isCount(n) && n >= 1 && n <= WORKS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, work }, with the work counted from 1. */
function loadScores() {
    const saved = load(SCORES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isLevel(s.work))
        .map(({ name, score, work }) => ({ name: cleanName(name), score, work }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1. Between equals the older stays ahead. */
function placeOf(points) {
    if (!(points > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= points).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, points, work) {
    const place = placeOf(points);
    if (place < 0) return -1;
    const list = loadScores();
    list.splice(place, 0, { name: cleanName(name), score: points, work });
    save(SCORES_KEY, list.slice(0, TOP));
    return place;
}

/** Renames a score, wherever another tab may have moved it. Returns its place, or -1 if it is gone. */
function renameScore(points, oldName, name) {
    const list = loadScores();
    const place = list.findIndex((s) => s.score === points && s.name === cleanName(oldName));
    if (place < 0) return -1;
    list[place].name = cleanName(name);
    save(SCORES_KEY, list);
    return place;
}

/** The most each work has paid, or 0 if it has not been finished. */
function loadTops() {
    const saved = load(TOPS_KEY);
    return WORKS.map((_, i) => (Array.isArray(saved) && isCount(saved[i]) && saved[i] <= mostPaid(i + 1) ? saved[i] : 0));
}

function addTop(level, points) {
    const tops = loadTops();
    tops[level - 1] = Math.max(tops[level - 1], points);
    save(TOPS_KEY, tops);
}

/** How many works are open: those finished, and the next. */
function loadReached() {
    const ahead = loadTops().indexOf(0);
    return ahead < 0 ? WORKS.length : ahead + 1;
}
