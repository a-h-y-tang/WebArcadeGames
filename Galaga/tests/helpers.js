// Helpers shared by the desktop tests of Abram's Watch.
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
        /** Drives off every bird of the hour, the second flock's too. */
        window.clearSky = () => {
            flight = 2;
            for (const b of birds) b.gone = true;
        };
    });
}

/**
 * Starts an hour (from 0) with every bird in its place. No bird swoops and no
 * twig falls unless a test asks for it.
 */
async function begin(page, hourIndex = 0) {
    await page.evaluate((h) => {
        seedRng(7);
        startGame(h);
        settleFlock();
        nextSwoop = Infinity;
        nextTwig = Infinity;
    }, hourIndex);
}

/** Runs the engine for `ms` of game time, in frames of 1/60 s. */
const run = (page, ms) => page.evaluate((t) => {
    for (let left = t; left > 0; left -= 16) step(Math.min(16, left));
}, ms);

/** Waits out the half second in which a new screen ignores presses. */
const settle = (page) => page.waitForTimeout(550);

module.exports = { GAME_URL, open, begin, run, settle };
