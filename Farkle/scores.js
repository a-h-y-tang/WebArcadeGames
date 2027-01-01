// Handfuls of Purpose: everything the browser remembers. Whatever is read back
// is checked, because a save can be old, cut short or edited by hand.

const NAME_KEY = 'handfuls-name';
const REACHED_KEY = 'handfuls-reached';
const RUN_KEY = 'handfuls-run';

/** A list for each way to play. In the race the value is days, so fewer is better. */
const LISTS = {
    fields: { key: 'handfuls-scores', better: (a, b) => a > b },
    race: { key: 'handfuls-race', better: (a, b) => a < b },
};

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
const isField = (n) => isPositive(n) && n <= FIELDS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

const lastName = () => (store.get(NAME_KEY) ? cleanName(store.get(NAME_KEY)) : '');

/** The top five for 'fields' or 'race', best first: { id, name, value, field }. */
function loadScores(mode) {
    const { key, better } = LISTS[mode];
    const raw = store.getJson(key);
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && isPositive(s.value) && isField(s.field))
        .map(({ id, name, value, field }) => ({ id, name: cleanName(name), value, field }))
        .sort((a, b) => (better(a.value, b.value) ? -1 : Number(better(b.value, a.value))))
        .slice(0, TOP);
}

const saveScores = (mode, list) => store.set(LISTS[mode].key, JSON.stringify(list));

/** Adds a score if it makes the list. Returns its id, or '' if it does not. */
function addScore(mode, name, value, field = 1) {
    if (!isPositive(value)) return '';
    const list = loadScores(mode);
    const beaten = list.findIndex((s) => LISTS[mode].better(value, s.value));
    const rank = beaten < 0 ? list.length : beaten; // between equals the older stays ahead
    if (rank >= TOP) return '';
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    list.splice(rank, 0, { id, name: cleanName(name), value, field });
    saveScores(mode, list.slice(0, TOP));
    return id;
}

/** Puts a name to a score already listed. */
function signScore(mode, id, name) {
    saveScores(mode, loadScores(mode).map((s) => (s.id === id ? { ...s, name: cleanName(name) } : s)));
}

/** The first version kept one number: the fewest turns. It becomes the first race score. */
function keepOldBest() {
    const best = Number(store.get('farkle-best'));
    if (store.get(LISTS.race.key) === null && isPositive(best)) addScore('race', '', best);
}

/** The last field that may be started from. */
function loadReached() {
    const n = Number(store.get(REACHED_KEY));
    return isField(n) ? n : 1;
}

function reach(field) {
    if (field > loadReached()) store.set(REACHED_KEY, field);
}

const saveRun = (run) => store.set(RUN_KEY, JSON.stringify(run));

/** The run under way (see newRun), or null if there is none or it makes no sense. */
function loadRun() {
    const j = store.getJson(RUN_KEY);
    if (!j || !['fields', 'race'].includes(j.mode) || !isField(j.field) || !isPositive(j.day)
        || ![j.score, j.home, j.load, j.lost].every(isCount) || !isPositive(j.tries) || j.tries > TRIES) return null;
    const { goal, days } = placeOf(j);
    if (j.day > days || j.home >= goal || !goodDice(j)) return null;
    const { mode, field, score, tries, day, home, load, lost, dice, marks, phase } = j;
    return { mode, field, score, tries, day, home, load, lost, dice, marks, phase };
}

/** Whether the saved dice could be what this phase of a day leaves on the table. */
function goodDice({ dice, marks, phase, load }) {
    if (!Array.isArray(dice) || !Array.isArray(marks) || dice.length !== marks.length) return false;
    if (phase === 'roll') return dice.length === 0 && load === 0;
    if (dice.length !== DICE || !dice.every((f) => FACES.includes(f)) || !marks.every((m) => [FREE, PICKED, KEPT].includes(m))) return false;
    const thrown = dice.filter((_, i) => marks[i] !== KEPT);
    if (phase === 'empty') return load === 0 && !hasScore(thrown) && !marks.includes(PICKED);
    const canScore = scorers(thrown);
    return phase === 'choose' && hasScore(thrown)
        && marks.filter((m) => m !== KEPT).every((m, i) => m !== PICKED || canScore[i]);
}
