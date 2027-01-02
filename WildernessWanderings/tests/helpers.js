// Shared by the Wilderness Wanderings specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops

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

const start = (page, n = 1) => page.evaluate((c) => startGame(c), n);

/** Walks the shortest way through the standards to the camp. */
const solve = (page) => page.evaluate(() => { for (const way of solvePath()) movePlayer(way); });

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Puts a small maze, drawn as text, in place of the current one, with nothing lying
 * in it. Cells are at odd places in the drawing; '#' between two cells is a wall,
 * S is the company and E the camp.
 */
const build = (page, rows) => page.evaluate((drawing) => {
    ROWS = (drawing.length - 1) / 2;
    COLS = (drawing[0].length - 1) / 2;
    const wall = (x, y) => drawing[y][x] === '#';
    maze = Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (__, x) => {
        const [cx, cy] = [2 * x + 1, 2 * y + 1];
        if (drawing[cy][cx] === 'S') player = { x, y };
        if (drawing[cy][cx] === 'E') exit = { x, y };
        return { walls: [wall(cx, cy - 1), wall(cx + 1, cy), wall(cx, cy + 1), wall(cx - 1, cy)] };
    }));
    things = [];
    seen = new Set();
    timeLeft = 60;
}, rows);

const at = (page) => page.evaluate(() => [player.x, player.y]);

module.exports = { GAME_URL, SETTLE, open, start, solve, finish, build, at };
