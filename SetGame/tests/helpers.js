// Shared by the Blue, Purple and Scarlet specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with these things already saved. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (!Object.keys(saved).length) return;
    await page.evaluate((items) => {
        for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, saved);
    await page.reload();
}

/** Starts a journey at a work, with those before it finished. */
const start = (page, n = 1) => page.evaluate((level) => {
    for (let i = 1; i < level; i++) addTop(i, 1);
    startJourney(level);
}, n);

// A piece is four digits in base 3: number, colour, shape, stitch.
// 0, 1, 2 go together, and so do 3, 4, 5 and 0, 40, 80. 0, 1, 3 do not.
const TABLE = [0, 1, 2, 3, 4, 5, 9, 13, 26, 40, 53, 79];

/** Starts the fourth work, the first with all four features, on a known table. */
const lay = async (page, more = {}) => {
    await start(page, 4);
    await page.evaluate(([table, extra]) => {
        Object.assign(game, { table, order: null, pin: null }, extra);
        saveJourney();
        refresh();
    }, [TABLE, more]);
};

const piece = (page, slot) => page.locator('#board .piece').nth(slot);

/** Takes trios until the work in hand has only `left` to go. */
const weaveUntil = (page, left = 0) => page.evaluate((n) => {
    while (state === 'playing' && WORKS[game.level - 1].goal - game.cloth.length > n) {
        for (const slot of goodTrios()[0]) pickPiece(slot);
    }
}, left);

/** Three slots that do not go together. */
const badTrio = (page) => page.evaluate(() => {
    const t = game.table;
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) for (let k = j + 1; k < t.length; k++) {
        if (!isTrio(t[i], t[j], t[k])) return [i, j, k];
    }
    return null;
});

module.exports = { GAME_URL, TABLE, open, start, lay, piece, weaveUntil, badTrio };
