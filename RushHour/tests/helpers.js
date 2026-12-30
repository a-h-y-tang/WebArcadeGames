// Helpers shared by the Little Ships tests.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with these localStorage values already saved. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [key, value] of Object.entries(items)) {
                localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
            }
        }, saved);
        await page.reload();
    }
}

/** The shortest way out of a harbour, as [ship, squares] pairs. */
const wayOut = (page, level) => page.evaluate(
    (n) => shortestWay(newBoard(n).ships).map(({ id, by }) => [id, by]), level);

const ship = (page, id) => page.locator(`.ship[data-id="${id}"]`);
const square = (page, r, c) => page.locator(`.square[data-at="${r},${c}"]`);

/** Makes moves through the game's own move function. */
const sailAll = (page, way) => page.evaluate((moves) => {
    for (const [id, by] of moves) sail(id, by);
}, way);

/** Sets out these rows in place of the harbour in play. */
const setRows = (page, rows) => page.evaluate((text) => {
    board.ships = parseRows(text);
    board.moves = [];
    layShips();
    boardChanged();
}, rows);

module.exports = { GAME_URL, open, wayOut, ship, square, sailAll, setRows };
