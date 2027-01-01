// Shared by the Bringing in the Sheaves specs.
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

/**
 * Starts a field with one whirlwind, far away and doing nothing, so that the field
 * neither ends nor interferes. The crane can be hurt at once.
 */
const start = (page, n = 1) => page.evaluate((f) => {
    startGame(f);
    winds.length = 0;
    addWind({ x: wrapX(crane.x + 1600), y: 60, still: true });
    crane.safe = 0;
}, n);

const advance = (page, frames) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, frames);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Keeps one field the way a careful person might, and says how it went. Runs in the
 * page: page.evaluate(keepField, { n, seed }). `slow` is how many frames late it sees
 * the winds and the hail; `idle: true` is someone who never touches the keys.
 */
function keepField({ n, seed = 1, slow = 12, idle = false }) {
    random = makeRandom(seed);
    startGame(n);
    lives = 99;
    const past = [];
    let t = 0;
    for (; t < 240 * 60 && state === 'playing'; t++) {
        past.push({
            winds: winds.map((w) => ({ x: w.x, y: w.y, vx: w.vx, vy: w.vy, storm: w.storm, load: !!w.load })),
            hail: hail.map((h) => ({ x: h.x, y: h.y, vx: h.vx, vy: h.vy })),
        });
        const seen = past.length > slow ? past.shift() : past[0];
        for (const k of Object.keys(keys)) keys[k] = false;
        if (!idle) {
            let goal = null;
            let urgent = false;
            const held = sheaves.find((s) => s.state === 'held');
            const falling = sheaves.filter((s) => s.state === 'falling')
                .sort((a, b) => Math.abs(worldDx(crane.x, a.x)) - Math.abs(worldDx(crane.x, b.x)))[0];
            if (falling && Math.abs(worldDx(crane.x, falling.x)) < 500) {
                goal = { x: falling.x, y: falling.y + 20, on: true };
                urgent = true;
            } else if (held && !seen.winds.some((w) => Math.abs(worldDx(crane.x, w.x)) < 300)) {
                goal = { x: crane.x, y: GROUND_Y, on: true };
            } else {
                // The one that matters most: near ones, and ones carrying a sheaf away.
                let least = Infinity;
                for (const w of seen.winds) {
                    const cost = Math.abs(worldDx(crane.x, w.x)) - (w.load ? 700 : 0) - (w.storm ? 200 : 0);
                    if (cost < least) { least = cost; goal = w; }
                }
            }
            if (goal) {
                const dx = worldDx(crane.x, goal.x);
                const stop = goal.on ? 8 : goal.storm ? 260 : 170;
                // Coasting carries the crane on, so let go early.
                const ahead = dx - crane.vx * 0.3;
                if (Math.abs(dx) > stop && Math.abs(ahead) > stop * 0.6) keys[ahead > 0 ? 'right' : 'left'] = true;
                else if (!goal.on && Math.sign(dx) !== crane.dir) keys[dx > 0 ? 'right' : 'left'] = true;
                if (Math.abs(goal.y - crane.y) > 7) keys[goal.y > crane.y ? 'down' : 'up'] = true;
                keys.gust = !goal.on && Math.abs(goal.y - crane.y) < 16 && Math.abs(dx) < 520 && Math.sign(dx) === crane.dir;
            }
            // Out of the way of whatever is about to arrive.
            for (const h of [...seen.hail, ...seen.winds]) {
                const dx = worldDx(h.x, crane.x);
                const dy = crane.y - h.y;
                const vx = (h.vx || 0) - crane.vx;
                const vy = h.vy || 0;
                const when = Math.max(0, Math.min(0.9, (dx * vx + dy * vy) / (vx * vx + vy * vy || 1)));
                const missX = dx - vx * when;
                const missY = dy - vy * when;
                if (!urgent && Math.hypot(missX, missY) < 34) {
                    const up = crane.y > 320 || (crane.y > 50 && missY < 0);
                    keys.up = up;
                    keys.down = !up;
                }
            }
            if (calms > 0 && seen.winds.filter((w) => w.storm && Math.abs(worldDx(crane.x, w.x)) < 220).length >= 2) calm();
        }
        step(1 / 60);
    }
    for (const k of Object.keys(keys)) keys[k] = false;
    return { cleared: state === 'cleared' || won, lost: 99 - lives, kept: sheavesLeft(), seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, advance, finish, keepField };
