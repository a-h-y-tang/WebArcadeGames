// Shared by the Chariot of Fire specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a ride ends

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
 * Starts a city holding only these things, and one oil jar far out of reach so that the
 * city does not count as crossed. The chariot can be hurt at once.
 */
const start = (page, things = [], n = 1) => page.evaluate(([list, city]) => {
    startGame(city);
    objects = [...list, { kind: 'jar', x: 20, z: 100000 }].map(makeObject).sort((a, b) => b.z - a.z);
}, [things, n]);

const advance = (page, steps) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 120); }, steps);

const place = (page, x, alt) => page.evaluate((to) => Object.assign(chariot, to), { x, alt });

/** How many things are left, not counting the far jar. */
const left = (page) => page.evaluate(() => objects.filter((o) => o.z < 50000).length);

/** Ends the ride in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Rides through one city the way a careful person might, and says how it went. Runs in
 * the page: page.evaluate(rideCity, { n }). `slow` is how many steps (1/120 s) late it
 * sees the fire coming. `idle` never touches the keys; `high` keeps up high and never
 * throws fire.
 */
function rideCity({ n, slow = 24, idle = false, high = false }) {
    startGame(n);
    lives = 99;
    const past = [];
    let steps = 0;
    for (; state === 'playing' && steps < 120 * 90; steps++) {
        past.push(embers.map((e) => ({ ...e })));
        const seen = past.length > slow ? past.shift() : [];
        for (const k of Object.keys(keys)) keys[k] = false;
        if (!idle) {
            const ahead = [...objects].reverse().filter((o) => o.z > -16);
            const wall = ahead.find((o) => o.kind === 'wall');
            let x = CITY_W / 2;
            let alt = high ? 70 : MAX_ALT / 2;
            const gate = wall && wall.z / scrollSpeed < 2.2 ? wall : null;
            if (gate) {
                x = (gate.openX[0] + gate.openX[1]) / 2;
                alt = (gate.openAlt[0] + gate.openAlt[1]) / 2;
            } else if (!high) {
                const next = ahead.find((o) => o.kind !== 'wall' && o.z > 30);
                if (next) {
                    x = next.x;
                    alt = (next.low + next.high) / 2;
                }
                // Too late to topple what is right in front: go over it.
                const near = ahead.find((o) => o.kind !== 'wall' && o.z < 60 && Math.abs(o.x - chariot.x) < o.half + 14);
                if (near) alt = near.low > 40 ? 0 : MAX_ALT;
            }
            keys.left = chariot.x > x + 1.5;
            keys.right = chariot.x < x - 1.5;
            keys.down = chariot.alt > alt + 1.5;
            keys.up = chariot.alt < alt - 1.5;
            keys.fire = !high;
            // Out of the way of fire about to land.
            for (const e of seen) {
                const t = e.z / EMBER_SPEED - slow / 120;
                if (high || t < 0 || t > 0.5) continue;
                const dx = e.x + (e.vx * e.z) / EMBER_SPEED - chariot.x;
                const da = e.alt + (e.valt * e.z) / EMBER_SPEED - chariot.alt;
                if (Math.abs(dx) > 16 || Math.abs(da) > 16) continue;
                keys.left = gate ? chariot.x - 14 > gate.openX[0] && dx >= 0 : chariot.x > 30 && dx >= 0;
                keys.right = !keys.left;
            }
        }
        step(1 / 120);
    }
    for (const k of Object.keys(keys)) keys[k] = false;
    const gained = state === 'cleared' && n % EXTRA_LIFE_EVERY === 0 ? 1 : 0;
    return { crossed: state === 'cleared' || won, lost: 99 + gained - lives, seconds: Math.round(steps / 120), score };
}

module.exports = { GAME_URL, SETTLE, open, start, advance, place, left, finish, rideCity };
