// Shared by the 2048 tests.
const path = require('path');
const { pathToFileURL } = require('url');

const URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Takes out the waits: the slide, and the pause before a result. */
const quick = (page) => page.evaluate(() => { Object.assign(pace, { slide: 0, result: 0 }); });

/** Opens the game with these saves, given by the last part of their key, and no others. */
async function open(page, saves = {}) {
    await page.goto(URL);
    await page.evaluate((all) => {
        localStorage.clear();
        for (const [key, value] of Object.entries(all)) {
            localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
    }, saves);
    await page.reload();
    await quick(page);
}

/** Starts a fresh game on a board, by its id. */
const begin = (page, id = 'classic') => page.evaluate((b) => newGame(boardIndex(b)), id);

/** Replaces the tiles, given as rows, in the game being played. */
const setUp = (page, rows, more = {}) => page.evaluate(({ rows: r, more: m }) => {
    Object.assign(game, { cells: r.flat(), past: [], ...m });
    drawBoard();
    drawHud();
}, { rows, more });

const cells = (page) => page.evaluate(() => [...game.cells]);
const view = (page) => page.evaluate(() => currentView);

// No two neighbours are equal, so nothing can move once the gap is filled.
const FULL = [[2, 4, 8, 16], [32, 64, 128, 256], [2, 4, 8, 16], [32, 64, 128, 256]];
// Left closes the gap, and the new tile (2 or 4) then has 256 and 16 beside it.
const LAST_MOVE = [[2, 4, 8, 16], [32, 64, 128, 256], [2, 4, 8, 16], [0, 32, 64, 128]];

module.exports = { URL, quick, open, begin, setUp, cells, view, FULL, LAST_MOVE };
