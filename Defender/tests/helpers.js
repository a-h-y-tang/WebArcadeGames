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
    toCome = 0;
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
    const was = new Map(); // where each thing was a frame ago, to see which way it goes
    const look = (o) => {
        const last = was.get(o) || o;
        const now = { x: o.x, y: o.y, vx: worldDx(last.x, o.x) * 60, vy: (o.y - last.y) * 60, storm: o.storm, load: !!o.load };
        was.set(o, { x: o.x, y: o.y });
        return now;
    };
    let t = 0;
    for (; t < 240 * 60 && state === 'playing'; t++) {
        past.push({ winds: winds.map(look), hail: hail.map(look) });
        const late = past.length > slow ? past.shift() : past[0];
        // Seen late, but anyone can tell where a thing is going.
        const guess = (o) => ({ ...o, x: o.x + (o.vx * slow) / 60, y: o.y + (o.vy * slow) / 60 });
        const seen = { winds: late.winds.map(guess), hail: late.hail.map(guess) };
        for (const k of Object.keys(keys)) keys[k] = false;
        if (!idle) {
            const away = (o) => worldDx(crane.x, o.x);
            const held = sheaves.some((s) => s.state === 'held');
            const [falling] = sheaves.filter((s) => s.state === 'falling').sort((a, b) => Math.abs(away(a)) - Math.abs(away(b)));
            // The wind that matters most: near ones, and ones carrying a sheaf away.
            const cost = (w) => Math.abs(away(w)) - (w.load ? 700 : 0) - (w.storm && Math.abs(away(w)) < 500 ? 900 : 0);
            const [foe] = seen.winds.sort((a, b) => cost(a) - cost(b));
            let goalY = crane.y;
            let push = 0;
            const glideTo = (dx, stop) => (Math.abs(dx - crane.vx * 0.35) > stop ? Math.sign(dx - crane.vx * 0.35) : 0);
            if (falling && Math.abs(away(falling)) < 500) {
                push = glideTo(away(falling), 8);
                goalY = falling.y + 20;
            } else if (held && !seen.winds.some((w) => Math.abs(away(w)) < 320)) {
                goalY = GROUND_Y;
            } else if (foe) {
                const dx = away(foe);
                const side = Math.sign(dx);
                goalY = foe.y + foe.vy * (Math.abs(dx) / GUST_SPEED);
                const ready = Math.abs(goalY - crane.y) < 13;
                if (Math.abs(dx) > 420) push = side;
                else if (Math.abs(dx) < 110 && !ready) push = -side; // too near to aim: get away first
                else if (side !== crane.dir) push = side;
                else if (Math.abs(dx) > 260 && Math.abs(crane.vx) < 200) push = side;
                keys.gust = ready && side === crane.dir && Math.abs(dx) < 520;
            }
            keys.right = push > 0;
            keys.left = push < 0;
            keys.down = goalY > crane.y + 5;
            keys.up = goalY < crane.y - 5;
            // Out of the way of whatever is about to arrive, unless it is about to be stilled.
            for (const o of [...seen.hail, ...seen.winds]) {
                if (o.storm !== undefined && keys.gust && Math.abs(away(o)) > 70) continue;
                const [dx, dy] = [away(o), o.y - crane.y];
                const [vx, vy] = [o.vx - crane.vx, o.vy];
                const when = Math.max(0, Math.min(0.7, -(dx * vx + dy * vy) / (vx * vx + vy * vy || 1)));
                const missY = dy + vy * when;
                if (Math.hypot(dx + vx * when, missY) > 30) continue;
                keys.up = crane.y > 335 || (crane.y > 45 && missY > 0);
                keys.down = !keys.up;
            }
            if (calms > 0 && seen.winds.filter((w) => w.storm && Math.abs(away(w)) < 240).length >= 2) calm();
        }
        step(1 / 60);
    }
    for (const k of Object.keys(keys)) keys[k] = false;
    return { cleared: state === 'cleared' || won, lost: 99 - lives, kept: sheavesLeft(), seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, advance, finish, keepField };
