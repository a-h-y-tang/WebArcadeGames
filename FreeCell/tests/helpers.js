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

/** Deals a game, leaving the menu. */
const start = (page, deal = 1, number) => page.evaluate(([d, n]) => newGame(d, n), [deal, number]);

/**
 * Lays out known cards, written like '7H' or 'TC'. `cols` is one string a column, the
 * highest card first; `cells` is one string; `home` is the cards home in clubs,
 * diamonds, hearts and spades. They are not a real deal, so undo cannot be used.
 */
const lay = (page, cols, cells = '', home = [0, 0, 0, 0]) => page.evaluate(([c, f, h]) => {
    const read = (text) => text.split(' ').filter(Boolean).map((t) => 'A23456789TJQK'.indexOf(t[0]) * 4 + 'CDHS'.indexOf(t[1]));
    newGame(1);
    const free = read(f);
    at = { cols: Array.from({ length: 8 }, (_, i) => read(c[i] || '')), cells: [0, 1, 2, 3].map((i) => free[i] ?? null), home: h };
    const there = [...at.cols.flat(), ...at.cells, ...h.flatMap((n, suit) => Array.from({ length: n }, (_, rank) => rank * 4 + suit))];
    cards.forEach((button, id) => { button.hidden = !there.includes(id); });
    refresh();
}, [cols, cells, home]);

/** Plays the game in hand to a win, leaving out the last `leave` moves. */
const finish = (page, leave = 0) => page.evaluate((n) => {
    const all = findWay(at);
    for (const move of n ? all.slice(0, -n) : all) makeMoves([move]);
}, leave);

/** The button of a card, such as '7H'. */
const card = (page, name) => page.locator('#board .card').nth('A23456789TJQK'.indexOf(name[0]) * 4 + 'CDHS'.indexOf(name[1]));
/** The empty place in the top row (0 to 3 cells, 4 to 7 homes) or the columns (8 to 15). */
const slot = (page, i) => page.locator('#board .slot').nth(i);

/** The board as text: a list of columns, the cells and the homes. */
const board = (page) => page.evaluate(() => {
    const write = (c) => (c === null ? '--' : 'A23456789TJQK'[c >> 2] + 'CDHS'[c & 3]);
    return { cols: at.cols.map((col) => col.map(write).join(' ')), cells: at.cells.map(write).join(' '), home: at.home };
});

/** Waits for cards on their way to arrive. */
const settled = (page) => page.waitForTimeout(280);

module.exports = { GAME_URL, open, start, lay, finish, card, slot, board, settled };
