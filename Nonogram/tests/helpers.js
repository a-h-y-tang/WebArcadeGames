// Shared by the Nonogram specs.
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

/** Starts a new journey at a picture, counted from 1. */
const start = (page, n = 1) => page.evaluate((p) => startJourney(p), n);

/** Fills every square of the picture that is not filled yet, but for the last `leave`. */
const solve = (page, leave = 0) => page.evaluate((n) => {
    const missing = cells.map((_, i) => i).filter((i) => map.filled[i] && cells[i] !== FILLED);
    for (const i of missing.slice(0, missing.length - n)) toggleFill(i);
}, leave);

/** The board as one string: '.' empty, '#' filled, 'x' crossed. */
const board = (page) => page.evaluate(() => cells.map((c) => '.#x'[c]).join(''));

/** The middle of a square, in page pixels. */
async function at(page, i) {
    return page.evaluate((square) => {
        const box = canvas.getBoundingClientRect();
        const cell = box.width / (map.size + map.left);
        const [r, c] = [Math.floor(square / map.size), square % map.size];
        return [box.left + (map.left + c + 0.5) * cell, box.top + (map.top + r + 0.5) * cell];
    }, i);
}

/** Puts a small picture of the test's own in the first place and starts there. */
const usePicture = (page, ...rows) => page.evaluate((r) => {
    PICTURES[0] = { ...PICTURES[0], rows: r };
    startJourney(1);
}, rows);

module.exports = { GAME_URL, open, start, solve, board, at, usePicture };
