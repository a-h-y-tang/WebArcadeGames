// Shared by the desktop and phone tests of Hex.
const { gameUrl } = require('../../shared/test-helpers/touch');

const URL = gameUrl('Hex');

/** Blue's replies and results arrive at once, so tests need not wait. */
const quick = (page) => page.evaluate(() => { pace.reply = 0; pace.result = 0; });

/** Opens the game with this much in localStorage. */
async function open(page, saved = {}) {
    await page.goto(URL);
    if (Object.keys(saved).length) {
        await page.evaluate((s) => {
            for (const [k, v] of Object.entries(s)) localStorage.setItem(`hex.${k}`, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
    await quick(page);
}

/** Starts a journey at this place. */
const begin = (page, place = 1) => page.evaluate((n) => newJourney(n), place);

/** Starts an empty game for two players. */
const beginDuo = (page) => page.evaluate(() => startDuo([]));

/** Puts these stones on the board being played, as moves by turns. */
const setUp = (page, moves) => page.evaluate((m) => game.setUp(m), moves);

/** Two sides' stones as a list of moves, the first side's first. */
const weave = (first, second) => first.flatMap((p, i) => (i < second.length ? [p, second[i]] : [p]));

/** Where on the page a cell is. */
const spot = (page, i) => page.evaluate((n) => {
    const box = canvas.getBoundingClientRect();
    const [x, y] = cellAt(n);
    return { x: box.left + x, y: box.top + y };
}, i);

async function click(page, i) {
    const p = await spot(page, i);
    await page.mouse.click(p.x, p.y);
}

// Place one is 5 cells by 5, counted along the rows: 12 is the middle.
// Red, to play, is one cell short of the bottom and wins at 21 or 22.
const WINNING = weave([2, 7, 12, 17], [0, 4, 20, 24]);
// Blue, to play, is one cell short of the right side.
const LOSING = weave([0, 2, 4, 20, 22], [10, 11, 12, 13]);

module.exports = { URL, quick, open, begin, beginDuo, setUp, weave, spot, click, WINNING, LOSING };
