// Shared by the Seedtime and Harvest specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause in which a new card ignores presses

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    // Not with addInitScript: that would run again on the reloads these suites test.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

/** Starts a journey at field n with you to move, on this board if one is given. */
const start = (page, n = 1, board = null, extra = {}) => page.evaluate(([f, b, more]) => {
    startJourney(f);
    Object.assign(journey, { turn: 1 }, b && { board: b }, more);
    settle();
}, [n, board, extra]);

/** Boards one sowing (key 6) from the end, by how the field then goes for you. */
const ENDS = {
    won: [0, 0, 0, 0, 0, 1, 20, 1, 0, 0, 0, 0, 0, 10],   // 21 to 11
    lost: [0, 0, 0, 0, 0, 1, 5, 1, 0, 0, 0, 0, 0, 10],   // 6 to 11
    tied: [0, 0, 0, 0, 0, 1, 10, 1, 0, 0, 0, 0, 0, 10],  // 11 to 11
};

/** Plays the last sowing of a field so that it is won, lost or tied, and shows the result. */
async function finish(page, how) {
    await page.evaluate((b) => {
        Object.assign(journey, { board: b.slice(), turn: 1, phase: 'play' });
        settle();
        sow(5);
        settle();
        step(5);
    }, ENDS[how]);
    await page.waitForTimeout(SETTLE);
}

module.exports = { GAME_URL, SETTLE, ENDS, open, start, finish };
