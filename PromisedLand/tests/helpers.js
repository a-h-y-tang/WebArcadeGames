// Shared by the Promised Land specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600;      // ms: a little over the pause after play stops
const FRAME_CELLS = 236; // the one-cell border of a 60x60 grid

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoRun = false; });
}

/** Starts at land n with the clock stopped, so a test can move things itself. */
const startFrozen = (page, n = 1) => page.evaluate((land) => { autoRun = false; startGame(land); }, n);

/**
 * Clears the foxes out of the way and parks the whirlwind, quite still, in a far
 * corner, so a test can drive the marker without anything interrupting it.
 */
const isolate = (page) => page.evaluate(() => {
    foxes.length = 0;
    setWhirlwind(53.5 * CELL, 55.5 * CELL, 57.5 * CELL, 55.5 * CELL);
});

/** Advances the game by this many fixed steps. */
const step = (page, steps = 1) => page.evaluate((n) => { for (let i = 0; i < n; i++) stepGame(DT); }, steps);

/** Puts the marker on a lattice point with no fence in progress. */
const place = (page, px, py) => page.evaluate(([x, y]) => setPlayerAt(x, y), [px, py]);

/** Takes a list of [dx, dy] lattice steps. Returns whether each was accepted. */
const walk = (page, dirs) => page.evaluate((list) => list.map(([dx, dy]) => tryStep(dx, dy)), dirs);

/** Claims the whole grid but for one open rectangle, for a claim with a known answer. */
const openOnly = (page, x0, x1, y0, y1) => page.evaluate(([ax, bx, ay, by]) => {
    for (let x = 0; x < GRID_W; x++) {
        for (let y = 0; y < GRID_H; y++) setClaimed(x, y, !(x >= ax && x <= bx && y >= ay && y <= by));
    }
    recountClaimed();
}, [x0, x1, y0, y1]);

/** Clears the land in hand by the rules: one short fence, the rest already owned. */
async function clearLand(page) {
    await openOnly(page, 1, 9, 1, 8);
    await page.evaluate(() => {
        foxes.length = 0;
        setWhirlwind(7.5 * CELL, 4.5 * CELL, 8.5 * CELL, 4.5 * CELL);
    });
    await place(page, 5, 1);
    await walk(page, new Array(8).fill([0, 1]));
}

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; lives = 1; killPlayer('fox'); }, points);
    await page.waitForTimeout(SETTLE);
}

const read = (page, fn, arg) => page.evaluate(fn, arg);

module.exports = { GAME_URL, SETTLE, FRAME_CELLS, open, startFrozen, isolate, step, place, walk, openOnly, clearLand, finish, read };
