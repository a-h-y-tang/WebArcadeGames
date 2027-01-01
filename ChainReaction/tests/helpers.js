// Shared by the Chain Reaction tests.
const path = require('path');
const { pathToFileURL } = require('url');
const { expect } = require('@playwright/test');

const URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Takes out the waits: Blue's thinking, the bursts and the pause before the result. */
const quick = (page) => page.evaluate(() => { Object.assign(pace, { reply: 0, wave: 0, result: 0 }); });

/** Opens the game with these saves, given by the last part of their key, and no others. */
async function open(page, saves = {}) {
    await page.goto(URL);
    await page.evaluate((all) => {
        localStorage.clear();
        for (const [key, value] of Object.entries(all)) {
            localStorage.setItem(`chainreaction-${key}`, typeof value === 'string' ? value : JSON.stringify(value));
        }
    }, saves);
    await page.reload();
    await quick(page);
}

const begin = (page, field = 1) => page.evaluate((n) => newJourney(n), field);

/** Puts flowers down by plot number, red above zero and blue below. The total decides whose turn it is. */
const setUp = (page, flowers) => page.evaluate((f) => {
    startFrom(game.board.plots.map((_, i) => f[i] || 0));
}, flowers);

const position = (page) => page.evaluate(() => [...game.pos]);
const planted = async (page) => (await position(page)).reduce((n, v) => n + Math.abs(v), 0);

/** Where a plot is on the page. */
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

const WINNING = { 0: 1, 1: -1 };          // red to play plot 0, on any field with a corner there
const LOSING = { 0: -1, 1: 2 };           // blue to play plot 0
module.exports = { URL, quick, open, begin, setUp, position, planted, spot, click, waitForTurn, WINNING, LOSING };
