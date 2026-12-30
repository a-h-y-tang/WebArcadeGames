// Helpers shared by the Gideon's Few tests.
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

/** The solver's way through a board, as [from, to] hole numbers. */
const wayThrough = (page, level) => page.evaluate((n) => {
    const search = seek(newBoard(n));
    let step = search.next();
    while (!step.done) step = search.next();
    return step.value.way.map(({ from, to }) => [from, to]);
}, level);

const hole = (page, r, c) => page.locator(`.hole[data-at="${r},${c}"]`);

/** Makes jumps through the game's own click handler. */
const jumpAll = (page, way) => page.evaluate((jumps) => {
    for (const [from, to] of jumps) { pick(from); pick(to); }
}, way);

/** Leaves only these jars, given as [row, column], on the board in play. */
const setJars = (page, jars) => page.evaluate((list) => {
    board.jars.fill(false);
    for (const [r, c] of list) board.jars[holeAt(r, c)] = true;
    render();
}, jars);

module.exports = { GAME_URL, open, wayThrough, hole, jumpAll, setJars };
