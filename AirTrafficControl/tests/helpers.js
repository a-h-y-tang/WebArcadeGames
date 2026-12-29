// Shared by the Doves to Their Windows specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a game ends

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

/** Starts an evening with an empty sky, and nothing coming. */
const start = (page, n = 1) => page.evaluate((e) => { arrivals = false; startGame(e); coming.length = 0; }, n);

const advance = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s * 60); i++) step(1 / 60);
}, seconds);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one evening the way a careful person might: one bird at a time, three
 * times a second at most. A careless one sends every bird straight home. Runs in the page: page.evaluate(playEvening, { n, seed }).
 */
function playEvening({ n, seed, idle = false, careless = false, seconds = 400 }) {
    let s = seed;
    random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    startGame(n);
    lives = 99;
    const DT = 1 / 30;
    const LOOK = 0.25;

    /** Where a bird will be, every LOOK seconds, until it is home. */
    const track = (bird, route) => {
        const b = { ...bird, path: route.map((p) => ({ ...p })) };
        const out = [{ x: b.x, y: b.y }];
        for (let t = 0; t < 14; t += LOOK) {
            fly(b, LOOK);
            if (homeAt(b)) break;
            out.push({ x: b.x, y: b.y });
        }
        return out;
    };
    const danger = (mine, others, from = 0) => {
        let worst = 0;
        for (const o of others) {
            for (let i = from; i < Math.min(mine.length, o.length); i++) {
                const d = Math.hypot(mine[i].x - o[i].x, mine[i].y - o[i].y);
                if (d < 48) worst = Math.max(worst, (48 - d) * (i < 16 ? 30 : 12));
            }
        }
        return worst;
    };
    const inRain = (mine) => mine.some((p, i) => i && cloudsAt(time + i * LOOK)
        .some((c) => Math.hypot(c.x - p.x, c.y - p.y) < c.r + 8));
    const plan = (bird) => {
        const others = birds.filter((b) => b !== bird).map((b) => track(b, b.path));
        let best = null;
        for (const home of evening().homes.filter((h) => h.kind === bird.kind)) {
            const routes = [[home]];
            for (let x = 60; x < W; x += 100) for (let y = 40; y < H; y += 100) routes.push([{ x, y }, home]);
            for (const route of routes) {
                const mine = track(bird, route);
                const cost = mine.length * 6 + danger(mine, others) + (inRain(mine) ? 500 : 0);
                if (!best || cost < best.cost) best = { cost, route };
            }
        }
        return best.route;
    };

    let think = 0;
    let t = 0;
    for (; t < seconds && state === 'playing'; t += DT) {
        think -= DT;
        if (!idle && think <= 0) {
            const lost = birds.find((b) => !b.path.length);
            const risky = () => {
                const all = birds.map((b) => track(b, b.path));
                return birds.find((b, i) => danger(all[i], all.filter((_, j) => j !== i)) > 200);
            };
            const bird = lost || (!careless && risky());
            if (bird) {
                bird.path = [];
                const route = careless ? plan(bird).slice(-1) : plan(bird);
                for (const p of route) lead(bird, p.x, p.y);
                think = 0.35;
            }
        }
        step(DT);
    }
    return { state, bumps, homed, seconds: Math.round(t), score };
}

const list = (...scores) => JSON.stringify(scores.map((score, i) => ({ name: `P${i + 1}`, score, evening: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('air-traffic-control-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');

module.exports = { GAME_URL, SETTLE, open, start, advance, finish, playEvening, list, savedScores, scoreRows };
