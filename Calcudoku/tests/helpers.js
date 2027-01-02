// Shared by the Calcudoku specs.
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

/** Starts a new journey at a board, counted from 1. */
const start = (page, n = 1) => page.evaluate((b) => startJourney(b), n);

/** Writes every number of the answer that is not there yet, but for the last `leave`. */
const solve = (page, leave = 0) => page.evaluate((n) => {
    const missing = numbers.map((_, i) => i).filter((i) => numbers[i] !== answer[i]);
    for (const i of missing.slice(0, missing.length - n)) writeNumber(i, answer[i]);
}, leave);

/** The middle of a square, in page pixels. */
async function at(page, i) {
    const box = await page.locator('#canvas').boundingBox();
    const n = await page.evaluate(() => size);
    return [box.x + (((i % n) + 0.5) * box.width) / n, box.y + ((Math.floor(i / n) + 0.5) * box.height) / n];
}

/** Puts a small board of the test's own in play, written like those in boards.js. */
const useBoard = (page, board) => page.evaluate((b) => {
    BOARDS[0] = { ...BOARDS[0], ...b };
    startJourney(1);
}, board);

/**
 * How many ways a board can be filled, up to `most`. It reads the text itself, fills
 * the squares in order, and shares nothing with solver.js.
 */
function countAnswers({ rows, clues }, most = 2) {
    const n = rows.length;
    const letters = rows.join('');
    const grid = [];
    const wanted = new Map(clues.split(' ').map((clue) => [clue[0], clue.slice(1)]));
    const lastOf = (letter) => letters.lastIndexOf(letter);
    const right = (letter) => {
        const held = grid.filter((_, i) => letters[i] === letter).sort((a, b) => b - a);
        const [, target, op] = /^(\d+)(.?)$/.exec(wanted.get(letter));
        const made = {
            '': () => held[0],
            '+': () => held.reduce((a, b) => a + b),
            '-': () => held[0] - held[1],
            x: () => held.reduce((a, b) => a * b),
            '/': () => held[0] / held[1],
        }[op]();
        return made === Number(target);
    };
    let found = 0;
    const search = () => {
        const i = grid.length;
        if (i === n * n) { found++; return; }
        for (let v = 1; v <= n && found < most; v++) {
            if (grid.some((w, j) => w === v && (j % n === i % n || Math.floor(j / n) === Math.floor(i / n)))) continue;
            grid.push(v);
            if (i !== lastOf(letters[i]) || right(letters[i])) search();
            grid.pop();
        }
    };
    search();
    return found;
}

module.exports = { GAME_URL, open, start, solve, at, useBoard, countAnswers };
