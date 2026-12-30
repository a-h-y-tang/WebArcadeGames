// Helpers shared by the desktop tests of Spring Up, O Well.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with the clock stopped: nothing moves until a test calls step(). */
async function open(page) {
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(GAME_URL);
    await page.evaluate(() => {
        autoStep = false;
        /** Empties the well, so that the next step finds it done. */
        window.clearWell = () => { queue.length = 0; creatures = []; water = null; };
    });
}

/** Starts a well (from 0) with nothing in it. Nothing climbs unless a test puts it there. */
async function begin(page, wellIndex = 0) {
    await page.evaluate((w) => {
        seedRng(7);
        startGame(w);
        nextOut = Infinity;
    }, wellIndex);
}

/** Runs the engine for `ms` of game time, in frames of 16 ms. */
const run = (page, ms) => page.evaluate((t) => {
    for (let left = t; left > 0; left -= 16) step(Math.min(16, left));
}, ms);

/** Waits out the half second in which a new screen ignores presses. */
const settle = (page) => page.waitForTimeout(550);

module.exports = { GAME_URL, open, begin, run, settle };
