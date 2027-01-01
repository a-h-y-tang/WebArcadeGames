// Twelve Baskets: everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const NAME_KEY = 'baskets-name';
const REACHED_KEY = 'baskets-reached';
const RUN_KEY = 'baskets-run';
const LIST_KEYS = { places: 'baskets-scores', card: 'baskets-card' }; // a list for each way to play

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
};

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isPositive = (n) => isCount(n) && n > 0;
const isPlace = (n) => isPositive(n) && n <= PLACES.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

const lastName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five for 'places' or 'card', best first: { id, name, value, place }. */
function loadScores(mode) {
    const raw = store.getJson(LIST_KEYS[mode]);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && isPositive(s.value) && isPlace(s.place))
        .map(({ id, name, value, place }) => ({ id, name: cleanName(name), value, place }))
        .sort((a, b) => b.value - a.value)
        .slice(0, TOP);
}

const saveScores = (mode, list) => store.set(LIST_KEYS[mode], JSON.stringify(list));

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Adds a score if it makes the list, and returns whether it did. A run open in
 * two tabs can end twice; only the better end is kept.
 */
function addScore(mode, { id, name, value, place }) {
    const all = loadScores(mode);
    if (!isPositive(value) || all.some((s) => s.id === id && s.value >= value)) return false;
    const list = all.filter((s) => s.id !== id);
    const beaten = list.findIndex((s) => value > s.value);
    const rank = beaten < 0 ? list.length : beaten; // between equals the older stays ahead
    if (rank >= TOP) return false;
    list.splice(rank, 0, { id, name: cleanName(name), value, place });
    saveScores(mode, list.slice(0, TOP));
    return true;
}

/** Puts a name to a score already listed. */
function signScore(mode, id, name) {
    saveScores(mode, loadScores(mode).map((s) => (s.id === id ? { ...s, name: cleanName(name) } : s)));
}

/** The first version kept one number, for a full card. It becomes the first score in that list. */
function keepOldBest() {
    const best = Number(store.get('yahtzee-best'));
    if (store.get(LIST_KEYS.card) === null && isPositive(best)) addScore('card', { id: newId(), name: '', value: best, place: 1 });
}

/** The last place that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isPlace(n) ? n : 1;
}

function reach(place) {
    if (place > loadReached()) store.set(REACHED_KEY, place);
}

const saveRun = (run) => store.set(RUN_KEY, JSON.stringify(run));

/** The run under way (see newRun), or null if there is none or it makes no sense. */
function loadRun() {
    const j = store.getJson(RUN_KEY);
    if (!j || typeof j.id !== 'string' || !['places', 'card'].includes(j.mode) || !isPlace(j.place) || !isCount(j.score)
        || !isPositive(j.tries) || j.tries > TRIES || !goodDice(j) || !goodCard(j)) return null;
    const { id, mode, place, score, tries, dice, held, rolls, card } = j;
    return { id, mode, place, score, tries, dice, held, rolls, card };
}

/** No dice before the first roll of a turn, and five after it. */
function goodDice({ dice, held, rolls }) {
    return Array.isArray(dice) && Array.isArray(held) && isCount(rolls) && rolls <= ROLLS
        && dice.length === (rolls === ROLLS ? 0 : DICE) && dice.every((d) => isPositive(d) && d <= 6)
        && held.length === DICE && held.every((h) => typeof h === 'boolean');
}

/** Only rows of this place, with at least one still to write. */
function goodCard(run) {
    const { card } = run;
    if (!card || typeof card !== 'object' || Array.isArray(card)) return false;
    const { rows } = placeOf(run);
    const written = Object.keys(card);
    return written.length < rows.length && written.every((key) => rows.includes(key) && isCount(card[key]) && card[key] <= 50);
}
