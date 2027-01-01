const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'livingwater-scores',
    reached: 'livingwater-reached',
    name: 'livingwater-name',
    save: 'livingwater-save',
};

/**
 * Opens the game with `stored` put in localStorage before its scripts run (first load only).
 * The clock stands still, so a test moves time itself with page.clock.runFor().
 */
async function open(page, stored = {}) {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.addInitScript((entries) => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        for (const [key, value] of Object.entries(entries)) {
            localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
    }, stored);
    await page.clock.install({ time: 0 });
    await page.goto(GAME_URL);
    await page.clock.pauseAt(60_000);
}

/** Starts a place (from 0) with pipes, [row, col, type], already laid. For the rules only: the page is not told. */
async function setUp(page, place = 0, pipes = []) {
    await page.evaluate(([n, list]) => {
        newGame(n);
        for (const [r, c, type] of list) game.grid[r][c] = makePipe(type);
    }, [place, pipes]);
}

/** The same through the page: the board is on show and time counts. */
async function begin(page, place = 0, pipes = []) {
    await page.evaluate((n) => startGame(n), place);
    await page.evaluate((list) => {
        for (const [r, c, type] of list) game.grid[r][c] = makePipe(type);
    }, pipes);
}

/** `count` pipes in a line from the rock of the first place, at the left of the middle row. */
const line = (count) => Array.from({ length: count }, (_, i) => [3, i + 1, 'h']);

/** Fails the first place until the game is over, with `filled` pipes the last time. */
async function lose(page, filled = 4) {
    await begin(page);
    await page.evaluate(([list]) => {
        game.pots = 1;
        for (const [r, c, type] of list) game.grid[r][c] = makePipe(type);
        advance(120_000);
    }, [line(filled)]);
    await page.clock.runFor(3000);
}

/** The middle of a square, in page pixels. */
async function square(page, row, col) {
    const box = await page.locator('#canvas').boundingBox();
    return { x: box.x + ((col + 0.5) * box.width) / 9, y: box.y + ((row + 0.5) * box.height) / 7 };
}

const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `Player ${i + 1}`, score, place: 1 }));

module.exports = { GAME_URL, KEYS, open, setUp, begin, line, lose, square, five };
