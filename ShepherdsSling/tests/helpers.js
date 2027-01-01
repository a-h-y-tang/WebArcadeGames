// Shared by the Shepherd's Sling specs.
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

/** Starts a fold with an empty sky: nothing comes unless the test puts it there. */
const start = (page, n = 1) => page.evaluate((f) => {
    startGame(f);
    nextIn = Infinity;
    fold().sway = 0;
}, n);

const advance = (page, frames) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, frames);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Keeps one fold the way a careful person might, and says how it went. It sees
 * only what the board shows, moves the basket with the keys, makes up its mind
 * `every` frames (a bit over twice a second), and is up to 14 units out in its aim. Runs in the page: page.evaluate(playFold, { n, seed }).
 */
function playFold({ n, seed, every = 26, seconds = 180 }) {
    let s = seed;
    random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    let e = seed;
    const error = () => { e = (e * 48271) % 2147483647; return (e / 2147483647 - 0.5) * 28; };
    startGame(n);
    lives = 99;
    let left = lives;
    let t = 0;
    let goal = basket.y;
    for (; t < seconds * 60 && state === 'playing'; t++) {
        if (t % every === 0) {
            // The one that will be at the fold soonest, less those a stone is on its way to.
            const taken = (b) => stones.filter((o) => Math.abs(o.y - b.y) < 28 && o.x > b.x).length >= b.balloons;
            const next = beasts.filter((b) => b.x > 10 && !taken(b))
                .sort((a, b) => (FOLD_X - a.x) / a.speed - (FOLD_X - b.x) / b.speed)[0];
            goal = next ? next.y + error() : VIEW_H / 2;
            const rock = rocks.find((r) => r.x > 300 && Math.abs(r.y - goal) < 36);
            const stopped = rock && stones.some((o) => Math.abs(o.y - rock.y) < 10 && o.x > rock.x);
            if (rock && !stopped && rock.x > 420) goal = rock.y + (basket.y < rock.y ? -40 : 40);
            goal = clamp(goal, BASKET_TOP, BASKET_BOTTOM);
            if (beasts.some((b) => b.x > 10 && !taken(b) && Math.abs(b.y - basket.y) < 22)
                || rocks.some((r) => Math.abs(r.y - basket.y) < 8)) sling();
        }
        keys.up = basket.y > goal + 5;
        keys.down = basket.y < goal - 5;
        step(1 / 60);
        if (state === 'playing') left = lives; // clearing a fold can change it
    }
    keys.up = keys.down = false;
    return { cleared: state === 'cleared' || won, lost: 99 - left, seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, advance, finish, playFold };
