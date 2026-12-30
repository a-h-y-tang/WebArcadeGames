// Shared by the Cedars to Joppa specs.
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

/** Starts a work on still water, with a float in the middle of every row and nothing else about. */
const startCalm = (page, n = 1) => page.evaluate((level) => {
    startGame(level);
    work = { ...work, swell: 0, tide: 0, width: 100, gap: 60 };
    for (const lane of lanes) Object.assign(lane, { speed: 0, offset: 150 });
    nextBasket = Infinity;
}, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

module.exports = { GAME_URL, SETTLE, open, startCalm, finish };
