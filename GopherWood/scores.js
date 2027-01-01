// Gopher Wood: everything the browser remembers. Whatever is read back is
// checked, because it can be old, cut short or edited by hand.

const PLANKS_KEY = 'lumberjack-best'; // the game's first name; kept so old records count
const SCORES_KEY = 'gopherwood-scores';
const REACHED_KEY = 'gopherwood-reached';
const NAME_KEY = 'gopherwood-name';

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

function loadCount(key) {
    const n = Number(store.get(key));
    return isCount(n) ? n : 0;
}

/** The most planks ever cut in one game. */
const loadPlanks = () => loadCount(PLANKS_KEY);

function savePlanks(n) {
    if (n > loadPlanks()) store.set(PLANKS_KEY, String(n));
}

/** How many stages are open, from 1. */
const loadReached = () => Math.min(Math.max(loadCount(REACHED_KEY), 1), STAGES.length);

function saveReached(n) {
    if (n > loadReached() && n <= STAGES.length) store.set(REACHED_KEY, String(n));
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, stage }, with stage counted from 1. */
function loadScores() {
    let raw;
    try { raw = JSON.parse(store.get(SCORES_KEY)); } catch (_) { return []; }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.stage) && s.stage >= 1 && s.stage <= STAGES.length)
        .map(({ name, score, stage }) => ({ name: cleanName(name), score, stage }))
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
function addScore(name, points, stageNumber) {
    const rank = rankOf(points);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score: points, stage: stageNumber });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}
