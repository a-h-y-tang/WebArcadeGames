// Shared by the Good Tidings specs.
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

/** Starts a valley with nothing in it: straight, and 240 wide. */
const start = (page, n = 1) => page.evaluate((r) => {
    startGame(r);
    makeValley(20000); // all of it now, so that nothing new turns up later
    things.length = 0;
    for (const row of rows) Object.assign(row, { left: 120, right: 360 });
    runner.x = 240;
}, n);

const advance = (page, frames) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, frames);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Runs one valley the way a careful person might, and says how it went. Runs in
 * the page: page.evaluate(playValley, { n, seed }).
 */
function playValley({ n, seed, seconds = 150 }) {
    let s = seed;
    random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    startGame(n);
    lives = 99;
    let left = lives;
    let t = 0;
    for (; t < seconds * 60 && state === 'playing'; t++) {
        const speed = pace;
        const near = things.filter((o) => !o.open && o.y > distance - 30 && o.y < distance + 330);
        const well = near.find((o) => o.type === 'well' && strength < 85);
        const hearer = near.find((o) => KINDS[o.type].points && o.type !== 'well' && o.y > distance + 40);
        const wish = well ? well.x : hearer ? hearer.x : null;
        let bestX = runner.x;
        let bestCost = Infinity;
        for (let x = 40; x <= VIEW_W - 40; x += 6) {
            let cost = Math.abs(x - runner.x) * 0.05;
            for (let d = 0; d <= 160; d += 20) {
                const b = pathAt(distance + d);
                const room = Math.min(x - b.left, b.right - x) - runner.w / 2;
                if (room < 14) cost += (14 - room) * (d < 80 ? 6 : 2);
            }
            for (const o of near) {
                if (o.type === 'well' || o.type === 'gate') continue;
                const when = Math.max(0, (o.y - distance) / speed);
                if (when > 1.3) continue;
                const gap = Math.abs(o.x + o.vx * when - x) - (o.w + runner.w) / 2;
                if (gap < 12) cost += (12 - gap) * (when < 0.7 ? 8 : 2);
            }
            if (wish !== null) cost += Math.abs(x - wish) * 0.3;
            if (cost < bestCost) { bestCost = cost; bestX = x; }
        }
        const slow = things.some((o) => !['well', 'gate'].includes(o.type) // ease off for what is in the way
            && o.y > distance && o.y < distance + 130 && Math.abs(o.x - runner.x) < 70);
        // Easy does it round trouble and at a thirsty well, then back to an even pace.
        const aim = valley().speed * (slow || (well && well.y < distance + 40 && strength < 60) ? SLOW : 1);
        keys.down = pace > aim + 4;
        keys.up = pace < aim - 4;
        keys.left = bestX < runner.x - 4;
        keys.right = bestX > runner.x + 4;
        const ahead = things.filter((o) => o.type !== 'stone' && !o.open && o.y > distance && o.y < distance + CALL_RANGE)
            .find((o) => Math.abs(o.x + (o.vx * (o.y - distance)) / CALL_SPEED - runner.x) < o.w / 2);
        if (ahead && ahead.type !== 'well' && t % 12 === 0) call();
        step(1 / 60);
        if (state === 'playing') left = lives; // clearing a valley can change it
    }
    for (const k of Object.keys(keys)) keys[k] = false;
    return { cleared: state === 'cleared' || won, lost: 99 - left, seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, advance, finish, playValley };
