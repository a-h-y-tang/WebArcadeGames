// Shared by the As Birds Flying specs.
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

/** Starts a place with an empty sky, one raven that never comes, and no shelter. */
const start = (page, n = 1) => page.evaluate((p) => {
    startGame(p);
    waiting = ['raven'];
    nextBird = 1e9;
    swallow.shelter = 0;
}, n);

/** Runs the game on by this many milliseconds. */
const run = (page, ms) => page.evaluate((n) => {
    for (let t = 0; t < n; t += 10) step(10);
}, ms);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; lives = 1; loseLife(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one place through the controls the way an ordinary person might: it looks
 * only every `look` ms, judges heights a little wrong, keeps away from birds above
 * it, goes for eggs, and otherwise climbs over the nearest bird and drops on it.
 * Runs in the page: page.evaluate(playPlace, { n, seed }). Three lives.
 */
function playPlace({ n, seed, look = 180, wobble = 14 }) {
    let s = seed;
    const chance = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    seedRng(seed);
    startGame(n);
    let ms = 0;
    let wait = 0;
    for (; ms < 400000 && state === 'playing'; ms += 10) {
        wait -= 10;
        if (wait <= 0) {
            wait = look * (0.7 + chance() * 0.6);
            const seen = birds.map((b) => ({
                dx: acrossTo(swallow.x, b.x + b.vx * 150),
                dy: b.y - swallow.y + (chance() * 2 - 1) * wobble,
            })).sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
            const danger = seen.find((b) => Math.abs(b.dx) < 120 && b.dy < 6 && b.dy > -130);
            const egg = eggs.filter((e) => e.y > 0).map((e) => ({ dx: acrossTo(swallow.x, e.x), dy: e.y - swallow.y }))
                .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0];
            let go = 0;
            let high = nestLedge().y - 150; // where to be, as a height on the board
            if (danger) {
                go = -Math.sign(danger.dx) || 1;
                high = swallow.y + danger.dy - 60;
            } else if (egg) {
                go = Math.abs(egg.dx) > 10 ? Math.sign(egg.dx) : 0;
                high = swallow.y + egg.dy - 4;
            } else if (seen.length) {
                go = Math.abs(seen[0].dx) > 8 ? Math.sign(seen[0].dx) : 0;
                high = swallow.y + seen[0].dy - (Math.abs(seen[0].dx) < 40 ? 16 : 50);
            }
            high = Math.min(high, water - 50);
            input.left = go < 0;
            input.right = go > 0;
            if (swallow.y > high && swallow.vy > -0.15) flap();
        }
        step(10);
    }
    return { cleared: state === 'cleared' || won, lives, score, seconds: Math.round(ms / 1000) };
}

module.exports = { GAME_URL, SETTLE, open, start, run, finish, playPlace };
