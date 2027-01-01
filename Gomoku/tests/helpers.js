// Shared by the desktop and phone tests of Gomoku.
const { gameUrl } = require('../../shared/test-helpers/touch');

const URL = gameUrl('Gomoku');

/** White's replies and results arrive at once, so tests need not wait. */
const quick = (page) => page.evaluate(() => { pace.reply = 0; pace.result = 0; });

/** Opens the game with this much in localStorage. */
async function open(page, saved = {}) {
    await page.goto(URL);
    if (Object.keys(saved).length) {
        await page.evaluate((s) => {
            for (const [k, v] of Object.entries(s)) localStorage.setItem(`gomoku.${k}`, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
    await quick(page);
}

/** Starts a journey at this place. */
async function begin(page, place = 1) {
    await page.evaluate((n) => newJourney(n), place);
}

/** Puts these stones on the board being played, as moves by turns. */
const setUp = (page, moves) => page.evaluate((m) => game.setUp(m), moves);

/** Two sides' stones as a list of moves, the first side's first. */
const weave = (first, second) => first.flatMap((p, i) => (i < second.length ? [p, second[i]] : [p]));

/** Where on the page a board point is. */
const spot = (page, i) => page.evaluate((n) => {
    const box = canvas.getBoundingClientRect();
    const [x, y] = pointAt(n);
    return { x: box.left + x, y: box.top + y };
}, i);

async function click(page, i) {
    const p = await spot(page, i);
    await page.mouse.click(p.x, p.y);
}

// On a board of 15, points are counted along the rows: 112 is the middle.
// You, to play, have four in a row and win at 107 or 112.
const WINNING = weave([108, 109, 110, 111], [0, 30, 60, 90]);
// White, to play, has the four.
const LOSING = weave([0, 2, 4, 30, 32], [108, 109, 110, 111]);

module.exports = { URL, quick, open, begin, setUp, weave, spot, click, WINNING, LOSING };
