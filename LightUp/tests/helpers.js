// Shared by the Light Up specs.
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

/** Starts a new journey at a room, counted from 1. */
const start = (page, n = 1) => page.evaluate((r) => startJourney(r), n);

/** Sets every lamp of the answer that is not there yet, but for the last `leave`. */
const solve = (page, leave = 0) => page.evaluate((n) => {
    const missing = answer.filter((i) => !lamps.has(i));
    for (const i of missing.slice(0, missing.length - n)) toggleLamp(i);
}, leave);

/** The middle of a square, in page pixels. */
async function at(page, i) {
    const box = await page.locator('#canvas').boundingBox();
    const n = await page.evaluate(() => size);
    return [box.x + (((i % n) + 0.5) * box.width) / n, box.y + ((Math.floor(i / n) + 0.5) * box.height) / n];
}

/** Puts a small room of the test's own on the board, written like those in rooms.js. */
const useBoard = (page, ...board) => page.evaluate((rows) => {
    ROOMS[0] = { ...ROOMS[0], board: rows };
    startJourney(1);
}, board);

/**
 * How many ways a room can be lit, up to `most`. It takes a dark square, tries
 * every lamp that could light it, and shares nothing with solver.js.
 */
function countAnswers(rows, most = 2) {
    const n = rows.length;
    const cells = rows.join('').replace(/o/g, '.');
    const floor = (r, c) => r >= 0 && c >= 0 && r < n && c < n && cells[r * n + c] === '.';
    const STEPS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    const rays = [...cells].map((_, i) => STEPS.flatMap(([dr, dc]) => {
        const out = [];
        for (let r = Math.floor(i / n) + dr, c = (i % n) + dc; floor(r, c); r += dr, c += dc) out.push(r * n + c);
        return out;
    }));
    const clues = [...cells].flatMap((ch, i) => (/\d/.test(ch) ? [{
        want: Number(ch),
        near: STEPS.map(([dr, dc]) => [Math.floor(i / n) + dr, (i % n) + dc]).filter(([r, c]) => floor(r, c)).map(([r, c]) => r * n + c),
    }] : []));

    const lamp = new Set();
    const barred = new Set();
    const light = Array(n * n).fill(0);
    const free = (i) => !lamp.has(i) && !barred.has(i) && !light[i];
    let found = 0;
    const search = () => {
        for (const { want, near } of clues) {
            const have = near.filter((i) => lamp.has(i)).length;
            if (have > want || have + near.filter(free).length < want) return;
        }
        let fewest = null;
        for (let i = 0; i < n * n; i++) {
            if (cells[i] !== '.' || light[i]) continue;
            const from = [i, ...rays[i]].filter(free);
            if (!fewest || from.length < fewest.length) fewest = from;
        }
        if (!fewest) { found++; return; }
        for (const i of fewest) {
            lamp.add(i);
            for (const j of [i, ...rays[i]]) light[j]++;
            search();
            for (const j of [i, ...rays[i]]) light[j]--;
            lamp.delete(i);
            if (found >= most) break;
            barred.add(i); // the ways with a lamp here are all counted
        }
        for (const i of fewest) barred.delete(i);
    };
    search();
    return found;
}

module.exports = { GAME_URL, open, start, solve, at, useBoard, countAnswers };
