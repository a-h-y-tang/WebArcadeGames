// Shared by the Led to Water specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const CARD = 1500; // a little over the pause between a finished stall and a card that takes presses

/** Opens the game with these things already saved. */
async function open(page, saved = {}) {
    // Not with addInitScript: on file:// pages, storage it has touched is sometimes
    // empty after a reload, which these suites test.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
}

/** Starts stall `n`, with this board (rows, as in stalls.js) if one is given. */
const start = (page, n, rows) => page.evaluate(([number, plan]) => {
    startJourney(number);
    if (!plan) return;
    setBoard(plan.join(''));
    changed();
}, [n, rows]);

const rowsOf = (page) => page.evaluate(() => board.match(/.{4}/g));

/** The middle of a cell, in page coordinates. */
const cellAt = (page, r, c) => page.evaluate(([row, col]) => {
    const box = canvas.getBoundingClientRect();
    return { x: box.left + (EDGE + col + 0.5) * cellSize, y: box.top + (EDGE + row + 0.5) * cellSize };
}, [r, c]);

async function click(page, r, c) {
    const { x, y } = await cellAt(page, r, c);
    await page.mouse.click(x, y);
}

/** Drags with the mouse through the middles of these cells, or by [x, y] pixels at the end. */
async function dragThrough(page, ...cells) {
    const [first, ...rest] = await Promise.all(cells.map(([r, c]) => cellAt(page, r, c)));
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    for (const { x, y } of rest) await page.mouse.move(x, y, { steps: 6 });
    await page.mouse.up();
}

/** Leads the ox out by the shortest way, without a hint. */
const finishStall = (page) => page.evaluate(() => {
    for (const { id, board: to } of solve(board)) {
        for (const dir of reach(board, id).find((place) => place.board === to).path) slidePiece(id, dir);
    }
});

module.exports = { GAME_URL, CARD, open, start, rowsOf, cellAt, click, dragThrough, finishStall };
