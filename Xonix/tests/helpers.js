// Shared by the Proud Waves specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // ms: a little over the pause after play stops

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoRun = false; });
}

const read = (page, fn, arg) => page.evaluate(fn, arg);

/** Starts at coast n with the clock stopped, so a test can move things itself. */
const startFrozen = (page, n = 1) => read(page, (c) => { autoRun = false; startGame(c); }, n);

/** Advances the game by this many ticks. */
const ticks = (page, n = 1) => read(page, (count) => { for (let i = 0; i < count; i++) tick(); }, n);

/**
 * Puts a small scene in place of the coast and starts play on it. `#` is land, `.` sea,
 * `T` the bank being built, `P` the builder (on land) and `w` a wave.
 */
const scene = (page, rows, opts = {}) => read(page, ([map, o]) => {
    autoRun = false;
    startGame(1);
    loadMap(map.join('\n'), o);
}, [rows, opts]);

/** The grid as rows of text, in the same letters as scene(), but without builder or waves. */
const picture = (page) => read(page, () => grid.map((row) => row.map((t) => '.#T'[t]).join('')));

/** Clears the coast in hand by the rules: everything but the wave's own corner is cut off. */
const clearCoast = (page) => read(page, () => {
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) grid[y][x] = TILE.SEA;
    waves = [makeWave(1, 1, 1, 1)];
    for (let y = 1; y < ROWS - 1; y++) grid[y][5] = TILE.BANK;
    closeBank();
});

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await read(page, (n) => { score = n; lives = 1; loseLife('wave'); }, points);
    await page.waitForTimeout(SETTLE);
}

module.exports = { GAME_URL, SETTLE, open, read, startFrozen, ticks, scene, picture, clearCoast, finish };
