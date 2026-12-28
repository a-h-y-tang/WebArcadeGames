'use strict';
// Walk Together: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const RUN_KEY = 'walktogether-run';         // the journey in hand: { run, match }
const PLAIN_KEY = 'walktogether-plain';     // the plain game in hand: { run: null, match }
const REACHED_KEY = 'walktogether-reached';
const SCORES_KEY = 'walktogether-scores';
const NAME_KEY = 'walktogether-name';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Walker';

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
            memory.set(key, value);
        }
    },
    remove(key) {
        memory.delete(key);
        try { window.localStorage.removeItem(key); } catch (_) { /* nothing was saved */ }
    },
    getObject(key) {
        try {
            const value = JSON.parse(this.get(key));
            return value && typeof value === 'object' ? value : null;
        } catch (_) {
            return null;
        }
    },
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isRoad = (n) => isCount(n) && n >= 1 && n <= ROADS.length;

// --- Roads reached -------------------------------------------------------------

/** The furthest road reached, from 1. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isRoad(n) ? n : 1;
}

function reachRoad(n) {
    if (n > loadReached()) store.set(REACHED_KEY, String(n));
}

// --- Games in hand ---------------------------------------------------------------

function saveGame(run, match) {
    store.set(run ? RUN_KEY : PLAIN_KEY, JSON.stringify({ run, match }));
}

/** The journey in hand, or null. If its match is damaged or from another road, its road is dealt again. */
function loadJourney() {
    const raw = store.getObject(RUN_KEY);
    if (!raw || !raw.run) return null;
    const { road, score, tries, over } = raw.run;
    if (!isRoad(road) || !isCount(score) || !isCount(tries) || tries > MAX_TRIES) return null;
    if (![null, 'won', 'lost', 'ended'].includes(over) || (over === null && tries === 0)) return null;
    const match = soundMatch(raw.match);
    // After a road is won, `road` is already the next one.
    const place = match && ROADS[road - (match.winner === 0 && over !== 'won' ? 2 : 1)];
    const belongs = place && ['rule', 'level', 'goals'].every((k) => String(match[k]) === String(place[k]));
    return { run: { road, score, tries, over }, match: belongs ? match : newMatch(ROADS[road - 1]) };
}

function loadPlain() {
    const raw = store.getObject(PLAIN_KEY);
    const match = raw && soundMatch(raw.match);
    return match ? { run: null, match } : null;
}

const clearJourney = () => store.remove(RUN_KEY);
const clearPlain = () => store.remove(PLAIN_KEY);

// --- High scores -------------------------------------------------------------------

function cleanName(text) {
    const letters = [...String(text).replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

const loadName = () => store.get(NAME_KEY) || '';
const saveName = (name) => store.set(NAME_KEY, cleanName(name));

/** The best five, best first. */
function loadScores() {
    const raw = store.getObject(SCORES_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0)
        .map(({ name, score, road }) => ({ name: cleanName(name), score, road: isRoad(road) ? road : null }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Where a score would come, from 0, or -1 if it would not. The older of two equals stays ahead. */
function rankOf(score) {
    if (!(score > 0)) return -1;
    const ahead = loadScores().filter((s) => s.score >= score).length;
    return ahead < TOP ? ahead : -1;
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. */
function addScore(name, score, road) {
    const rank = rankOf(score);
    if (rank < 0) return -1;
    const list = loadScores();
    list.splice(rank, 0, { name: cleanName(name), score, road });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return rank;
}
