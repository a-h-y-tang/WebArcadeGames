// Shared by the Land of Inheritance specs.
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

/** Starts a new journey at a land, counted from 1, that is the same each time. */
const start = (page, n = 1, seed = 7) => page.evaluate(([l, s]) => startJourney(l, s), [n, seed]);

/** Marks every field of the answer that is not there yet, but for the last `leave`. */
const solve = (page, leave = 0) => page.evaluate((n) => {
    const missing = answer.filter((a) => !fields.some((f) => isSame(a, f)));
    for (const field of missing.slice(0, missing.length - n)) markField(field);
}, leave);

/** The middle of a square, in page pixels. */
async function at(page, r, c) {
    const box = await page.locator('#canvas').boundingBox();
    const n = await page.evaluate(() => size);
    return [box.x + ((c + 0.5) * box.width) / n, box.y + ((r + 0.5) * box.height) / n];
}

/** Drags the mouse from one square to another, each [row, column]. */
async function drag(page, from, to) {
    await page.mouse.move(...await at(page, ...from));
    await page.mouse.down();
    await page.mouse.move(...await at(page, ...to), { steps: 4 });
    await page.mouse.up();
}

/** The two corners of a field, each [row, column]. */
const corners = (f) => [[f.r, f.c], [f.r + f.h - 1, f.c + f.w - 1]];

/**
 * Puts a small land of the tests' own in play. Its stones and its one answer:
 *     3 . .        a a a
 *     2 . 4        b c c
 *     . . .        b c c
 */
const useSmall = (page) => page.evaluate(() => {
    startJourney(1, 7);
    size = 3;
    stones = [{ r: 0, c: 0, n: 3 }, { r: 1, c: 0, n: 2 }, { r: 1, c: 2, n: 4 }];
    answer = solveLand(stones, size);
    refresh();
});

/**
 * How many ways a land can be divided, up to `most`. It fills the first open square
 * with every field that could begin there, and shares nothing with survey.js.
 */
function countAnswers(stones, size, most = 2) {
    const stoneAt = new Map(stones.map((s) => [s.r * size + s.c, s.n]));
    const taken = new Array(size * size).fill(false);
    let found = 0;
    const search = () => {
        const first = taken.indexOf(false);
        if (first < 0) { found++; return; }
        const [top, left] = [Math.floor(first / size), first % size];
        for (let h = 1; top + h <= size; h++) {
            for (let w = 1; left + w <= size; w++) {
                const squares = [];
                for (let r = top; r < top + h; r++) for (let c = left; c < left + w; c++) squares.push(r * size + c);
                if (squares.some((s) => taken[s])) break;
                const held = squares.filter((s) => stoneAt.has(s));
                if (held.length > 1) break;
                if (held.length !== 1 || stoneAt.get(held[0]) !== w * h) continue;
                for (const s of squares) taken[s] = true;
                search();
                for (const s of squares) taken[s] = false;
                if (found >= most) return;
            }
        }
    };
    search();
    return found;
}

module.exports = { GAME_URL, open, start, solve, at, drag, corners, useSmall, countAnswers };
