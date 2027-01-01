// Shared by the Futoshiki specs.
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

/** Starts a new journey at a board, counted from 1. */
const start = (page, n = 1) => page.evaluate((b) => startJourney(b), n);

/** Writes every number of the answer that is not there yet, but for the last `leave`. */
const solve = (page, leave = 0) => page.evaluate((n) => {
    const missing = numbers.map((_, i) => i).filter((i) => numbers[i] !== answer[i]);
    for (const i of missing.slice(0, missing.length - n)) writeNumber(i, answer[i]);
}, leave);

/** The middle of a square, in page pixels. */
async function at(page, i) {
    const box = await page.locator('#canvas').boundingBox();
    const n = await page.evaluate(() => size);
    return [box.x + (((i % n) + 0.5) * box.width) / n, box.y + ((Math.floor(i / n) + 0.5) * box.height) / n];
}

/** Puts a small board of the test's own in play, written like those in boards.js. */
const useBoard = (page, ...rows) => page.evaluate((r) => {
    BOARDS[0] = { ...BOARDS[0], rows: r };
    startJourney(1);
}, rows);

/**
 * How many ways a board can be filled, up to `most`. It reads the text itself, fills
 * the square with the fewest choices first, and shares nothing with solver.js.
 */
function countAnswers(rows, most = 2) {
    const n = (rows.length + 1) / 2;
    const grid = rows.filter((_, y) => y % 2 === 0).map((row) => [...row].filter((_, x) => x % 2 === 0).map((ch) => Number(ch) || 0));
    const holds = (sign, a, b) => !a || !b || (sign === ' ' ? a !== b : '<^'.includes(sign) ? a < b : a > b);
    const fits = (r, c, v) => {
        for (let k = 0; k < n; k++) if ((k !== c && grid[r][k] === v) || (k !== r && grid[k][c] === v)) return false;
        return (c === 0 || holds(rows[2 * r][2 * c - 1], grid[r][c - 1], v))
            && (c === n - 1 || holds(rows[2 * r][2 * c + 1], v, grid[r][c + 1]))
            && (r === 0 || holds(rows[2 * r - 1][2 * c], grid[r - 1][c], v))
            && (r === n - 1 || holds(rows[2 * r + 1][2 * c], v, grid[r + 1][c]));
    };
    let found = 0;
    const search = () => {
        let best = null;
        for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
                if (grid[r][c]) continue;
                const values = [];
                for (let v = 1; v <= n; v++) if (fits(r, c, v)) values.push(v);
                if (!best || values.length < best.values.length) best = { r, c, values };
            }
        }
        if (!best) { found++; return; }
        for (const v of best.values) {
            grid[best.r][best.c] = v;
            search();
            if (found >= most) break;
        }
        grid[best.r][best.c] = 0;
    };
    search();
    return found;
}

module.exports = { GAME_URL, open, start, solve, at, useBoard, countAnswers };
