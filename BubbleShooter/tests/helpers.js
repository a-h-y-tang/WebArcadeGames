// Shared by the Clusters of Eshcol specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 800; // a little over the pause after play stops by itself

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

/** Starts a place with nothing on the vine, for a test to hang its own. */
const startBare = (page, n = 1) => page.evaluate((p) => {
    startGame(p);
    for (const row of grid) row.fill(null);
}, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one place the way a careful person might: look at where each angle would
 * land, take the best, and be a little off with the aim. Runs in the page:
 * page.evaluate(playPlace, { n, seed }).
 */
function playPlace({ n, seed, wobble = 0.012, limit = 150 }) {
    let s = seed;
    const roll = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    random = roll;
    startGame(n);

    const worth = (cell, kind) => {
        if (!cell) return -Infinity;
        const { r, c } = cell;
        grid[r][c] = kind;
        const group = getCluster(r, c, kind);
        let value;
        if (group.length >= 3) {
            for (const [a, b] of group) grid[a][b] = null;
            value = 100 + group.length * 10 + getFloating().length * 20;
            for (const [a, b] of group) grid[a][b] = kind;
        } else {
            value = group.length * 12 - r * 4;
        }
        grid[r][c] = null;
        return value;
    };
    const look = (kind) => {
        let best = { value: -Infinity, angle: -Math.PI / 2 };
        for (let a = MIN_ANGLE; a <= MAX_ANGLE; a += 0.03) {
            const value = worth(traceShot(a).cell, kind);
            if (value > best.value) best = { value, angle: a };
        }
        return best;
    };

    let t = 0;
    for (; t < limit && state === 'ready'; t++) {
        const now = look(shooter.color);
        const next = look(shooter.nextColor);
        if (next.value > now.value) swapFruit();
        aim((next.value > now.value ? next : now).angle + (roll() - 0.5) * 2 * wobble);
        fire();
        for (let i = 0; i < 2000 && state === 'firing'; i++) stepMovingBubble();
    }
    return { state, tosses, sag, score, cleared: state === 'cleared' || state === 'won' };
}

module.exports = { GAME_URL, SETTLE, open, startBare, finish, playPlace };
