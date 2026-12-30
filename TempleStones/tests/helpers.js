const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the menu, with anything given already in the browser's storage. */
async function open(page, stored = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(stored).length) {
        await page.evaluate((all) => {
            for (const [key, value] of Object.entries(all)) {
                localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
            }
        }, stored);
        await page.reload();
    }
}

/** Starts a game and stops the clock, so that only the test moves time on. */
async function startStill(page) {
    await page.locator('#btn-start').click();
    await page.evaluate(() => cancelAnimationFrame(animId));
}

/** Ends a running game with a given score. */
const finish = (page, points) => page.evaluate((p) => { score = p; updateHud(); endGame(); }, points);

const row = (name, score, course = 1) => ({ name, score, course });

module.exports = { GAME_URL, open, startStill, finish, row };
