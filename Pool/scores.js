// 8-Ball Pool: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SCORES_KEY = 'pool.scores';
const NAME_KEY = 'pool.name';
const REACHED_KEY = 'pool.reached';
const JOURNEY_KEY = 'pool.journey';
const DUO_KEY = 'pool.duo';

const TOP = 5;
const TRIES = 3;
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
    getJson(key) {
        try { return JSON.parse(store.get(key)); } catch (_) { return null; }
    },
    setJson(key, value) { store.set(key, JSON.stringify(value)); },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isRoom = (n) => isCount(n) && n >= 1 && n <= ROOMS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, room }. */
function loadScores() {
    const raw = store.getJson(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isRoom(s.room))
        .map(({ name, score, room }) => ({ name: cleanName(name), score, room }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come in the list, from 0, or -1. Between equals the older stays ahead. */
function rankOf(score) {
    if (!(score > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= score).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its rank, from 0, or -1. */
function addScore(name, score, room) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, room });
    store.setJson(SCORES_KEY, list.slice(0, TOP));
    return rank;
}

/** The last room that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isRoom(n) ? n : 1;
}

function reach(room) {
    if (room > loadReached()) store.set(REACHED_KEY, room);
}

/**
 * The journey under way, or null: { room, score, tries, fouls, table, ended }.
 * `ended` marks a journey whose score is not yet signed.
 */
function loadJourney() {
    const j = store.getJson(JOURNEY_KEY);
    if (!j || !isRoom(j.room) || !isCount(j.score) || !isCount(j.fouls)
        || !isCount(j.tries) || j.tries > TRIES || (j.tries < 1 && !j.ended)) return null;
    const { room, score, tries, fouls, table = null, ended = false } = j;
    return table === null || isTable(table) ? { room, score, tries, fouls, table, ended: Boolean(ended) } : null;
}

const saveJourney = (j) => store.setJson(JOURNEY_KEY, j);

/** The game for two players under way, or null. */
function loadDuo() {
    const table = store.getJson(DUO_KEY);
    return isTable(table) ? table : null;
}

const saveDuo = (table) => store.setJson(DUO_KEY, table);

/**
 * Whether this could be a game still being played: { balls, groups, turn, broken, shot },
 * with the balls as they lay before `shot`, if one was under way.
 */
function isTable(t) {
    if (!t || !Array.isArray(t.balls) || t.balls.length !== 16 || !Array.isArray(t.groups)) return false;
    const within = (v, low, high) => Number.isFinite(v) && v >= low + R - 1 && v <= high - R + 1;
    const isSpot = (s) => Array.isArray(s) && within(s[0], PLAY.x0, PLAY.x1) && within(s[1], PLAY.y0, PLAY.y1);
    const live = t.balls.filter((s) => s !== null);
    return live.every(isSpot) && t.balls[0] !== null && t.balls[8] !== null
        && live.every((a, i) => live.every((b, k) => k <= i || Math.hypot(a[0] - b[0], a[1] - b[1]) > 2 * R - 1))
        && ['[null,null]', '["solid","stripe"]', '["stripe","solid"]'].includes(JSON.stringify(t.groups))
        && (t.turn === 0 || t.turn === 1) && typeof t.broken === 'boolean'
        && (t.shot === null || Boolean(t.shot && Number.isFinite(t.shot.angle) && t.shot.power > 0 && t.shot.power <= 1));
}
