// Leaped over a Wall: points, and everything the browser remembers. Whatever is read back is
// checked, because a save can be old, cut short or edited by hand.

const SAVE_KEY = 'tangStudios_neonDash_v37'; // kept from when the game had another name, so nobody loses a save
const OLDER_SAVE_KEY = 'tangStudios_neonDash_v36';
const SCORES_KEY = 'leaped-over-a-wall-scores';
const NAME_KEY = 'leaped-over-a-wall-name';

const TOP = 5;
const NAME_LENGTH = 12;
const DEFAULT_NAME = 'Friend';

const POINTS = { coin: 200, noCheckpoint: 1000, fall: -100 };

/** What clearing a level is worth by itself: 1,000 for the first, 50 more for each after it, and 6,000 for a hidden one. */
const worth = (level) => (level.secret ? 6000 : 1000 + 50 * level.index);

/** The score for clearing a level. Falls never take away more than half of what the level is worth. */
function scoreFor(level, { coins, falls, usedCheckpoint }) {
    const clear = worth(level);
    const lines = {
        clear,
        coins: coins * POINTS.coin,
        unaided: usedCheckpoint ? 0 : POINTS.noCheckpoint,
        falls: falls ? Math.max(-clear / 2, falls * POINTS.fall) : 0,
    };
    return { ...lines, total: lines.clear + lines.coins + lines.unaided + lines.falls };
}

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

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const count = (n) => (isCount(n) ? n : 0);

function cleanName(text) {
    const letters = [...String(text || '').replace(/\s+/g, ' ').trim()];
    return letters.slice(0, NAME_LENGTH).join('').trim() || DEFAULT_NAME;
}

/** The top five, best first: { name, score, level }, with levels counted from 1. */
function loadScores() {
    const saved = load(SCORES_KEY);
    if (!Array.isArray(saved)) return [];
    return saved
        .filter((s) => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0 && isCount(s.level) && LEVELS[s.level - 1])
        .map(({ name, score, level }) => ({ name: cleanName(name), score, level }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP);
}

/** Adds a score if it makes the list. Returns its place, from 0, or -1. Between equals the older stays ahead. */
function addScore(name, score, level) {
    const list = loadScores();
    const place = list.filter((s) => s.score >= score).length;
    if (!score || place >= TOP) return -1;
    list.splice(place, 0, { name: cleanName(name), score, level });
    store.set(SCORES_KEY, JSON.stringify(list.slice(0, TOP)));
    return place;
}

/** Renames the score at a place, unless another tab has since put a different one there. */
function renameScore(place, score, name) {
    const list = loadScores();
    if (!list[place] || list[place].score !== score) return;
    list[place].name = cleanName(name);
    store.set(SCORES_KEY, JSON.stringify(list));
}

const loadName = () => store.get(NAME_KEY) || '';
const saveName = (name) => store.set(NAME_KEY, cleanName(name));

// Saves from before the levels were renamed list the hidden ones they had opened by these names.
const OLD_HIDDEN_NAMES = [
    'TANG MATRIX SUPREME', 'CHRONOS INFINITY', 'VOID SINGULARITY', 'NEON ABYSS', 
    'QUANTUM FRACTURE', 'STELLAR DRIFT', 'ECLIPSE CORE', 'TESSERACT LABYRINTH', 'OMEGA PROTOCOL', 'THE FINAL SHADOW',
];

/** The saved game with every field checked. `shop` and `trophies` say which ids there are. */
function loadProgress(shop, trophies) {
    const found = load(SAVE_KEY) || load(OLDER_SAVE_KEY);
    const saved = found && typeof found === 'object' ? found : {};
    const known = (list, ids) => (Array.isArray(list) ? [...new Set(list)].filter((id) => ids.includes(id)) : []);
    const options = saved.settings || {};
    const opened = [
        ...known(saved.openLevels, LEVELS.map((_, i) => i + 1)),
        ...known(saved.unlockedSecrets, OLD_HIDDEN_NAMES).map((name) => 101 + OLD_HIDDEN_NAMES.indexOf(name)),
    ];
    const owned = {}, worn = {};
    for (const [tab, items] of Object.entries(shop)) {
        const was = known(saved[`unlocked${tab[0].toUpperCase()}${tab.slice(1)}`], items.map((i) => i.id));
        owned[tab] = items.filter((i) => i.start || was.includes(i.id)).map((i) => i.id);
        const wearing = saved.equipped && saved.equipped[tab];
        worn[tab] = owned[tab].includes(wearing) ? wearing : items[0].id;
    }
    return {
        coins: count(saved.coins),
        leaps: count(saved.totalJumps),
        falls: count(saved.totalDeaths),
        owned, worn,
        trophies: known(saved.unlockedAchievements, trophies.map((t) => t.id)),
        levels: LEVELS.map((_, i) => {
            const was = (Array.isArray(saved.stats) && saved.stats[i]) || {};
            return { best: Math.min(100, count(was.prog)), unaided: was.noChk === true, practised: was.prac === true };
        }),
        open: LEVELS.map((level, i) => !level.secret || opened.includes(i + 1)),
        settings: {
            volume: typeof options.volume === 'number' && options.volume >= 0 && options.volume <= 1 ? options.volume : 0.1,
            sound: options.musicEnabled !== false,
            sparks: options.particles !== false,
            fps: options.showFPS === true,
            checkpoints: options.checkpoints !== false,
        },
    };
}

/** Saves the game in the shape it has always had, so that an older copy of the page can still read it. */
function saveProgress(game) {
    store.set(SAVE_KEY, JSON.stringify({
        coins: game.coins, totalJumps: game.leaps, totalDeaths: game.falls,
        equipped: game.worn,
        unlockedSkins: game.owned.skins, unlockedTrails: game.owned.trails, unlockedDeaths: game.owned.deaths,
        unlockedAchievements: game.trophies,
        stats: game.levels.map((l) => ({ prog: l.best, noChk: l.unaided, prac: l.practised })),
        openLevels: LEVELS.flatMap((level, i) => (level.secret && game.open[i] ? [i + 1] : [])),
        settings: {
            volume: game.settings.volume, musicEnabled: game.settings.sound, particles: game.settings.sparks,
            showFPS: game.settings.fps, checkpoints: game.settings.checkpoints,
        },
    }));
}
