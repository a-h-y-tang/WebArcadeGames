// Helpers shared by the desktop tests of Dan's Rearguard.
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

/** Starts a place (from 0) as a player would find it, and the same each time. */
const begin = (page, number = 0) => page.evaluate((n) => { seedRandom(7); startGame(n); }, number);

/**
 * Starts a place with nobody in it, no moment of safety and no wind. A lone
 * scorpion that cannot move keeps the place from being cleared.
 */
async function field(page, number = 0) {
    await begin(page, number);
    await page.evaluate(() => {
        beasts.length = 0;
        stragglers.length = 0;
        watchman.safe = 0;
        spawnBeast('scorpion', EDGE + 20, EDGE + 20).speed = 0;
    });
}

/** Waits out the half second in which a new screen ignores presses. */
const settle = (page) => page.waitForTimeout(550);

module.exports = { GAME_URL, open, begin, field, settle };
