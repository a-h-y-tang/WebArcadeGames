// Shared by the Fruit Slice specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'fruitslice-scores',
    reached: 'fruitslice-reached',
    name: 'fruitslice-name',
    save: 'fruitslice-save',
    oldBest: 'fruitslice-best',
};

const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `Player ${i + 1}`, score, orchard: i + 1 }));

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

    /** Something hanging still in the air, unless told otherwise. */
    window.thing = (kind, x, y, more = {}) => ({ kind, x, y, vx: 0, vy: 0, r: kind === 'stone' ? STONE_R : FRUITS[kind].r, angle: 0, spin: 0, ...more });

    /** The same numbers every time for one seed. */
    window.seeded = (seed) => {
        let n = seed * 7919 + 1;
        return () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
    };

    /** A run with only these things in the air and no more to come. */
    window.bare = (things = [], orchard = 0) => {
        const r = newRun(orchard);
        r.things = things;
        r.nextWave = Infinity;
        return r;
    };

    /**
     * Plays an orchard as an ordinary person might. It needs `think` seconds between
     * strokes, sees things a little wrong, and will not draw a stroke that looks likely
     * to touch a stone.
     */
    window.playOrchard = (orchard, seed, { think = 0.5, wobble = 18 } = {}) => {
        const chance = seeded(seed);
        const r = newRun(orchard, 0, MAX_LIVES, chance);
        const STROKE = 0.12;
        let wait = 0.3;
        let seconds = 0;
        let stroke = null;
        const off = () => (chance() * 2 - 1) * wobble;
        for (; seconds < 300; seconds += DT) {
            const now = step(r);
            if (now.end) return { end: now.end, seconds: Math.round(seconds), lives: r.lives, score: r.score };
            if (stroke) {
                const from = Math.min(1, stroke.t / STROKE);
                stroke.t += DT;
                const to = Math.min(1, stroke.t / STROKE);
                const at = (f) => [stroke.x1 + (stroke.x2 - stroke.x1) * f, stroke.y1 + (stroke.y2 - stroke.y1) * f];
                const hit = slice(r, ...at(from), ...at(to));
                if (hit.end) return { end: hit.end, stone: !!hit.stone, seconds: Math.round(seconds), lives: r.lives, score: r.score };
                if (to === 1) { stroke = null; endStroke(r); wait = think * (0.8 + chance() * 0.4); }
                continue;
            }
            wait -= DT;
            if (wait > 0) continue;
            const ahead = STROKE / 2;
            const seen = r.things.map((t) => ({ kind: t.kind, r: t.r, x: t.x + t.vx * ahead + off(), y: t.y + t.vy * ahead + off(), falling: t.vy }));
            const stones = seen.filter((t) => t.kind === 'stone');
            const inSight = seen.filter((t) => t.kind !== 'stone' && t.y < H - 20);
            inSight.sort((a, b) => b.falling - a.falling); // the one that will drop first
            for (const t of inSight) {
                // Through this fruit and another if they line up, or just through it.
                const ways = inSight.filter((o) => o !== t).map((o) => Math.atan2(o.y - t.y, o.x - t.x)).concat([0, 0.8, 1.6, 2.4]);
                for (const a of ways) {
                    const long = 90;
                    const s = { x1: t.x - Math.cos(a) * long, y1: t.y - Math.sin(a) * long, x2: t.x + Math.cos(a) * long, y2: t.y + Math.sin(a) * long, t: 0 };
                    if (stones.some((q) => gapTo(s.x1, s.y1, s.x2, s.y2, q.x, q.y) < q.r + 22)) continue;
                    stroke = s;
                    break;
                }
                if (stroke) break;
            }
        }
        return { end: 'too long', seconds, lives: r.lives, score: r.score };
    };
}

/** Starts a harvest at an orchard, with nothing in the air and nothing on its way. */
const begin = (page, orchard = 0) => page.evaluate((o) => {
    startRun(o);
    run.things = [];
    run.nextWave = Infinity;
}, orchard);

/** Hangs these in the air: [kind, x, y] each. */
const hang = (page, ...things) => page.evaluate((list) => { run.things = list.map((t) => thing(...t)); }, things);

/** Runs the page's own game on by so many seconds. */
const pass = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s / DT) && screen === 'playing'; i++) tick();
}, seconds);

/** Lets a fruit fall past the bottom. */
const drop = (page) => page.evaluate(() => {
    run.things = [thing('fig', 300, H + 25, { vy: 400 })];
    for (let i = 0; i < 20 && screen === 'playing'; i++) tick();
});

/** Drops the last fruit that can be afforded, with this score. */
async function lose(page, score) {
    await page.evaluate((s) => { run.score = s; run.lives = 1; }, score);
    await drop(page);
}

/** Where a point of the board is on the page. */
async function at(page, x, y) {
    const box = await page.locator('#canvas').boundingBox();
    return [box.x + (x / 600) * box.width, box.y + (y / 600) * box.height];
}

/** Draws one stroke with the mouse through these points, in several small moves. */
async function stroke(page, ...points) {
    await page.mouse.move(...await at(page, ...points[0]));
    await page.mouse.down();
    for (const p of points.slice(1)) await page.mouse.move(...await at(page, ...p), { steps: 12 });
    await page.mouse.up();
}

/** Cuts the last fruit the basket needs. */
async function fillBasket(page) {
    await page.evaluate(() => { run.cut = ORCHARDS[run.orchard].goal - 1; });
    await hang(page, ['fig', 300, 300]);
    await stroke(page, [200, 300], [400, 300]);
}

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, hang, pass, drop, lose, stroke, at, fillBasket, settle, stored };
