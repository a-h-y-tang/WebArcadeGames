// Helpers shared by the desktop tests of Doubting Castle.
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

/** Starts a chamber (from 0) as a player would find it. */
const begin = (page, chamber = 0) => page.evaluate((c) => startGame(c), chamber);

/** Starts a chamber with no inner walls, no doubts and no moment of safety. */
async function arena(page, chamber = 0) {
    await begin(page, chamber);
    await page.evaluate(() => {
        walls = blankRoom();
        doubts.length = 0;
        grace = 0;
    });
}

/** Waits out the half second in which a new screen ignores presses. */
const settle = (page) => page.waitForTimeout(550);

module.exports = { GAME_URL, open, begin, arena, settle };
