// What the Balm in Gilead tests share.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Starts a place with the clock stopped: only step() moves the game on. */
async function begin(page, place = 1, seed = 1) {
    await page.evaluate(([p, s]) => {
        autoStep = false;
        setSeed(s);
        startGame(p);
        hideOverlay();
    }, [place, seed]);
}

/**
 * Puts an exact board in play. Rows are bottom-aligned; r b y are balm,
 * R B Y hurts, 1 2 3 deep hurts (red, blue, yellow), # stone, . empty.
 */
async function board(page, ...rows) {
    await begin(page);
    await page.evaluate((map) => loadBoard(map), rows);
}

/** Replaces the falling pair; colours 0 red, 1 blue, 2 yellow. */
async function give(page, a, b, at = {}) {
    await page.evaluate(([x, y, where]) => {
        pair = { r: 0, c: 3, orient: 0, colors: [x, y], ...where };
    }, [a, b, at]);
}

/** Runs the clearing and falling after a landing until the next pair or the end. */
async function settle(page) {
    await page.evaluate(() => {
        for (let i = 0; i < 5000 && state === 'playing' && phase !== 'falling'; i++) step(0.02);
    });
}

/** The board as text, bottom rows only, in the letters board() takes. */
function rows(page, count) {
    return page.evaluate((n) => grid.slice(-n).map((row) => row.map((cell) => {
        if (!cell) return '.';
        if (cell.kind === 'stone') return '#';
        if (cell.deep) return '123'[cell.color];
        return (cell.kind === 'hurt' ? 'RBY' : 'rby')[cell.color];
    }).join('')), count);
}

module.exports = { GAME_URL, begin, board, give, settle, rows };
