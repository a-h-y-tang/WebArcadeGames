// Shared by the Vineyard Keeper specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops by itself

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

/** Starts a vineyard with no visitors. `bare` also takes away the grapes and the caterpillars. */
const start = (page, n = 1, bare = false) => page.evaluate(([field, empty]) => {
    startGame(field);
    hopperTimer = snailTimer = 1e9;
    if (!empty) return;
    for (const row of grapes) row.fill(0);
    // One segment is left, out of the way, or the vineyard would be cleared.
    trains = [{ segs: [{ x: -90, y: 0, px: -90, py: 0, dir: 1 }], vdir: 1, rush: false }];
}, [n, bare]);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one vineyard the way a fair player might: it keeps clear of what comes
 * near, and otherwise lines up on the lowest segment and flicks. `slow` is how
 * often, in ms, it makes up its mind. Runs in the page.
 */
function playField({ n, slow = 150, seconds = 300 }) {
    startGame(n);
    lives = 99;
    let left = lives; // clearing a vineyard can change it
    let t = 0;
    keys.fire = true;
    for (; t < seconds * 1000 && state === 'running'; t += 16) {
        if (t % slow < 16) {
            const segs = trains.flatMap((tr) => tr.segs).map((s) => ({ ...glide(s), dir: s.dir }));
            const pests = hopper ? [...segs, hopper] : segs;
            const danger = (x, y) => pests.reduce((sum, p) => {
                const d = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
                return sum + (d < 5 ? (5 - d) ** 3 : 0);
            }, 0);
            const target = segs.filter((s) => s.x >= 0 && s.x < COLS && s.y < keeper.y - 1)
                .sort((a, b) => b.y - a.y || Math.abs(a.x - keeper.x) - Math.abs(b.x - keeper.x))[0];
            const lead = target ? clamp(target.x + target.dir * ((keeper.y - target.y) / PEBBLE_SPEED / field().pace), 0, COLS - 1) : 12;
            let bestAt = null;
            for (let x = Math.max(0, keeper.x - 5); x <= Math.min(COLS - 1, keeper.x + 5); x++) {
                for (let y = Math.max(BAND_TOP, keeper.y - 4); y <= Math.min(ROWS - 1, keeper.y + 4); y++) {
                    const cost = danger(x, y) * 3 + Math.abs(x - lead) + Math.abs(y - (ROWS - 2)) * 0.5;
                    if (!bestAt || cost < bestAt.cost) bestAt = { x, y, cost };
                }
            }
            aim = { x: bestAt.x, y: bestAt.y };
        }
        step(16);
        if (state === 'running') left = lives;
    }
    keys.fire = false;
    aim = null;
    return { cleared: state === 'cleared' || won, hits: 99 - left, seconds: Math.round(t / 1000), score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playField };
