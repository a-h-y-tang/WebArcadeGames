// Shared by the On His Way Rejoicing specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a drive ends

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

/** Starts at stretch n with an empty road that stays empty. */
const start = (page, n = 1) => page.evaluate((from) => {
    startGame(from);
    spawnTimer = Infinity;
}, n);

const advance = (page, ms) => page.evaluate((n) => { for (let t = 0; t < n; t += 10) step(10); }, ms);

/** Puts a traveller on the road. Left out, x and y are the chariot's own. */
const meet = (page, cart = {}) => page.evaluate((c) => {
    carts.push({ x: player.x, y: player.y, w: CAR_W, h: CAR_H, speed: 0, lane: 9, kind: 'oxcart', ...c });
}, cart);

/** Ends the drive in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Drives from the start of stretch `n` to the end of stretch `to` the way a careful
 * person might, and says how it went. Runs in the page: page.evaluate(drive, { n }).
 * It steers by what the road looked like `slow` ms ago, for the lane that stays clear
 * the longest. `idle` never steers.
 */
function drive({ n = 1, to = n, seed = 1, slow = 200, idle = false }) {
    const DT = 1000 / 120;
    startGame(n);
    seedRng(seed);
    lives = 99;
    const seen = [];
    let steps = 0;
    let worst = 0; // the most lanes ever shut off at one height
    let touching = 0;

    /** How long a chariot heading for x goes on before it hits something. */
    const clearFor = (x, road) => {
        let at = player.x;
        for (let t = 0; t < 1600; t += 40) {
            at += Math.max(-PLAYER_SPEED * 40, Math.min(PLAYER_SPEED * 40, x - at));
            const box = { x: at, y: player.y - 8, w: CAR_W, h: CAR_H + 16 };
            if (road.some((c) => overlaps(box, { ...c, y: c.y + (scroll + c.speed) * (t + slow) }))) return t;
        }
        return 1600;
    };

    let goal = player.x;
    for (; state === 'playing' && level <= to && steps < 120 * 400; steps++) {
        seen.push(carts.map((c) => ({ ...c })));
        const road = seen.length > slow / DT ? seen.shift() : [];
        if (!idle && steps % 12 === 0) {
            let best = clearFor(goal, road);
            for (let lane = 0; lane < LANES; lane++) {
                const t = clearFor(laneX(lane), road);
                if (t > best + 80) { best = t; goal = laneX(lane); }
            }
        }
        keys.left = player.x > goal + 3;
        keys.right = player.x < goal - 3;
        step(DT);
        for (const c of carts) {
            const level = carts.filter((d) => Math.abs(d.y - c.y) < CAR_H);
            worst = Math.max(worst, new Set(level.map((d) => d.lane)).size);
            touching += level.some((d) => d !== c && d.lane === c.lane) ? 1 : 0;
        }
    }
    keys.left = false;
    keys.right = false;
    return { arrived: level > to || won, knocks: 99 - lives, seconds: Math.round((steps * DT) / 1000), score, worst, touching };
}

module.exports = { GAME_URL, SETTLE, open, start, advance, meet, finish, drive };
