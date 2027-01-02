// Shared by the Feast of Booths specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with these things already saved. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (!Object.keys(saved).length) return;
    await page.evaluate((items) => {
        for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, saved);
    await page.reload();
}

/** Starts a new journey at a camp, counted from 1. */
const start = (page, n = 1) => page.evaluate((c) => startJourney(c), n);

/** Pitches every booth of the answer that is not there yet, but for the last `leave`. */
const solve = (page, leave = 0) => page.evaluate((n) => {
    const missing = cellsWith(puzzle.solution, BOOTH).filter(([r, c]) => marks[r][c] !== BOOTH);
    for (const [r, c] of missing.slice(0, missing.length - n)) {
        while (marks[r][c] !== BOOTH) cycleCell(r, c);
    }
}, leave);

/** The middle of a square, in page pixels. Row or column -1 is the strip of numbers. */
async function at(page, [r, c]) {
    const box = await page.locator('#canvas').boundingBox();
    const { n, strip } = await page.evaluate(() => ({ n: size, strip: STRIP }));
    const cell = box.width / (n + strip);
    const middle = (i) => (i < 0 ? strip / 2 : strip + i + 0.5) * cell;
    return [box.x + middle(c), box.y + middle(r)];
}

/** Every booth on the board, or every square of sand. */
const booths = (page) => page.evaluate(() => cellsWith(marks, BOOTH));
const sand = (page) => page.evaluate(() => cellsWith(marks, SAND));

/** Puts a small camp of the test's own on the board, written like those in camps.js. */
const useBoard = (page, ...board) => page.evaluate((rows) => {
    CAMPS[0] = { ...CAMPS[0], board: rows };
    startJourney(1);
}, board);

module.exports = { GAME_URL, open, start, solve, at, booths, sand, useBoard };
