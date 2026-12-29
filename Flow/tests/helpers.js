// Shared by the Streams in the Desert specs.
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

/** Starts a new journey at a place, counted from 1. */
const start = (page, n = 1) => page.evaluate((p) => startJourney(p), n);

/** Draws the answer to the place in hand, one stroke to a stream, leaving out some colours. */
const solve = (page, except = '') => page.evaluate((skip) => {
    for (const color of COLORS) {
        if (skip.includes(color) || hinted.has(color)) continue;
        const [first, ...rest] = answers[color];
        startPath(...first);
        for (const cell of rest) extendPath(...cell);
        endPath();
    }
}, except);

/** The middle of a square, in page pixels. */
async function at(page, r, c) {
    const box = await page.locator('#canvas').boundingBox();
    const n = await page.evaluate(() => size);
    return [box.x + ((c + 0.5) * box.width) / n, box.y + ((r + 0.5) * box.height) / n];
}

/** Drags the mouse through squares, jumping straight from one to the next. */
async function drag(page, ...cells) {
    await page.mouse.move(...await at(page, ...cells[0]));
    await page.mouse.down();
    for (const cell of cells.slice(1)) await page.mouse.move(...await at(page, ...cell));
    await page.mouse.up();
}

/**
 * How many ways a board can be filled, knowing only where the springs are
 * (capital letters). Sweeps the board square by square, remembering only what
 * crosses the edge of the part already swept: a letter for a stream that leads
 * back to a spring, or a number shared by the two ends of a loose piece.
 */
function countAnswers(rows) {
    const n = rows.length;
    const LOOSE = 99;
    const parse = (key) => key.split(',').map((p) => (/^\d+$/.test(p) ? Number(p) : p));
    const keyOf = (edge) => {
        const ids = new Map();
        return edge.map((p) => {
            if (typeof p !== 'number' || !p) return p;
            if (!ids.has(p)) ids.set(p, ids.size + 1);
            return ids.get(p);
        }).join();
    };
    const dry = Array(n + 1).fill(0).join();

    let states = new Map([[dry, 1]]);
    for (let r = 0; r < n; r++) {
        const down = r < n - 1;
        for (let c = 0; c < n; c++) {
            const right = c < n - 1;
            const spring = /[A-Z]/.test(rows[r][c]) ? rows[r][c] : null;
            const next = new Map();
            for (const [key, ways] of states) {
                const edge = parse(key);
                const [left, up] = [edge[c], edge[c + 1]];
                const add = (below, beside, from, to) => {
                    const after = edge.slice();
                    after[c] = below;
                    after[c + 1] = beside;
                    const k = keyOf(from === undefined ? after : after.map((p) => (p === from ? to : p)));
                    next.set(k, (next.get(k) || 0) + ways);
                };
                const one = left || up;
                if (spring) {
                    if (left && up) continue;
                    if (!one) {
                        if (down) add(spring, 0);
                        if (right) add(0, spring);
                    } else if (one === spring) add(0, 0);
                    else if (typeof one === 'number') add(0, 0, one, spring);
                } else if (!one) {
                    if (down && right) add(LOOSE, LOOSE);
                } else if (!(left && up)) {
                    if (down) add(one, 0);
                    if (right) add(0, one);
                } else if (typeof left === 'number') {
                    if (left !== up) add(0, 0, left, up); // the same piece would close a ring
                } else if (typeof up === 'number') add(0, 0, up, left);
                else if (left === up) add(0, 0);
            }
            states = next;
        }
        // Nothing may leave the right-hand side; what goes down is up to the next row.
        states = new Map([...states].map(([k, v]) => [parse(k), v])
            .filter(([edge]) => !edge[n]).map(([edge, v]) => [[0, ...edge.slice(0, n)].join(), v]));
    }
    return states.get(dry) || 0;
}

module.exports = { GAME_URL, open, start, solve, at, drag, countAnswers };
