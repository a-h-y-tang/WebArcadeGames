// Shared by the Ice Like Morsels specs.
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

/** Starts a water with one floe, small and still in a corner, and nothing else to come. */
const start = (page, n = 1) => page.evaluate((water) => {
    startGame(water);
    floes = [makeFloe(20, 20, 1)];
    safe = 0;
    cruseTimer = 1e9;
}, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one water the way a fair player might: it turns to the floe that will
 * reach it first and throws, and rows clear of one that is close. `slow` is how
 * often, in ms, it makes up its mind. Runs in the page.
 */
function playWater({ n, slow = 200, seconds = 240 }) {
    startGame(n);
    lives = 99;
    let left = lives; // clearing a water can change it
    let t = 0;
    let clock = 0;
    for (; t < seconds * 1000 && state === 'running'; t += 10) {
        clock -= 10;
        if (clock <= 0) {
            clock = slow;
            const seen = floes.map((f) => {
                const dx = across(boat.x, f.x);
                const dy = across(boat.y, f.y);
                const gap = Math.hypot(dx, dy) - f.r - BOAT_R;
                const closing = -(dx * (f.vx - boat.vx) + dy * (f.vy - boat.vy)) / (Math.hypot(dx, dy) || 1);
                return { f, dx, dy, gap, due: closing > 0.005 ? gap / closing : 1e6 + gap };
            });
            const target = seen.sort((a, b) => a.due - b.due)[0];
            const close = seen.find((s) => s.gap < 45 && s.due < 1500);
            const turnTo = (dx, dy) => {
                const want = Math.atan2(dx, -dy);
                const by = Math.atan2(Math.sin(want - boat.angle), Math.cos(want - boat.angle));
                keys.left = by < -0.08;
                keys.right = by > 0.08;
                return Math.abs(by);
            };
            keys.fire = true;
            if (close && safe <= 0) {
                // Off to whichever side is nearer, still throwing.
                const side = Math.sin(Math.atan2(close.dx, -close.dy) - boat.angle) > 0 ? -1 : 1;
                keys.right = side > 0;
                keys.left = side < 0;
                keys.row = Math.cos(Math.atan2(close.dx, -close.dy) - boat.angle) < 0.3;
            } else if (target) {
                const flight = Math.hypot(target.dx, target.dy) / SALT_SPEED;
                const off = turnTo(target.dx + (target.f.vx - boat.vx) * flight, target.dy + (target.f.vy - boat.vy) * flight);
                keys.row = off < 0.4 && target.gap > 190;
            }
        }
        const want = keys.left || keys.right;
        step(10);
        // A person lets go of a turn when it is far enough, not at the next thought.
        if (want && clock < slow - 60) keys.left = keys.right = false;
        if (state === 'running') left = lives;
    }
    keys.fire = keys.left = keys.right = keys.row = false;
    return { cleared: state === 'cleared' || won, hits: 99 - left, seconds: Math.round(t / 1000), score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playWater };
