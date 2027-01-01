// Shared by the Uzziah's Engines specs.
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

/** Starts a trial with no wind. */
const startCalm = (page, n = 1) => page.evaluate((level) => { startGame(level); wind = 0; }, n);

/** Shoots at a mark with the aim that hits it, and runs on until the stone is down. */
const hitMark = (page, i = 0) => page.evaluate((k) => {
    const best = solve('you', marks.rival[k]);
    setAim(best.angle, best.power);
    shoot();
    while (stone) step(20);
}, i);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

module.exports = { GAME_URL, SETTLE, open, startCalm, hitMark, finish };
