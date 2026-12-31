// Shared by the Founded upon a Rock specs.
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
 * Starts a ground and clears it to solid earth, then puts in only what is asked for.
 * Cells are [row, column]. With no moles given there is one far off, shut in, so that
 * the ground is not finished.
 */
const stage = (page, { n = 1, at = [0, 6], dir = 'down', dug = [], moles: ms = [[14, 0]], rocks: rs = [] } = {}) =>
    page.evaluate((s) => {
        startGame(s.n);
        for (let r = 1; r < ROWS; r++) grid[r].fill(false);
        for (const [r, c] of [...s.dug, ...s.ms, s.at]) grid[r][c] = true;
        moles = s.ms.map(([r, c]) => newMole(r, c));
        rocks = s.rs.map(([r, c]) => newRock(r, c));
        Object.assign(player, { r: s.at[0], c: s.at[1], dir: s.dir });
        updateHud();
    }, { n, at, dir, dug, ms, rs });

/** A run of cells along a row, for `dug`. */
const along = (r, from, to) => Array.from({ length: to - from + 1 }, (_, i) => [r, from + i]);
/** A run of cells down a column. */
const down = (c, from, to) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, c]);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

module.exports = { GAME_URL, SETTLE, open, stage, along, down, finish };
