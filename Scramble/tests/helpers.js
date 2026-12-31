// Shared by the Ravens of Cherith specs.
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

/** Starts a flight down an empty ravine with a level floor and open sky. */
const start = (page, n = 1) => page.evaluate((f) => {
    startGame(f);
    things.length = 0;
    ravine.floor.fill(70);
    ravine.roof.fill(0);
    raven.y = 150;
}, n);

const advance = (page, frames) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, frames);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Flies one flight the way a careful person might, and says how it went. Runs in the
 * page: page.evaluate(flyFlight, { n }). `slow` is how many frames late it sees things,
 * and `pebbles: false` is someone who never drops one.
 */
function flyFlight({ n, slow = 12, pebbles: drops = true }) {
    startGame(n);
    lives = 99;
    let left = lives;
    let lowest = FULL;
    let t = 0;
    let goal = raven.y;
    const past = [];
    for (; t < 200 * 60 && (state === 'playing' || state === 'down'); t++) {
        past.push(things.filter((o) => !o.gone && o.x > camX - 40 && o.x < camX + 640)
            .map((o) => ({ type: o.type, x: o.x, y: o.y, w: o.w, h: o.h, up: o.up })));
        const seen = past.length > slow ? past.shift() : past[0];
        const speed = flight().speed;
        if (t % 6 === 0) {
            let bestCost = Infinity;
            for (let y = 6; y < VIEW_H - 40; y += 6) {
                let cost = Math.abs(y - raven.y) * 0.06;
                for (let d = 0; d <= 170; d += 17) {
                    const x = raven.x + d;
                    // Where the raven would really be by then on its way to y.
                    const at = raven.y + Math.sign(y - raven.y) * Math.min(Math.abs(y - raven.y), (d / speed) * RAVEN_SPEED);
                    const room = Math.min(at - roofAt(x), floorAt(x) - at - RAVEN_H);
                    if (room < 22) cost += (22 - room) * (d < 90 ? 8 : 3);
                }
                // Where each thing will be on the way there, going by how it was moving.
                for (const o of seen) {
                    for (let when = 0.05; when < 2; when += 0.1) {
                        const later = when + slow / 60;
                        const x = o.x - (o.type === 'hawk' ? HAWK_SPEED * later : 0) - raven.x - speed * when;
                        if (x > RAVEN_W + 6 || x + o.w < -6) continue;
                        const at = raven.y + Math.sign(y - raven.y) * Math.min(Math.abs(y - raven.y), when * RAVEN_SPEED);
                        const wakes = o.up ? 0 : Math.max(0, (o.x - raven.x - TRIGGER) / speed);
                        const top = o.y - (o.type === 'partridge' ? RISE_SPEED * Math.max(0, later - wakes) : 0);
                        const near = o.type === 'hawk' ? 16 : 9;
                        if (at + RAVEN_H > top - near && at < top + o.h + near) { cost += 250 - when * 90; break; }
                    }
                }
                // Low enough to aim, high enough to be safe.
                cost += Math.abs(y - (floorAt(raven.x + 60) - 110)) * 0.12;
                if (cost < bestCost) { bestCost = cost; goal = y; }
            }
        }
        keys.up = goal < raven.y - 4;
        keys.down = goal > raven.y + 4;
        const middle = raven.y + RAVEN_H / 2;
        const inLine = seen.filter((o) => o.x > raven.x && o.x < raven.x + 380
            && middle > o.y - 10 && middle < o.y + o.h + 10);
        keys.call = inLine.some((o) => o.type !== 'fig') && !inLine.some((o) => o.type === 'fig');
        keys.drop = drops && strength < FULL - 10 && things.some((o) => {
            if (o.gone || o.type !== 'fig') return false;
            const fall = o.y - raven.y - RAVEN_H;
            if (fall < 0) return false;
            const when = (Math.sqrt(PEBBLE_VY ** 2 + 2 * GRAVITY * fall) - PEBBLE_VY) / GRAVITY;
            return Math.abs(raven.x + RAVEN_W / 2 + (speed - PEBBLE_LAG) * when - o.x - o.w / 2) < o.w / 2;
        });
        step(1 / 60);
        if (state === 'playing') { left = lives; lowest = Math.min(lowest, strength); }
    }
    for (const k of Object.keys(keys)) keys[k] = false;
    const cleared = state === 'cleared' || won;
    return { cleared, lost: 99 - left, lowest: Math.round(lowest), seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, advance, finish, flyFlight };
