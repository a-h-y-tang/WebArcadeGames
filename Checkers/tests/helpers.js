// Shared by the desktop and phone tests of Checkers.
const { gameUrl } = require('../../shared/test-helpers/touch');

const URL = gameUrl('Checkers');

/** Black answers, pieces move and results arrive at once, so tests need not wait. */
const quick = (page) => page.evaluate(() => { Object.assign(pace, { reply: 0, hop: 0, result: 0 }); });

/** Opens the game with this much in localStorage. */
async function open(page, saved = {}) {
    await page.goto(URL);
    if (Object.keys(saved).length) {
        await page.evaluate((s) => {
            for (const [k, v] of Object.entries(s)) localStorage.setItem(`checkers-${k}`, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
    await quick(page);
}

/** Starts a run at this table. */
const begin = (page, table = 1) => page.evaluate((n) => newRun(n), table);

/**
 * The 32 dark squares of a board drawn as eight lines of text, from Black's
 * side down: r and b are men, R and B kings, dots are empty.
 */
function cellsOf(drawing) {
    const rows = drawing.trim().split('\n').map((line) => line.trim());
    if (rows.length !== 8 || rows.some((line) => line.length !== 8)) throw new Error('a board is 8 lines of 8');
    if (rows.some((line, r) => [...line].some((ch, c) => ch !== '.' && (r + c) % 2 === 0))) throw new Error('a piece is on a light square');
    return rows.flatMap((line, r) => [...line].filter((_, c) => (r + c) % 2)).map((ch) => '.rbRB'.indexOf(ch));
}

/** The number of the dark square in this row and column, both from 0 at the top left. */
const sq = (r, c) => r * 4 + (c >> 1);

/** Sets up a position on the board being played. Red, which is you, is side 1 and Black side 2. */
const setUp = (page, drawing, turn = 1) => page.evaluate((p) => game.setUp(p), { cells: cellsOf(drawing), turn });

/** Where on the page a square is. */
const spot = (page, r, c) => page.evaluate(([row, col]) => {
    const box = canvas.getBoundingClientRect();
    return { x: box.left + ((col + 0.5) * box.width) / 8, y: box.top + ((row + 0.5) * box.height) / 8 };
}, [r, c]);

async function click(page, r, c) {
    const p = await spot(page, r, c);
    await page.mouse.click(p.x, p.y);
}

// Red, to play, jumps the last black piece: (5,2) over (4,3) to (3,4).
const WINNING = `
    ........
    ........
    ........
    ........
    ...b....
    ..r.....
    ........
    r.......`;
// Black, to play, must jump the last red piece.
const LOSING = `
    ........
    ........
    ...b....
    ..r.....
    ........
    ........
    ........
    ........`;
// Quiet: nobody can jump for a while, and both sides have a king.
const QUIET = `
    .......B
    ........
    ........
    ........
    ........
    ........
    ........
    R.......`;

module.exports = { URL, quick, open, begin, cellsOf, sq, setUp, spot, click, WINNING, LOSING, QUIET };
