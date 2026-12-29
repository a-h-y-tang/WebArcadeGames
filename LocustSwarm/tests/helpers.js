// Shared by the Locust Swarm specs.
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

/** Starts a field where nothing falls, dives or drifts over unless the test makes it. */
const start = (page, n = 1) => page.evaluate((field) => {
    startGame(field);
    huskTimer = diveTimer = cloudTimer = 1e9;
}, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one field the way a fair player might: it steps out from under what is
 * falling, and otherwise lines up on the lowest locust it can reach. `slow` is
 * how often, in ms, it makes up its mind. Runs in the page.
 */
function playField({ n, slow = 150, seconds = 240 }) {
    startGame(n);
    lives = 99;
    let left = lives; // clearing a field can change it
    let t = 0;
    for (; t < seconds * 1000 && state === 'running'; t += 16) {
        if (t % slow < 16) {
            const mid = pot.x + pot.w / 2;
            const falling = [...husks, ...locusts.filter((l) => l.alive && l.dive)]
                .filter((o) => o.y > pot.y - 110 && Math.abs(o.x + o.w / 2 - mid) < pot.w / 2 + 14)
                .sort((a, b) => b.y - a.y)[0];
            if (falling) {
                const away = falling.x + falling.w / 2 > mid ? -1 : 1;
                const blocked = away < 0 ? pot.x < 5 : pot.x + pot.w > WIDTH - 5;
                aimX = mid + (blocked ? -away : away) * 70;
            } else {
                const lead = (l) => l.x + l.w / 2 + marchDir * marchSpeed() * ((pot.y - l.y) / PUFF_SPEED);
                const to = locusts.filter((l) => l.alive && !l.dive)
                    .sort((a, b) => (b.y - a.y) || Math.abs(lead(a) - mid) - Math.abs(lead(b) - mid))[0];
                if (to) aimX = lead(to);
            }
            keys.fire = true;
        }
        step(16);
        if (state === 'running') left = lives;
    }
    keys.fire = false;
    return { cleared: state === 'cleared' || won, hits: 99 - left, seconds: Math.round(t / 1000), score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playField };
