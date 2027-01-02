// Shared by the Ark Loading specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const CARD = 1500; // a little over the pause between a loaded room and a card that takes presses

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

/** Starts room `n`, laid out like this plan if one is given. */
const start = (page, n, plan) => page.evaluate(([number, rows]) => {
    startGame(number);
    if (rows) {
        room = makeRoom(rows);
        aim = solve(room, room.start)?.length ?? 1;
        setPosition(room.start);
        changed();
    }
    maybeFit(); // the next frame would do it, but a test may click before then
}, [n, plan]);

/** The board as rows of text, with the marks of a plan. */
const rowsOf = (page) => page.evaluate(() => {
    const cells = room.wall.map((wall, i) => {
        const mark = room.marks.includes(i);
        if (wall) return '#';
        if (position.noah === i) return mark ? '+' : '@';
        if (position.crates.includes(i)) return mark ? '*' : '$';
        return mark ? '.' : ' ';
    });
    return cells.join('').match(new RegExp(`.{${room.w}}`, 'g'));
});

/** The middle of a cell, in page coordinates. */
const cellAt = (page, x, y) => page.evaluate(([col, row]) => {
    const box = canvas.getBoundingClientRect();
    return { x: box.left + (col + 0.5 - TRIM) * cellSize, y: box.top + (row + 0.5 - TRIM) * cellSize };
}, [x, y]);

async function click(page, x, y) {
    const at = await cellAt(page, x, y);
    await page.mouse.click(at.x, at.y);
}

/** Loads the room in the fewest moves, without a hint. */
const finishRoom = (page) => page.evaluate(() => { for (const dir of solve(room, position)) move(dir); });

module.exports = { GAME_URL, CARD, open, start, rowsOf, cellAt, click, finishRoom };
