// Shared by the Conies in the Rocks specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'conies-scores',
    reached: 'conies-reached',
    name: 'conies-name',
    save: 'conies-save',
    oldBest: 'whack-a-mole-best',
};

const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `Player ${i + 1}`, score, rock: i + 1 }));

/** Opens the game, as it is when the browser already holds `stored`, with the clock in the test's hands. */
async function open(page, stored = {}) {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.goto(GAME_URL);
    if (Object.keys(stored).length) {
        await page.evaluate((entries) => {
            for (const [key, value] of Object.entries(entries)) {
                localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
            }
        }, stored);
        await page.reload();
    }
    await page.evaluate(installHelpers);
}

/** Functions the tests use inside the page. */
function installHelpers() {
    autoRun = false;

    /** The same numbers every time for one seed. */
    window.seeded = (seed) => {
        let n = seed * 7919 + 1;
        return () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
    };

    /** A round that no cony comes to by itself. */
    window.bare = (rock = 0, score = 0) => {
        const r = newRun(rock, score);
        r.nextComing = Infinity;
        return r;
    };

    /** Moves a round on by so many seconds. Returns every cony that went hungry, and how it ended. */
    window.pass = (r, seconds) => {
        const all = { hungry: [], end: null };
        for (let i = 0; i < Math.round(seconds / DT) && !all.end; i++) {
            const now = step(r);
            all.hungry.push(...now.hungry);
            all.end = now.end;
        }
        return all;
    };

    /**
     * Plays a round as a person might: a cony is noticed `notice` seconds after it shows,
     * the one that has waited longest is fed first, and every toss takes about `reach` seconds.
     */
    window.playRock = (rock, seed, { notice = 0.28, reach = 0.42 } = {}) => {
        const chance = seeded(seed);
        const r = newRun(rock, 0, chance);
        let aim = -1;
        let wait = 0;
        for (;;) {
            const now = step(r);
            if (now.end) return { end: now.end, fed: r.fed, hungry: r.hungry };
            if (aim >= 0) {
                wait -= DT;
                if (wait <= 0) { feed(r, aim); aim = -1; }
                continue;
            }
            let longest = notice;
            r.clefts.forEach((c, i) => { if (c.state === 'up' && c.age > longest) { longest = c.age; aim = i; } });
            if (aim >= 0) wait = reach * (0.7 + chance() * 0.6);
        }
    };
}

/** Starts a journey at a rock that no cony comes to by itself. */
const begin = (page, rock = 0) => page.evaluate((o) => {
    startRun(o);
    run.nextComing = Infinity;
}, rock);

/** Brings a cony out of these clefts, numbered as on the keys. */
const bring = (page, ...keys) => page.evaluate((list) => { for (const k of list) comeOut(run, k - 1); }, keys);

/** Runs the page's own game on by so many seconds. */
const wait = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s / DT) && screen === 'playing'; i++) tick();
}, seconds);

/** Runs the round out with so many fed, and this score. */
async function runOut(page, fed, score) {
    await page.evaluate(([f, s]) => { run.fed = f; run.hungry = 1; run.score = s; run.left = DT / 2; tick(); }, [fed, score]);
}

/** Ends the round with the goal met, or not. */
const clear = async (page, score) => runOut(page, await page.evaluate(() => ROCKS[run.rock].goal), score);
const lose = (page, score) => runOut(page, 0, score);

/** Where a cleft is on the page. */
async function cleftAt(page, key) {
    const box = await page.locator('#canvas').boundingBox();
    const [x, y] = await page.evaluate((i) => { const c = cleftSpot(i); return [c.x / W, (c.y - 50) / H]; }, key - 1);
    return [box.x + x * box.width, box.y + y * box.height];
}

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, bring, wait, clear, lose, cleftAt, settle, stored };
