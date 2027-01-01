// Shared by the Tower Defense specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // ms: a little over the pause in which presses left over from play are ignored

const KEYS = {
    save: 'tower-defense-save',
    scores: 'tower-defense-scores',
    name: 'tower-defense-name',
    kept: 'tower-defense-kept',
    oldBest: 'tower-defense-best',
};

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}, query = '') {
    await page.goto(GAME_URL + query);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) {
                localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
            }
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoRun = false; });
}

/** Loses the game in hand with this score, and waits until the page takes presses. */
async function lose(page, points) {
    await page.evaluate((n) => {
        score = n;
        lives = 1;
        spawnCreep({ dist: pathLength - 1, speed: 50, hp: 999 });
        step(0.1);
    }, points);
    await page.waitForTimeout(SETTLE);
}

/** Five scores, 500 down to 100. */
const FIVE = [500, 400, 300, 200, 100].map((score, i) => ({ name: `Friend ${i + 1}`, score, place: i + 1 }));

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const read = (page, fn, arg) => page.evaluate(fn, arg);

module.exports = { GAME_URL, SETTLE, KEYS, FIVE, open, lose, stored, read };
