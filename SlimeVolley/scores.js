// ---------------------------------------------------------------------------
// Slime Volley: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.
// ---------------------------------------------------------------------------

const RALLY_KEY = 'slime-volley-best';          // the longest rally
const UNLOCKED_KEY = 'slime-volley-unlocked';   // the furthest rival reached, from 0
const SCORES_KEY = 'slime-volley-scores';
const NAME_KEY = 'slime-volley-name';           // whoever signed last

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Player';

// localStorage, or memory for as long as the page is open if the browser
// refuses (private windows, blocked cookies, a full disk).
const memory = new Map();

function load(key) {
    if (memory.has(key)) return memory.get(key);
    try { return localStorage.getItem(key); } catch (e) { return null; }
}

function store(key, value) {
    try {
        localStorage.setItem(key, String(value));
        memory.delete(key);
    } catch (e) {
        memory.set(key, String(value));
    }
}

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;

function loadCount(key) {
    const n = Number(load(key));
    return isCount(n) ? n : 0;
}

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

// The top five, best first: { name, score, round }, with round counted from 1.
function loadScores() {
    let raw = null;
    try { raw = JSON.parse(load(SCORES_KEY)); } catch (e) { /* damaged */ }
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0
            && isCount(s.round) && s.round >= 1 && s.round <= RIVALS.length)
        .map(({ name, score, round }) => ({ name: cleanName(name), score, round }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

// Adds a score if it makes the top five, and returns the entry, or null if it
// does not. Between equal scores the older one stays ahead.
function addScore(name, score, round) {
    const list = loadScores();
    const rank = list.filter((s) => s.score >= score).length;
    if (!(score > 0) || rank >= TOP) return null;
    const entry = { name: cleanName(name), score, round };
    list.splice(rank, 0, entry);
    store(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return entry;
}

// Where an entry stands in the list, or -1 if it has gone. The newest of
// several identical ones is the last of them.
function indexOfEntry(list, entry) {
    if (!entry) return -1;
    return list.findLastIndex((s) => s.name === entry.name && s.score === entry.score && s.round === entry.round);
}

// Signs an entry already in the list with another name. Returns the new entry.
function renameScore(entry, name) {
    const list = loadScores();
    const at = indexOfEntry(list, entry);
    if (at < 0) return entry;
    list[at].name = cleanName(name);
    store(SCORES_KEY, JSON.stringify(list));
    return list[at];
}
