const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Starts a journey at a field and sows its tares at the [column, row] places given. */
async function sownField(page, tares, field = 4) {
    await page.evaluate(([list, n]) => {
        newJourney(n);
        const { plot } = game;
        plot.tares = list.length;
        setTares(plot, list.map(([c, r]) => r * plot.w + c));
        render();
    }, [tares, field]);
}

/** The middle of a square, on the page. */
async function squareAt(page, c, r) {
    return page.evaluate(([x, y]) => {
        const box = document.getElementById('canvas').getBoundingClientRect();
        const p = squareCentre(y * game.plot.w + x);
        return { x: box.x + p.x, y: box.y + p.y };
    }, [c, r]);
}

async function clickSquare(page, c, r, options) {
    const p = await squareAt(page, c, r);
    await page.mouse.click(p.x, p.y, options);
}

const isOpen = (page, c, r) => page.evaluate(([x, y]) => game.plot.open[y * game.plot.w + x], [c, r]);
const isMarked = (page, c, r) => page.evaluate(([x, y]) => game.plot.mark[y * game.plot.w + x], [c, r]);

/** Gathers every square of wheat, and so clears the field. */
const clearField = (page) => page.evaluate(() => {
    const { plot } = game;
    if (!plot.tare) act(0);
    plot.open.forEach((_, i) => { if (!plot.tare[i] && !plot.open[i]) act(i); });
});

/** Roots up a tare. */
const rootUp = (page) => page.evaluate(() => {
    if (!game.plot.tare) act(0);
    act(game.plot.tare.indexOf(true));
});

module.exports = { GAME_URL, sownField, squareAt, clickSquare, isOpen, isMarked, clearField, rootUp };
