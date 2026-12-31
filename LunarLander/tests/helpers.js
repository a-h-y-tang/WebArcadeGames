// Shared by the Stork in the Heaven specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    // Not with addInitScript: on file:// pages, storage it has touched is sometimes
    // empty after a reload, which these suites test.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

/** Starts a place, never mirrored, with the count over. */
const start = (page, n = 1) => page.evaluate((f) => {
    startGame(f);
    openPlace(f, false);
    phase = 'fly';
}, n);

/** Lands her on a nest, as gently as can be with all her strength, and waits out the look at it. */
const land = (page, nest = 0) => page.evaluate((i) => {
    const { x, y } = field.stands[i];
    Object.assign(stork, { x, y: y - FOOT - 0.01, vx: 0, vy: 0.001, angle: 0 });
    phase = 'fly';
    step(20);
    step(HOME_MS);
}, nest);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(false); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Flies one landing. It finds a clear way to the nest and follows it, deciding only
 * every `react` ms, and misjudging her speed and lean by up to `wobble`. It uses
 * nothing but the two things a player has: leaning and beating. Runs in the page:
 * page.evaluate(fly, { n, nest, seed, react, wobble }).
 */
function fly({ n, nest, seed = 1, react = 280, wobble = 0.9 }) {
    let s = seed * 7919 + 1;
    const chance = () => { s = (s * 48271) % 2147483647; return (s / 2147483647) * 2 - 1; };
    startGame(n);
    openPlace(n, false);
    phase = 'fly';
    const goal = field.stands[nest];

    // The way there: a breadth-first search from just over the nest, over squares with room round them.
    const SQ = 10;
    const [cols, rows] = [WIDTH / SQ, HEIGHT / SQ];
    const clear = (cx, cy, by) => {
        const [x, y] = [cx * SQ + SQ / 2, cy * SQ + SQ / 2];
        for (const [dx, dy] of [[0, 0], [-by, 0], [by, 0], [0, -by], [0, by], [-by, by], [by, by], [-by, -by], [by, -by]]) {
            if (x + dx < 0 || x + dx > WIDTH || solidAt(x + dx, y + dy)) return false;
        }
        return true;
    };
    const home = [Math.floor(goal.x / SQ), Math.floor((goal.y - 45) / SQ)];
    let far;
    for (const by of [30, 24, 18]) {
        far = new Map([[home.join(), 0]]);
        const queue = [home];
        for (const [x, y] of queue) {
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
                const [a, b] = [x + dx, y + dy];
                if (a < 0 || b < 0 || a >= cols || b >= rows || far.has([a, b].join()) || !clear(a, b, by)) continue;
                far.set([a, b].join(), far.get([x, y].join()) + 1);
                queue.push([a, b]);
            }
        }
        if (far.has([Math.floor(stork.x / SQ), Math.floor(stork.y / SQ)].join())) break;
    }
    const downhill = (steps) => {
        let at = [Math.floor(stork.x / SQ), Math.floor(stork.y / SQ)];
        for (let i = 0; i < steps; i++) {
            let next = at;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
                const k = [at[0] + dx, at[1] + dy];
                if ((far.get(k.join()) ?? 1e9) < (far.get(next.join()) ?? 1e9)) next = k;
            }
            at = next;
        }
        return at.map((v) => v * SQ + SQ / 2);
    };

    let time = 0;
    let wait = 0;
    let want = 0;
    while (state === 'playing' && phase === 'fly' && time < 90000) {
        wait -= 10;
        if (wait <= 0) {
            wait = react;
            const nearHome = Math.abs(stork.x - goal.x) < 14 && stork.y > goal.y - 80;
            const [tx, ty] = nearHome ? [goal.x, goal.y] : downhill(6);
            const cap = (v, m) => Math.max(-m, Math.min(m, v));
            const vx = stork.vx * (1 + chance() * wobble) + chance() * wobble * 0.02;
            const vy = stork.vy * (1 + chance() * wobble) + chance() * wobble * 0.02;
            // No faster than she could stop in the distance that is left.
            const toGo = nearHome ? 0 : SQ * (far.get([Math.floor(stork.x / SQ), Math.floor(stork.y / SQ)].join()) ?? 6);
            const across = cap((tx - stork.x) * 0.0016, Math.min(0.07, 0.01 + Math.sqrt(toGo * 1.4e-5)));
            // She can only push sideways while she beats, so near the nest she comes down more slowly until she is on her line.
            const down = (nearHome ? 0.035 : cap((ty - stork.y) * 0.002, 0.08)) - (toGo < 140 ? Math.min(0.06, Math.abs(across - vx)) : 0);
            const lean = (across - vx) * 7 - windNow() / pull();
            want = cap(lean, nearHome && stork.y > goal.y - 40 ? 0.22 : 0.6) + chance() * wobble * 0.1;
            stork.beating = vy > down;
        }
        const off = want - stork.angle;
        leaning = Math.abs(off) < 0.03 ? 0 : Math.sign(off);
        step(10);
        time += 10;
    }
    return { home: phase === 'home', why: mishap, time, strength: Math.round(stork.strength), score, x: Math.round(stork.x), y: Math.round(stork.y) };
}

module.exports = { GAME_URL, SETTLE, open, start, land, finish, fly };
