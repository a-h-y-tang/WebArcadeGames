// Shared by the Hand to the Plough specs.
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

/** Starts a field with the count over and neighbours who only plough straight on. */
const start = (page, n = 1) => page.evaluate((f) => {
    startGame(f);
    phase = 'go';
    clock = 0;
    think = (team) => team.dir;
}, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(false); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one field the way an ordinary person might. It thinks only every `look`
 * strides, sometimes takes the second best way, and does not always see the edge
 * coming in between. Runs in the page: page.evaluate(playField, { n, seed }).
 */
function playField({ n, seed, look = 3, slip = 0.2, late = 0.03 }) {
    let s = seed * 7919 + 1;
    const chance = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    seedRng(seed);
    startGame(n);
    let strides = 0;
    while (state === 'playing' && strides < 20000) {
        if (phase === 'go') {
            strides += 1;
            const you = teams[0];
            const ways = waysOn(you);
            const blocked = !ways.includes(you.dir);
            if (ways.length && (strides % look === 0 || (blocked && chance() > late))) {
                const best = ways.map((d) => ({ d, v: roomFor(you, d) })).sort((a, b) => b.v - a.v);
                const { d } = best.length > 1 && chance() < slip ? best[1] : best[0];
                if (d !== you.dir) steer(d);
            }
        }
        step(span() - clock);
    }
    return { cleared: state === 'cleared' || won, yours: rounds.yours, theirs: rounds.theirs, score, strides };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playField };
