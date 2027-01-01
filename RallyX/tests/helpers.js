// Shared by the Rocks of the Wild Goats specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a game ends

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

/** Starts a place with nobody searching. */
const start = (page, n = 1) => page.evaluate((c) => { startGame(c); searchers = []; }, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one place the way a careful person might, and says how it went: heads for
 * the nearest friend that can be reached before a searcher could cut in, and
 * scatters grain when one is close behind. Runs in the page.
 */
function playPlace({ n, seconds = 300, useGoats = true }) {
    startGame(n);
    lives = 99;
    let caught = 0;
    let lastTile = '';
    let herdAt = -9;
    const key = (cx, cy) => `${cx},${cy}`;
    const plan = () => {
        const { cx, cy } = tileOf(runner);
        const danger = searchers.filter((s) => s.held <= 0.5).map((s) => {
            const at = tileOf(s);
            return distanceField(at.cx, at.cy);
        });
        const slack = (x, y, d) => Math.min(99, ...danger.map((f) => f[y][x] * (RUNNER_SPEED / place().speed) - d));
        // Every tile the runner gets to before any searcher, by the shortest way.
        const seen = new Map([[key(cx, cy), { cx, cy, d: 0, first: null }]]);
        const wanted = new Set(friends.map((f) => key(tileOf(f).cx, tileOf(f).cy)));
        if (bread && grain < 60) wanted.add(key(tileOf(bread).cx, tileOf(bread).cy));
        let best = null;
        for (const at of seen.values()) {
            if (at.d && wanted.has(key(at.cx, at.cy))) return at.first;
            if (at.d && (!best || slack(at.cx, at.cy, at.d) > best.margin)) best = { ...at, margin: slack(at.cx, at.cy, at.d) };
            for (const dir of DIRS) {
                const next = { cx: at.cx + dir.x, cy: at.cy + dir.y, d: at.d + 1, first: at.first || dir };
                if (isWall(next.cx, next.cy) || seen.has(key(next.cx, next.cy)) || slack(next.cx, next.cy, next.d) < 1.5) continue;
                seen.set(key(next.cx, next.cy), next);
                const mouth = caves.findIndex((c) => c.cx === next.cx && c.cy === next.cy);
                if (mouth >= 0) {
                    const twin = caves[mouth ^ 1];
                    if (!seen.has(key(twin.cx, twin.cy))) seen.set(key(twin.cx, twin.cy), { cx: twin.cx, cy: twin.cy, d: next.d, first: next.first });
                }
            }
        }
        return best && best.first;
    };
    let t = 0;
    for (; t < seconds * 60 && state === 'playing'; t++) {
        const { cx, cy } = tileOf(runner);
        const here = key(cx, cy);
        if (here !== lastTile || t % 30 === 0) {
            lastTile = here;
            const dir = plan();
            if (dir) setDirection(dir.x, dir.y);
        }
        const close = searchers.some((s) => s.held <= 0 && Math.hypot(s.x - runner.x, s.y - runner.y) < 90);
        if (useGoats && close && t - herdAt > 60 && grain > 15) { scatterGrain(); herdAt = t; }
        const before = lives;
        step(1 / 60);
        if (state === 'playing' && lives < before) caught++;
    }
    return { cleared: state === 'cleared' || won, caught, seconds: Math.round(t / 60), grain: Math.round(grain), score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playPlace };
