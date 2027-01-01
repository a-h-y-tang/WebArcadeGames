// Shared by the Knit Together specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const RUN = 'knittogether-run';
const SCORES = 'knittogether-scores';

/** Opens the game with these localStorage values already there. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
}

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

/** Solves the board in play from empty with the fewest moves, after `waste` wasted ones. */
const solve = (page, waste = 0) => page.evaluate((n) => {
    for (let i = 0; i < n; i++) { tie(0); undo(); }
    answer.forEach((count, p) => { for (let i = 0; i < count; i++) tie(p); });
}, waste);

/** Where a point of the board, in cells, is on the page. */
async function spot(page, x, y) {
    const box = await page.locator('#canvas').boundingBox();
    const size = await page.evaluate(() => board.size);
    return { x: box.x + (x / size) * box.width, y: box.y + (y / size) * box.height };
}

/** The middle of a house on the page. */
async function houseSpot(page, h) {
    const { r, c } = await page.evaluate((i) => board.houses[i], h);
    return spot(page, c + 0.5, r + 0.5);
}

module.exports = { GAME_URL, RUN, SCORES, open, stored, solve, spot, houseSpot };
