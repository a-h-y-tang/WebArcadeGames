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
 * lowest in the pile first, with those before a '/' face down. The next card to turn is
 * the last of `stock`, and the one in view the last of `waste`. `home` is the cards home
 * in spades, hearts, diamonds and clubs. They are not a real deal, so undo cannot be used.
 */
const lay = (page, cols, { stock = '', waste = '', home = [0, 0, 0, 0] } = {}) => page.evaluate(([c, s, w, h]) => {
    const read = (text) => text.split(' ').filter(Boolean).map((t) => 'A23456789TJQK'.indexOf(t[0]) * 4 + 'SHDC'.indexOf(t[1]));
    newGame(1);
    const piles = Array.from({ length: 7 }, (_, i) => (c[i] || '').split('/').map(read));
    at = {
        cols: piles.map((parts) => parts.flat()),
        down: piles.map((parts) => (parts.length > 1 ? parts[0].length : 0)),
        stock: read(s), waste: read(w), home: h,
    };
    const there = [...at.cols.flat(), ...at.stock, ...at.waste, ...h.flatMap((n, suit) => Array.from({ length: n }, (_, rank) => rank * 4 + suit))];
    cards.forEach((button, id) => { button.hidden = !there.includes(id); });
    refresh();
}, [cols, stock, waste, home]);

/** Plays the game in hand to a win, leaving out the last `leave` moves. */
const finish = (page, leave = 0) => page.evaluate((n) => {
    const all = findWay(at);
    for (const move of n ? all.slice(0, -n) : all) makeMoves([move]);
}, leave);

/** The button of a card, such as '7H'. */
const card = (page, name) => page.locator('#board .card').nth('A23456789TJQK'.indexOf(name[0]) * 4 + 'SHDC'.indexOf(name[1]));
/** The empty place of a column (0 to 6), the waste (7), the stock (8) or a home (9 to 12). */
const slot = (page, i) => page.locator('#board .slot').nth(i);

/** The board as text, written as `lay` reads it. */
const board = (page) => page.evaluate(() => {
    const write = (list) => list.map((c) => 'A23456789TJQK'[c >> 2] + 'SHDC'[c & 3]).join(' ');
    return {
        cols: at.cols.map((col, i) => (at.down[i] ? `${write(col.slice(0, at.down[i]))} / ${write(col.slice(at.down[i]))}` : write(col))),
        stock: write(at.stock), waste: write(at.waste), home: at.home,
    };
});

/** Waits for cards on their way to arrive. */
const settled = (page) => page.waitForTimeout(280);

/** Where to press a card so as to miss any lying on it. */
const CORNER = { position: { x: 20, y: 8 } };

module.exports = { GAME_URL, open, start, lay, finish, card, slot, board, settled, CORNER };
