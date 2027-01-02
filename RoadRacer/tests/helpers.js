// Shared by the Abundance of Rain specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a run ends

const KEYS = {
    scores: 'abundanceofrain-scores',
    reached: 'abundanceofrain-reached',
    name: 'abundanceofrain-name',
    oldBest: 'roadracer-best',
};

/**
 * Opens the game with these things already saved. The clock stands still: a test moves the
 * game itself with step(), and the page's own time with page.clock.runFor().
 */
async function open(page, saved = {}) {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.clock.install({ time: 0 });
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        // Not with addInitScript: it runs again at a reload, and would undo what the test saved.
        await page.evaluate((items) => {
            localStorage.clear();
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
    await page.clock.pauseAt(60_000);
}

/** Starts at place n with an empty road that stays empty. */
const start = (page, n = 1) => page.evaluate((from) => {
    startGame(from);
    spawnGap = Infinity;
}, n);

const advance = (page, ms) => page.evaluate((n) => { for (let t = 0; t < n; t += 10) step(10); }, ms);

/** Puts a traveller on the road. Left out, x and y are the runner's own. */
const meet = (page, cart = {}) => page.evaluate((c) => {
    carts.push({ x: player.x, y: player.y, w: CAR_W, h: CAR_H, lane: 1, pace: 0.5, kind: 'oxcart', ...c });
}, cart);

/** Ends the run in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.clock.runFor(SETTLE);
}

const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `Player ${i + 1}`, score, place: 1 }));

module.exports = { GAME_URL, SETTLE, KEYS, open, start, advance, meet, finish, five };
