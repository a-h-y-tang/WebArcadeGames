// What the Dew of Hermon tests share.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Starts a place with the clock stopped: only step() moves the game on. */
async function begin(page, place = 1, seed = 1) {
    await page.evaluate(([p, s]) => {
        autoStep = false;
        setSeed(s);
        startGame(p);
    }, [place, seed]);
}

/**
 * Puts an exact board in play. Rows are bottom-aligned; r y g b are drops
 * (colours 1 to 4), # dry ground, . empty.
 */
async function board(page, ...rows) {
    await begin(page);
    await page.evaluate((map) => loadBoard(map), rows);
}

/** Replaces the falling pair; colours 1 to 4, a the one the pair turns about. */
async function give(page, a, b, at = {}) {
    await page.evaluate(([x, y, where]) => {
        pair = { r: 1, c: 2, orient: 0, colors: [x, y], ...where };
    }, [a, b, at]);
}

/** Runs the falling and gathering after a landing until the next pair or the end. */
async function settle(page) {
    await page.evaluate(() => {
        for (let i = 0; i < 5000 && state === 'playing' && phase !== 'falling'; i++) step(0.02);
    });
}

/** Gathers whatever is already joined on the board, as if a pair had just landed. */
async function gather(page) {
    await page.evaluate(() => { pair = null; resolve(); });
    await settle(page);
}

/** The bottom rows of the board as text, in the letters board() takes. */
function rows(page, count) {
    return page.evaluate((n) => grid.slice(-n).map((row) => row.map((v) => '.rygb#'[v]).join('')), count);
}

module.exports = { GAME_URL, begin, board, give, settle, gather, rows };
