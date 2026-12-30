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

/** Deals a hole, leaving the menu. */
const start = (page, hole = 1, number) => page.evaluate(([h, n]) => newGame(h, n), [hole, number]);

/**
 * Lays out known cards, written like '7H' or 'TC'. `cols` is one string a column and
 * `stock` one string, both with the next card last. They become the deal of the hole
 * in hand, so undo and restart work. They cannot be saved and read back.
 */
const lay = (page, cols, top, stock = '', hole = 1) => page.evaluate(([c, t, s, h]) => {
    const read = (text) => text.split(' ').filter(Boolean).map((w) => 'A23456789TJQK'.indexOf(w[0]) * 4 + 'SHDC'.indexOf(w[1]));
    newGame(h);
    dealt = { ...dealt, cols: Array.from({ length: 7 }, (_, i) => read(c[i] || '')), stock: read(s), top: read(t)[0] };
    at = dealt;
    refresh();
}, [cols, top, stock, hole]);

/** Plays the hole in hand until it is cleared, leaving out the last `leave` moves. */
const clear = (page, leave = 0) => page.evaluate((n) => {
    const way = findWay(at);
    for (const move of way.slice(0, way.length - n)) makeMove(move);
}, leave);

/** Turns up the whole stock, then plays whatever goes until nothing does. */
const runOut = (page) => page.evaluate(() => {
    while (state === 'playing') makeMove(at.stock.length ? FLIP : at.cols.findIndex((_, i) => canPlay(at, i)));
});

const column = (page, n) => page.locator('#board .column').nth(n - 1);

module.exports = { GAME_URL, open, start, lay, clear, runOut, column };
