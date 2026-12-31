// Shared by the Pleasant Places specs.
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

/** Starts a place with the count over and a neighbour who only goes straight on. */
const start = (page, n = 1) => page.evaluate((f) => {
    startGame(f);
    phase = 'go';
    clock = 0;
    think = (walker) => walker.dir;
}, n);

/** Wins the round in hand, which decides the place: 102 points, and 150 if none were lost. */
const winPlace = (page) => page.evaluate(() => {
    rounds.yours = ROUNDS - 1;
    ground[rival().y][rival().x - 1] = BLOCK;
    stride();
});

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(false); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one place the way an ordinary person might. It thinks only every `look`
 * strides, misjudges how much room there is by up to `wobble`, and is sometimes too
 * `late` to turn from an edge that comes in between. Runs in the page: page.evaluate(playPlace, { n, seed }).
 */
function playPlace({ n, seed, look = 3, wobble = 0.25, late = 0.04 }) {
    let s = seed * 7919 + 1;
    const chance = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    seedRng(seed);
    startGame(n);
    let strides = 0;
    while (state === 'playing' && strides < 20000) {
        if (phase === 'go') {
            strides += 1;
            const ways = waysOn(you());
            const blocked = !ways.includes(you().dir);
            if (ways.length && (strides % look === 0 || (blocked && chance() > late))) {
                const best = ways.map((d) => ({ d, v: roomFor(you(), d) * (1 + (chance() * 2 - 1) * wobble) }))
                    .reduce((a, b) => (b.v > a.v ? b : a));
                if (best.d !== you().dir) steer(best.d);
            }
        }
        step(span() - clock);
    }
    return { cleared: state === 'cleared' || won, yours: rounds.yours, theirs: rounds.theirs, score, strides };
}

module.exports = { GAME_URL, SETTLE, open, start, winPlace, finish, playPlace };
