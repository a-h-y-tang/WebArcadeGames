// Shared by the Sudoku specs.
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

/** Starts a level, counted from 1, laid out just as it is written in puzzles.js. */
const start = (page, n = 1) => page.evaluate((l) => {
    startLevel(l, readSquares(PUZZLES[l - 1].squares));
}, n);

/** Writes every number of the answer that is not there yet, but for the last `leave`. */
const solve = (page, leave = 0) => page.evaluate((n) => {
    const missing = numbers.map((_, i) => i).filter((i) => numbers[i] !== answer[i]);
    for (const i of missing.slice(0, missing.length - n)) writeNumber(i, answer[i]);
}, leave);

/** The middle of a square, in page pixels. */
async function at(page, i) {
    const box = await page.locator('#canvas').boundingBox();
    return [box.x + (((i % 9) + 0.5) * box.width) / 9, box.y + ((Math.floor(i / 9) + 0.5) * box.height) / 9];
}

/**
 * How many ways a board can be filled, up to `most`. It fills the square with the
 * fewest choices first, and shares nothing with solver.js.
 */
function countAnswers(squares, most = 2) {
    const grid = [...squares].map(Number);
    const choices = (i) => {
        const [r, c] = [Math.floor(i / 9), i % 9];
        const used = new Set();
        for (let k = 0; k < 9; k++) {
            used.add(grid[r * 9 + k]).add(grid[k * 9 + c]);
            used.add(grid[(r - (r % 3) + Math.floor(k / 3)) * 9 + c - (c % 3) + (k % 3)]);
        }
        return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => !used.has(v));
    };
    let found = 0;
    const search = () => {
        let best = null;
        for (let i = 0; i < 81; i++) {
            if (grid[i]) continue;
            const values = choices(i);
            if (!best || values.length < best.values.length) best = { i, values };
        }
        if (!best) { found++; return; }
        for (const v of best.values) {
            grid[best.i] = v;
            search();
            if (found >= most) break;
        }
        grid[best.i] = 0;
    };
    search();
    return found;
}

module.exports = { open, start, solve, at, countAnswers };
