// Shared by the Scribe's Crossword specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with these things already saved. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (!Object.keys(saved).length) return;
    await page.evaluate((items) => {
        for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, saved);
    await page.reload();
}

/** Starts a new journey at a scroll, counted from 1. */
const start = (page, n = 1) => page.evaluate((s) => startJourney(s), n);

/** Writes every letter that is not right yet, but for the last `leave`. */
const solve = (page, leave = 0) => page.evaluate((n) => {
    const todo = letterCells().filter(({ r, c }) => letters[r][c] !== puzzle.grid[r][c]);
    for (const { r, c } of todo.slice(0, todo.length - n)) {
        select(r, c);
        writeLetter(puzzle.grid[r][c]);
    }
    const last = todo[todo.length - 1];
    if (n) select(last.r, last.c);
}, leave);

/** The middle of a cell, in page pixels. */
async function at(page, r, c) {
    const box = await page.locator('#canvas').boundingBox();
    const { x, y } = await page.evaluate(([row, col]) => cellCentre(row, col), [r, c]);
    return [box.x + x, box.y + y];
}

const entryList = (page) => page.evaluate(() => puzzle.entries.map(({ num, dir, r, c, len, answer, clue }) => ({ num, dir, r, c, len, answer, clue })));
const clue = (page, e) => page.locator(`#${e.dir}-list .clue[data-num="${e.num}"]`);
const read = (page, e) => page.evaluate(({ r, c, len, dir }) => Array.from({ length: len }, (_, i) => (
    letters[r + (dir === 'down' ? i : 0)][c + (dir === 'across' ? i : 0)] || '-')).join(''), e);
const chosen = (page) => page.evaluate(() => ({ r: selection.r, c: selection.c, dir: selection.dir }));
/** A letter that is not this one. */
const notThe = (letter) => (letter === 'Q' ? 'X' : 'Q');

/** As when the player goes to another tab or app, and comes back. */
const setHidden = (page, hidden) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { value: h, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

module.exports = { GAME_URL, open, start, solve, at, entryList, clue, read, chosen, notThe, setHidden };
