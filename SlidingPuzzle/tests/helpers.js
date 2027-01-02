// Shared by the Pitch the Camp specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const CARD = 1500; // a little over the pause between a finished camp and a card that takes presses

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

/** Starts camp `n` with this board (rows of marks, as in camps.js) and this aim. */
const start = (page, n, rows, aim = 4) => page.evaluate(([level, marks, par]) => {
    startJourney(level);
    if (!marks) return;
    board = marks.flatMap((row) => row.trim().split(/\s+/)).map((m) => (m === '.' ? GAP : Number(m) || WALL));
    active = board.indexOf(GAP);
    aim = par;
    way = null;
    lastPush = null;
    changed();
}, [n, rows, aim]);

/** The board as rows of marks. */
const rows = (page) => page.evaluate(() => {
    const out = [];
    for (let r = 0; r < camp.rows; r++) {
        out.push(board.slice(r * camp.cols, (r + 1) * camp.cols).map((v) => ({ [GAP]: '.', [WALL]: 'T' }[v] || String(v))).join(' '));
    }
    return out;
});

/** The middle of a cell, in page coordinates. */
const cellAt = (page, i) => page.evaluate((cell) => {
    const box = canvas.getBoundingClientRect();
    return {
        x: box.left + ((cell % camp.cols) + 0.5) * (box.width / camp.cols),
        y: box.top + (Math.floor(cell / camp.cols) + 0.5) * (box.height / camp.rows),
    };
}, i);

/** Finishes the camp in hand by Hobab's own way, without asking him. */
const finishCamp = (page) => page.evaluate(() => {
    for (const s of solve(camp, board)) pushTent(s.from, s.dir);
});

module.exports = { GAME_URL, CARD, open, start, rows, cellAt, finishCamp };
