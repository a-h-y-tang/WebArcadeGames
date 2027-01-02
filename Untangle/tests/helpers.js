const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with these things saved. Fails the test if the page throws. */
async function open(page, saved = {}) {
    page.on('pageerror', (e) => { throw e; });
    await page.goto(GAME_URL);
    if (!Object.keys(saved).length) return;
    await page.evaluate((items) => {
        for (const [key, value] of Object.entries(items)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    }, saved);
    await page.reload();
}

/** Starts a net afresh, leaving the menu. */
const start = (page, number = 1) => page.evaluate((n) => newGame(n), number);

/** Lays out known dots and lines in place of the net in hand. */
const lay = (page, dots, lines) => page.evaluate(([d, l]) => {
    newGame(1);
    net = { lines: l, start: d.map(([x, y]) => ({ x, y })), answer: null };
    dots = net.start;
    refresh();
}, [dots, lines]);

const move = (page, dot, x, y) => page.evaluate((to) => moveDot(...to), [dot, x, y]);

/** Puts one dot after another where it is in the answer, until nothing crosses. */
const solve = (page) => page.evaluate(() => {
    net.answer.forEach(({ x, y }, i) => { if (state === 'playing') moveDot(i, x, y); });
});

/** Where a dot is on the page. */
const placeOf = (page, dot) => page.evaluate((i) => {
    const box = document.querySelector('#board').getBoundingClientRect();
    return { x: box.x + dots[i].x * box.width / SIZE, y: box.y + dots[i].y * box.height / SIZE };
}, dot);

/** A point of the board, in its own units, as a point on the page. */
const pointAt = (page, x, y) => page.evaluate(([u, v]) => {
    const box = document.querySelector('#board').getBoundingClientRect();
    return { x: box.x + u * box.width / SIZE, y: box.y + v * box.height / SIZE };
}, [x, y]);

/** Drags a dot with the mouse to a point of the board. */
async function drag(page, dot, x, y) {
    const from = await placeOf(page, dot);
    const to = await pointAt(page, x, y);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
}

const SQUARE = [[100, 100], [500, 100], [500, 500], [100, 500]];
const DIAGONALS = [[0, 2], [1, 3]];

module.exports = { GAME_URL, open, start, lay, move, solve, placeOf, pointAt, drag, SQUARE, DIAGONALS };
