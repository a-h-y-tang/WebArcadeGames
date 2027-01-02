// Untangle: everything the browser remembers. Whatever is read back is checked, because a
// save can be old, cut short or edited by hand.

const GAMES_KEY = 'untangle-games';
const LAST_KEY = 'untangle-last';
const NETS_KEY = 'untangle-nets';
const SCORES_KEY = 'untangle-scores';
const NAME_KEY = 'untangle-name';

// The older game had four nets, and kept the fewest moves for each under 'untangle.best.0'
// and so on. These are their numbers now.
const OLD_NETS = [1, 4, 7, 9];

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
const isNet = (n) => isCount(n) && n > 0 && n <= NETS.length;

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, net }. */
function loadScores() {
    const saved = load(SCORES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isNet(s.net))
        .map(({ name, score, net }) => ({ name: cleanName(name), score, net }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, net) {
    const list = loadScores();
    const place = list.filter((s) => s.score >= score).length;
    if (!score || place >= TOP) return -1;
    list.splice(place, 0, { name: cleanName(name), score, net });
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

/** For each of the twelve nets, the best it was untangled with: { score, moves }, or null. */
function loadNets() {
    const saved = load(NETS_KEY);
    return NETS.map((_, i) => {
        const was = Array.isArray(saved) && saved[i];
        if (was && isCount(was.score) && isCount(was.moves)) return { score: was.score, moves: was.moves };
        const old = load(`untangle.best.${OLD_NETS.indexOf(i + 1)}`);
        return isCount(old) && old > 0 ? { score: 0, moves: old } : null;
    });
}

function addUntangled(number, score, moves) {
    const nets = loadNets();
    const was = nets[number - 1];
    nets[number - 1] = was ? { score: Math.max(was.score, score), moves: Math.min(was.moves, moves) } : { score, moves };
    save(NETS_KEY, nets);
}

/** The games in hand, one for each net, or null. What is in them is checked by game.js. */
function loadGames() {
    const saved = load(GAMES_KEY);
    return NETS.map((_, i) => (Array.isArray(saved) && saved[i]) || null);
}

function keepGame(number, game) {
    const games = loadGames();
    games[number - 1] = game;
    save(GAMES_KEY, games);
}
