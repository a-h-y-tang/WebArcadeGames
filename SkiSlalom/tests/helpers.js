// Shared by the Ski Slalom specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops by itself
const HILL_COUNT = 12;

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

/** Starts hill n with only these gates and trees on it. */
const start = (page, { n = 1, gates = [], trees = [] } = {}) => page.evaluate(([hillNo, g, t]) => {
    startGame(hillNo);
    course.gates = g.map((gate) => ({ half: 60, state: 'ahead', color: 'red', ...gate }));
    course.trees = t.map((tree) => ({ size: 1, hit: false, ...tree }));
}, [n, gates, trees]);

const advance = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s * 120); i++) step(1 / 120);
}, seconds);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Skis one hill the way a careful person might: make for the next gate, then straight down
 * through it. Runs in the page: page.evaluate(skiHill, { n }). `late` is how many seconds
 * after passing a gate it turns for the next. `tuck` crouches when there is no turning
 * to do. `idle` never touches the keys.
 */
function skiHill({ n, late = 0, tuck = false, idle = false }) {
    startGame(n);
    const { gates } = course;
    let wait = 0;
    let steps = 0;
    for (; state === 'running' && steps < 120 * 90; steps++) {
        const passed = tally.passed + tally.missed;
        const gate = gates[passed];
        const dx = gate && !idle && wait <= 0 ? gate.x - skier.x : 0;
        keys.left = dx < -2;
        keys.right = dx > 2;
        keys.tuck = tuck && !idle && Math.abs(dx) <= 2;
        step(1 / 120);
        wait = tally.passed + tally.missed > passed ? late : wait - 1 / 120;
    }
    for (const k of Object.keys(keys)) keys[k] = false;
    return { state, won, lives, score, missed: tally.missed, seconds: tally.time, par: course.par };
}

module.exports = { GAME_URL, SETTLE, HILL_COUNT, open, start, advance, finish, skiHill };
