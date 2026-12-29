// Helpers shared by the Gleaning Fields tests.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    // Not with addInitScript: that would write them again on every reload.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

/** Starts a field and skips the moment before anyone moves. */
const start = (page, index = 0) => page.evaluate((i) => { startGame(i, 7); hold = 0; }, index);

/** Ends the game with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays a field as a careful person might: to the nearest grain by a way no fox
 * can cut off, or else away from the foxes. Returns how it went.
 */
const playField = (page, index, seed) => page.evaluate(([i, s]) => {
    startGame(i, s);
    const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    const id = (c, r) => r * COLS + c;
    const flood = (c, r) => {
        const dist = new Array(COLS * ROWS).fill(Infinity);
        const queue = [[c, r]];
        dist[id(c, r)] = 0;
        for (const [x, y] of queue) {
            for (const [dx, dy] of DIRS) {
                const nx = (x + dx + COLS) % COLS;
                if (!isOpen(nx, y + dy) || dist[id(nx, y + dy)] < Infinity) continue;
                dist[id(nx, y + dy)] = dist[id(x, y)] + 1;
                queue.push([nx, y + dy]);
            }
        }
        return dist;
    };
    const steer = () => {
        const threats = foxes.filter((f) => !f.afraid && f.mode !== 'home').map((f) => {
            const inDen = !isOpen(f.col, f.row);
            const map = inDen ? flood(den.col, den.row - (isOpen(den.col, den.row - 1) ? 1 : 2)) : flood(f.col, f.row);
            return map.map((d) => d + (inDen ? 2 + f.wait * 5 : 0));
        });
        const danger = (n) => Math.min(99, ...threats.map((m) => m[n]));
        const seen = new Map([[id(ruth.col, ruth.row), null]]);
        const queue = [[ruth.col, ruth.row, 0, null]];
        let flee = null;
        for (const [c, r, d, first] of queue) {
            const n = id(c, r);
            if (first && grain[r][c]) return first;
            const slack = danger(n) - d + (first ? 0 : -0.5);
            if (first && (!flee || slack > flee.slack)) flee = { slack, first };
            for (const way of DIRS) {
                const nx = (c + way[0] + COLS) % COLS;
                const ny = r + way[1];
                if (!isOpen(nx, ny) || seen.has(id(nx, ny)) || danger(id(nx, ny)) < d + 3) continue;
                seen.set(id(nx, ny), n);
                queue.push([nx, ny, d + 1, first || way]);
            }
        }
        return flee && flee.first;
    };
    let last = '';
    let time = 0;
    while (state === 'running' && time < 400) {
        const here = `${ruth.col},${ruth.row}`;
        if (here !== last || !ruth.moving) {
            const way = steer();
            if (way) setDirection(...way);
            last = here;
        }
        step(1 / 60);
        time += 1 / 60;
    }
    return { state, lives, score, time: Math.round(time) };
}, [index, seed]);

module.exports = { GAME_URL, SETTLE, open, start, finish, playField };
