// Helpers shared by the desktop tests of Honey out of the Rock.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with the clock stopped: nothing moves until a test calls step(). */
async function open(page) {
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(GAME_URL);
    await page.evaluate(() => { autoStep = false; });
}

/** Starts a meadow (from 0) as a player would find it, and the same each time. */
const begin = (page, number = 0) => page.evaluate((n) => { seedRandom(7); startGame(n); }, number);

/** Starts a meadow that stays empty but for what a test puts in it, with the bee not safe. */
async function field(page, number = 0) {
    await begin(page, number);
    await page.evaluate(() => {
        bee.safe = 0;
        foeTimer = Infinity;
        youngTimer = Infinity;
    });
}

/** Waits out the half second in which a new screen ignores presses. */
const settle = (page) => page.waitForTimeout(550);

module.exports = { GAME_URL, open, begin, field, settle };
