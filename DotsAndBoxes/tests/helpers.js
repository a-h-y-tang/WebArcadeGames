// Shared by the Dots and Boxes tests.
const path = require('path');
const { pathToFileURL } = require('url');
const { expect } = require('@playwright/test');

const URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Takes out the waits: Red's thinking and the pause before the result. */
const quick = (page) => page.evaluate(() => { Object.assign(pace, { reply: 0, result: 0 }); });

/** Opens the game with these saves, given by the last part of their key, and no others. */
async function open(page, saves = {}) {
    await page.goto(URL);
    await page.evaluate((all) => {
        localStorage.clear();
        for (const [key, value] of Object.entries(all)) {
            localStorage.setItem(`dotsandboxes-${key}`, typeof value === 'string' ? value : JSON.stringify(value));
        }
    }, saves);
    await page.reload();
    await quick(page);
}

const begin = (page, field = 1) => page.evaluate((n) => newJourney(n), field);

/**
 * Draws every line of the board but those in `left`. Of the boxes that closes,
 * the first `red` are red's and the rest blue's.
 */
const setUp = (page, { left, red = 0, turn = 1 }) => page.evaluate((s) => {
    const pos = newPosition(game.board);
    pos.turn = s.turn;
    pos.lines = pos.lines.map((_, i) => (s.left.includes(i) ? 0 : 1));
    let reds = s.red;
    pos.boxes = pos.boxes.map((_, b) => {
        if (openSides(game.board, pos, b)) return 0;
        return reds-- > 0 ? -1 : 1;
    });
    startFrom(pos);
}, { left, red, turn });

const position = (page) => page.evaluate(() => structuredClone(game.pos));
const drawn = async (page) => (await position(page)).lines.filter(Boolean).length;

/** Where the middle of a line is on the page. */
const spot = (page, i) => page.evaluate((n) => {
    const box = canvas.getBoundingClientRect();
    const [x, y] = middleOf(n);
    return { x: box.left + x, y: box.top + y };
}, i);

async function click(page, i) {
    const p = await spot(page, i);
    await page.mouse.click(p.x, p.y);
}

/** Waits until it is your turn. */
const waitForTurn = (page) => expect.poll(() => page.evaluate(() => yourTurn())).toBe(true);

// For field 1, three boxes by three. Lines 0 to 11 go across, 12 to 23 up and down.
const WINNING = { left: [0], red: 2 };            // blue to draw line 0, for 7 boxes to 2
const LOSING = { left: [0], red: 6, turn: -1 };   // red to draw line 0, for 7 boxes to 2
module.exports = { URL, quick, open, begin, setUp, position, drawn, spot, click, waitForTurn, WINNING, LOSING };
