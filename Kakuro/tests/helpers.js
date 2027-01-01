// Shared by the Kakuro specs.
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
    const missing = map.squares.filter((i) => numbers[i] !== answer[i]);
    for (const i of missing.slice(0, missing.length - n)) writeNumber(i, answer[i]);
}, leave);

/** The middle of a square, in page pixels. */
async function at(page, i) {
    const box = await page.locator('#canvas').boundingBox();
    const n = await page.evaluate(() => size);
    return [box.x + (((i % n) + 0.5) * box.width) / n, box.y + ((Math.floor(i / n) + 0.5) * box.height) / n];
}

/** Puts a small board of the test's own in play, written like those in boards.js. */
const useBoard = (page, rows) => page.evaluate((r) => {
    BOARDS[0] = { ...BOARDS[0], rows: r };
    startJourney(1);
}, rows);

/**
 * How many ways a board can be filled, up to `most`. It reads the text itself, fills the
 * square with the fewest choices first, and shares nothing with the game's own solver.
 */
function countAnswers(rows, most = 2) {
    const black = (r, c) => !rows[r] || !rows[r][c] || rows[r][c] === '#';
    const mine = {};
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
        for (let r = 0; r < rows.length; r++) {
            for (let c = 0; c < rows.length; c++) {
                if (black(r, c) || !black(r - dr, c - dc)) continue;
                const run = { left: 0, empty: 0, used: new Set() };
                for (let [y, x] = [r, c]; !black(y, x); y += dr, x += dc) {
                    run.left += Number(rows[y][x]);
                    run.empty++;
                    (mine[[y, x]] = mine[[y, x]] || []).push(run);
                }
            }
        }
    }
    const fits = (run, v) => {
        if (run.used.has(v)) return false;
        const others = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((w) => w !== v && !run.used.has(w));
        const [rest, need] = [run.left - v, run.empty - 1];
        const sum = (list) => list.reduce((a, b) => a + b, 0);
        return need ? rest >= sum(others.slice(0, need)) && rest <= sum(others.slice(-need)) : rest === 0;
    };
    const todo = new Set(Object.keys(mine));
    let found = 0;
    const search = () => {
        let best = null;
        for (const key of todo) {
            const values = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => mine[key].every((run) => fits(run, v)));
            if (!best || values.length < best.values.length) best = { key, values };
        }
        if (!best) { found++; return; }
        todo.delete(best.key);
        for (const v of best.values) {
            for (const run of mine[best.key]) { run.used.add(v); run.left -= v; run.empty--; }
            search();
            for (const run of mine[best.key]) { run.used.delete(v); run.left += v; run.empty++; }
            if (found >= most) break;
        }
        todo.add(best.key);
    };
    search();
    return found;
}

module.exports = { GAME_URL, open, start, solve, at, useBoard, countAnswers };
