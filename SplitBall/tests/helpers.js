const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with the clock in the test's hands, and collects page errors. */
async function open(page, { storage, url = GAME_URL } = {}) {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    if (storage) {
        await page.addInitScript((items) => {
            if (sessionStorage.getItem('seeded')) return;
            sessionStorage.setItem('seeded', '1');
            for (const [k, v] of Object.entries(items)) {
                localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
            }
        }, storage);
    }
    await page.goto(url);
    await page.evaluate(() => { autoStep = false; });
    return errors;
}

/** Starts a journey (or one town of it) with only the sheep given: [kind, x, y, vx, vy]. */
const begin = (page, sheep = [], town = 1) => page.evaluate(([flock, n]) => {
    startJourney();
    if (n > 1) { run.town = n; beginTown(); }
    field.sheep = [];
    for (const s of flock) addSheep(field, ...s);
}, [sheep, town]);

const advance = (page, seconds) => page.evaluate((s) => { tick(s); }, seconds);

/** Closes most of a town in one go: the sheep stands still on the left. */
const clearTown = (page) => page.evaluate(() => {
    field.sheep = [];
    addSheep(field, 'ewe', 2.5 * TILE, 2.5 * TILE, 0, 0);
    setHurdle(field, 4, 10, 'v');
    tick(3);
});

/** Loses every life: a sheep stands in the way of each hurdle. */
const loseAll = (page) => page.evaluate(() => {
    field.sheep = [];
    addSheep(field, 'ewe', 10.5 * TILE, 3.5 * TILE, 0, 0);
    while (state === 'playing') { setHurdle(field, 10, 10, 'v'); tick(1); }
});

/** Page position of the middle of a cell, whichever way up the pasture is drawn. */
const cellPoint = (page, c, r) => page.evaluate(([col, row]) => {
    const box = canvas.getBoundingClientRect();
    const across = tall ? [row, ROWS] : [col, COLS];
    const down = tall ? [col, COLS] : [row, ROWS];
    return { x: box.left + ((across[0] + 0.5) / across[1]) * box.width, y: box.top + ((down[0] + 0.5) / down[1]) * box.height };
}, [c, r]);

module.exports = { GAME_URL, open, begin, advance, clearTown, loseAll, cellPoint };
