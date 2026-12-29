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
    // Between equal ways the seed decides, so that no two runs are the same.
    const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]].map((way) => [random(), way]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const id = (c, r) => r * COLS + c;
    const wrap = (c) => (c + COLS) % COLS;
    /** Steps to every tile from this one, without starting back the way it came. */
    const flood = (c, r, back = [0, 0]) => {
        const dist = new Array(COLS * ROWS).fill(Infinity);
        const queue = [[c, r]];
        dist[id(c, r)] = 0;
        for (const [x, y] of queue) {
            for (const [dx, dy] of DIRS) {
                const [nx, ny] = [wrap(x + dx), y + dy];
                if (!isOpen(nx, ny) || dist[id(nx, ny)] < Infinity) continue;
                if (x === c && y === r && dx === back[0] && dy === back[1]) continue;
                dist[id(nx, ny)] = dist[id(x, y)] + 1;
                queue.push([nx, ny]);
            }
        }
        return dist;
    };
    /** When each fox could be on each tile, in seconds. */
    const threats = () => foxes.filter((f) => !f.afraid && f.mode !== 'home').map((f) => {
        const { speed } = FIELDS[field];
        if (f.mode !== 'roam') {
            const mouth = isOpen(den.col, den.row - 1) ? 1 : 2;
            return flood(den.col, den.row - mouth).map((d) => (d + mouth) / speed + Math.max(0, f.wait));
        }
        const on = f.t > 0 ? f.dir : [0, 0];
        return flood(wrap(f.col + on[0]), f.row + on[1], f.dir.map((v) => -v))
            .map((d) => (d + (f.t > 0 ? 1 - f.t : 0)) / speed);
    });
    const steer = () => {
        const maps = threats();
        const danger = (n) => Math.min(99, ...maps.map((m) => m[n]));
        // On her way to a tile, the choice to make is where to go from there.
        const on = ruth.moving && ruth.t > 0 ? ruth.dir : [0, 0];
        const from = [wrap(ruth.col + on[0]), ruth.row + on[1]];
        const seen = new Set([id(...from)]);
        const queue = [[...from, on[0] || on[1] ? 1 - ruth.t : 0, null]];
        const near = danger(id(...from)) < 1.5;
        let lamp = null;
        let safest = null;
        for (const [c, r, d, first] of queue) {
            const slack = danger(id(c, r)) - d / RUTH_SPEED;
            if (first && grain[r][c] === LAMP && !lamp) lamp = first; // kept for when it is needed
            if (first && grain[r][c] && slack > 0.6 && (grain[r][c] === GRAIN || grainLeft < 5)) return near && lamp ? lamp : first;
            if (first && (!safest || slack > safest.slack)) safest = { slack, first };
            for (const way of DIRS) {
                const [nx, ny] = [wrap(c + way[0]), r + way[1]];
                if (!isOpen(nx, ny) || seen.has(id(nx, ny)) || danger(id(nx, ny)) < (d + 1) / RUTH_SPEED + 0.2) continue;
                seen.add(id(nx, ny));
                queue.push([nx, ny, d + 1, first || way]);
            }
        }
        return lamp || (safest && safest.first);
    };
    let last = '';
    let time = 0;
    while (state === 'running' && time < 240) {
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
