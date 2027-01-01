const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with these things saved. Fails the test if the page throws. */
async function open(page, saved = {}) {
    page.on('pageerror', (e) => { throw e; });
    await page.goto(GAME_URL);
    if (!Object.keys(saved).length) return;
    await page.evaluate((items) => {
        for (const [key, value] of Object.entries(items)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    }, saved);
    await page.reload();
}

/** Deals a board, leaving the menu. */
const start = (page, board = 1, number) => page.evaluate(([b, n]) => newGame(b, n), [board, number]);

/**
 * Lays out known tiles in place of the board in hand. `plan` is written as in boards.js, and
 * `names` is the face of each tile, the lowest layer first, each layer read like a page.
 */
const lay = (page, plan, names, board = 1) => page.evaluate(([p, n, b]) => {
    newGame(b);
    tiles = buildBoard(p);
    deal = { faces: n.split(' ').map((name) => FACES.findIndex((face) => face[1] === name)), way: null };
    gone = tiles.map(() => false);
    way = null;
    refresh();
}, [plan, names, board]);

/** Takes pairs until the board is clear, leaving out the last `leave`. */
const clear = (page, leave = 0) => page.evaluate((n) => {
    const all = findWay(tiles, deal.faces, gone).way;
    for (const [a, b] of all.slice(0, all.length - n)) { selected = null; chooseTile(a); chooseTile(b); }
}, leave);

const tile = (page, n) => page.locator(`#board .tile[data-tile="${n}"]`);

module.exports = { GAME_URL, open, start, lay, clear, tile };
