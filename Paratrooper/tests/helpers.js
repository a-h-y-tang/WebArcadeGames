// Shared by the Good Ground specs.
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

/** Starts a field with an empty sky, and no birds coming. */
const start = (page, n = 1) => page.evaluate((f) => { startGame(f); nextBird = 1e9; wind = 0; }, n);

/** Runs the game on by this many seconds. */
const run = (page, seconds) => page.evaluate((s) => {
    for (let t = 0; t < s; t += 1 / 60) step(1 / 60);
}, seconds);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; lives = 1; loseField(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one field with the arrow keys the way an ordinary person might: it looks
 * again only every third of a second, misjudges by up to 35% how far ahead of a
 * moving thing to aim, and its hand is a little off. Runs in the page:
 * page.evaluate(playField, { n, seed }). One sowing only.
 */
function playField({ n, seed, look = 0.33, wobble = 0.12, lead = 0.35 }) {
    let s = seed;
    const chance = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    const off = () => (chance() + chance() + chance() - 1.5) * wobble;
    seedRng(seed);
    startGame(n);

    // The angle that meets something moving at a steady speed, if the sling reaches it.
    const meet = (o, speedX, vy) => {
        const vx = speedX * (1 + (chance() * 2 - 1) * lead);
        let t = 0;
        for (let i = 0; i < 6; i++) t = Math.hypot(o.x + vx * t - TOWER_X, o.y + vy * t - PIVOT_Y) / STONE_SPEED;
        const x = o.x + vx * t;
        const y = o.y + vy * t;
        const angle = Math.atan2(x - TOWER_X, PIVOT_Y - y);
        return Math.abs(angle) < MAX_ANGLE && x > 0 && x < W ? angle : null;
    };
    let want = null;
    let wait = 0;
    let t = 0;
    for (; t < 300 * 60 && state === 'playing'; t++) {
        wait -= 1 / 60;
        if (wait <= 0) {
            wait = look;
            const marks = [
                ...thistles.filter((o) => o.phase === 'float').map((o) => ({ a: meet(o, wind, THISTLE_FALL), rank: GROUND_Y - o.y })),
                ...birds.filter((b) => b.kind !== 'dove').map((b) => ({ a: meet(b, b.vx, 0), rank: 180 + b.y / 4 })),
            ].filter((m) => m.a !== null)
                .sort((p, q) => (p.rank + Math.abs(p.a - sling.angle) * 60) - (q.rank + Math.abs(q.a - sling.angle) * 60));
            want = marks.length ? marks[0].a + off() : null;
        }
        const gap = want === null ? 0 : want - sling.angle;
        sling.dir = Math.abs(gap) > 0.03 ? Math.sign(gap) : 0;
        if (want !== null && !sling.dir && throwStone()) want = null;
        step(1 / 60);
    }
    return { kept: state === 'cleared' || won, rooted: lastRooted, seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, run, finish, playField };
