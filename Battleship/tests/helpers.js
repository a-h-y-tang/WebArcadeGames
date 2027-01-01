// Shared by the A Draught of Fishes specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops by itself

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

/**
 * Starts a water with no rocks and every shoal, on both sides, lying along its own
 * row from the left: shoal 0 on row 0, shoal 1 on row 1 and so on. Casting is under way.
 */
const startLaid = (page, n = 1) => page.evaluate((level) => {
    startGame(level);
    for (const board of [mine, theirs]) {
        board.rock.forEach((row) => row.fill(false));
        board.shoals.forEach((_, i) => takeUp(board, i));
        board.shoals.forEach((_, i) => lay(board, i, i, 0, true));
    }
    ready();
}, n);

/** Finds all of a side's shoals but the last square, which is left for the test to cast at. */
const allButOne = (page, side) => page.evaluate((name) => {
    const board = name === 'mine' ? mine : theirs;
    const cells = board.shoals.flatMap((s) => s.cells);
    for (const { r, c } of cells.slice(0, -1)) castAt(board, r, c);
    return cells[cells.length - 1];
}, side);

/** Wins the water in hand, up to the card. */
async function win(page) {
    const last = await allButOne(page, 'theirs');
    await page.evaluate(({ r, c }) => { act(r, c); step(5000); }, last);
}

/** Lets the other crew find everything, up to the card. */
async function lose(page) {
    await page.evaluate(() => {
        for (const { r, c } of mine.shoals.flatMap((s) => s.cells).slice(0, -1)) castAt(mine, r, c);
        const { r, c } = mine.shoals[mine.shoals.length - 1].cells.at(-1);
        choose = () => ({ r, c });
        turn = 'them';
        nets = 1;
        wait = 1;
        step(1);
        step(5000);
    });
}

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

module.exports = { GAME_URL, SETTLE, open, startLaid, allButOne, win, lose, finish };
