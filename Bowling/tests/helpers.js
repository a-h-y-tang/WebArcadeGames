// Shared by the Bowling specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const BALL_MS = 3000; // longer than any ball takes, from the hand to the next ball

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

const start = (page, n = 1) => page.evaluate((lane) => startGame(lane), n);

/** Plays a whole game ending on these pin counts, and waits for the result card. */
async function finish(page, counts, n = 1) {
    await page.evaluate(([list, lane]) => {
        startGame(lane);
        for (const c of list) roll(c);
        finishGame();
    }, [counts, n]);
    await page.waitForTimeout(400); // the card ignores presses for a moment
}

const OPEN = (pins) => Array.from({ length: 20 }, (_, i) => (i % 2 ? 0 : pins)); // ten times `pins`
const PERFECT = Array(12).fill(10);

module.exports = { GAME_URL, BALL_MS, open, start, finish, OPEN, PERFECT };
