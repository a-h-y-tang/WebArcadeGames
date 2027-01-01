// Shared by the desktop and phone tests of Nine Men's Morris.
const { gameUrl } = require('../../shared/test-helpers/touch');

const URL = gameUrl('NineMensMorris');

/** Black answers and results arrive at once, so tests need not wait. */
const quick = (page) => page.evaluate(() => { pace.reply = 0; pace.result = 0; });

/** Opens the game with this much in localStorage. */
async function open(page, saved = {}) {
    await page.goto(URL);
    if (Object.keys(saved).length) {
        await page.evaluate((s) => {
            for (const [k, v] of Object.entries(s)) localStorage.setItem(`ninemensmorris-${k}`, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
    await quick(page);
}

/** Starts a journey at this place. */
async function begin(page, place = 1) {
    await page.evaluate((n) => newJourney(n), place);
}

/** Sets up a position on the board being played. */
const setUp = (page, position) => page.evaluate((p) => game.setUp(p), position);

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

// White, to play, takes the third last black stone by sliding 4 to 1.
const WINNING = { white: [0, 4, 2, 18], black: [9, 13, 22], turn: 1 };
// Black, to play, slides 4 to 1 and takes White's third last stone. Play it at place 12, where Black never slips.
const LOSING = { white: [9, 14, 18], black: [0, 4, 2, 10, 17], turn: 2 };

module.exports = { URL, quick, open, begin, setUp, spot, click, WINNING, LOSING };
