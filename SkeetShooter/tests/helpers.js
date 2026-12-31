// Shared by the A Hair's Breadth specs.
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

/** Starts a range with an empty sky and nothing more to be thrown up for a long while. */
const start = (page, n = 1) => page.evaluate((r) => { startGame(r); nextLaunch = 1e9; wind = 0; }, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => {
        score = n;
        misses = MAX_MISSES - 1;
        clays = [{ kind: 'plate', x: 300, y: HEIGHT + 30, vx: 0, vy: 100, hits: 1, turn: 0, spin: 0 }];
        step(1 / 60);
    }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one range the way an ordinary person might: a throw at most every `rest`
 * seconds, at where a clay was a tenth of a second ago plus a guess at its lead,
 * with an unsteady hand. Runs in the page: page.evaluate(playRange, { n, seed }).
 */
function playRange({ n, seed, rest = 0.5, wobble = 13, late = 0.1 }) {
    let s = seed;
    const chance = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    const off = () => (chance() + chance() + chance() - 1.5) * 2 * wobble;
    seedRng(seed);
    startGame(n);
    let wait = 0.3;
    let t = 0;
    for (; t < 200 * 60 && state === 'playing'; t++) {
        step(1 / 60);
        wait -= 1 / 60;
        if (wait > 0) continue;
        // The clay nearest the ground on its way down, or else whichever is up longest.
        const seen = clays.filter((c) => c.y < HEIGHT - 60);
        if (!seen.length) continue;
        seen.sort((a, b) => (b.vy - a.vy));
        const c = seen[0];
        const guess = late * chance(); // the part of the lead that was misjudged
        fireAt(c.x - c.vx * guess + off(), c.y - c.vy * guess + off());
        wait = rest;
    }
    return { cleared: state === 'cleared' || won, misses: missedHere, seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playRange };
