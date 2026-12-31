// Shared by the Wagons to Goshen specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    // Not with addInitScript: on file:// pages, storage it has touched is sometimes
    // empty after a reload, which these suites test.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

/** Starts a road with nothing on it and no end in sight. */
const start = (page, n = 1) => page.evaluate((r) => { startGame(r); ahead = []; roadLength = 1e9; }, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Drives one road the way an ordinary person might: leaps a pit somewhere near the
 * middle of the chance it has, give or take `wobble` seconds, and slings no more than
 * once every `rest` seconds. Runs in the page: page.evaluate(playRoad, { n, seed }).
 */
function playRoad({ n, seed, rest = 0.28, wobble = 0.17 }) {
    let s = seed;
    const chance = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    seedRng(seed);
    startGame(n);
    const air = (-2 * JUMP_V) / GRAVITY;
    const planned = new Map(); // pit -> the distance at which to leap it
    let wait = 0;
    let t = 0;
    for (; t < 200 * 60 && state === 'playing'; t++) {
        step(1 / 60);
        wait -= 1 / 60;
        for (const p of pits) {
            const off = p.x - (WAGON_X + WAGON_W - WHEEL_IN);
            if (!planned.has(p)) {
                const room = speed * air - (WAGON_W - 2 * WHEEL_IN) - p.w;
                planned.set(p, room / 2 + (chance() * 2 - 1) * wobble * speed);
            }
            if (off <= planned.get(p) && off > -p.w && wagon.onGround) jump();
        }
        if (wait > 0) continue;
        const rock = rocks.some((r) => r.x < 470 && r.x > WAGON_X);
        const bird = birds.some((b) => b.phase !== 'off' && Math.abs(b.x + BIRD_W / 2 - SLING_X) < 16);
        if (rock || bird) { sling(); wait = rest; }
    }
    return { cleared: state === 'cleared' || won, crashes: crashedHere, seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playRoad };
