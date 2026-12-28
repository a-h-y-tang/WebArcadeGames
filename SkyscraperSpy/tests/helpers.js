// Shared by the Down in a Basket specs.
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

/** Starts a city with nobody about, and nobody coming. */
const start = (page, n = 1) => page.evaluate((c) => { startGame(c); spawnTimer = 1e9; }, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one city the way a careful person might, and says how it went. Runs in
 * the page: page.evaluate(playCity, { n, seed, seconds }).
 */
function playCity({ n, seed, seconds = 400 }) {
    let s = seed;
    random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    startGame(n);
    lives = 99;

    // The fewest rides from one floor to another, as [shaft, floor to leave it at].
    const nextRide = (from, to) => {
        const seen = new Map([[from, []]]);
        for (const [floor, rides] of seen) {
            if (floor === to) return rides;
            shafts.forEach((shaft, i) => {
                if (floor < shaft.top || floor > shaft.bottom) return;
                for (let f = shaft.top; f <= shaft.bottom; f++) if (!seen.has(f)) seen.set(f, [...rides, [i, f]]);
            });
        }
        return null;
    };
    const goal = () => {
        const open = doors.filter((d) => d.kind === 'scroll' && !d.open);
        if (!open.length) return { floor: FLOORS - 1, x: 30 };
        const d = open.reduce((a, b) => (b.floor < a.floor ? b : a));
        return { floor: d.floor, x: d.x + DOOR_W / 2 };
    };
    const set = (name) => { for (const k of Object.keys(keys)) keys[k] = k === name; };
    const toward = (x) => set(x < player.x ? 'left' : 'right');

    let leaveAt = 0;
    let left = lives;
    let t = 0;
    for (; t < seconds * 60 && state === 'playing'; t++) {
        const to = goal();
        const inLine = (o) => Math.abs(o.x - player.x);
        const net = throws.some((o) => o.from === 'guard' && Math.abs(o.y + SHOT_H - player.y) < 3
            && inLine(o) < 200 && Math.sign(player.x - o.x) === Math.sign(o.vx));
        const foe = guards.filter((g) => Math.abs(g.y - player.y) <= 2 && inLine(g) < 320)
            .sort((a, b) => inLine(a) - inLine(b))[0];
        if (player.riding >= 0) {
            const gap = floorY(leaveAt) - player.y;
            if (Math.abs(gap) > SNAP) set(gap > 0 ? 'down' : 'up');
            else toward(leaveAt === to.floor ? to.x : shafts[nextRide(leaveAt, to.floor)[0][0]].x + 26);
        } else if ((foe || net) && shaftAt(player.x, player.floor) >= 0) {
            // There is no crouching here. Throw first if there is time; if not, back away.
            const side = foe ? Math.sign(foe.x - player.x) || 1 : player.facing;
            if (net || !foe || foe.windup > 0) toward(player.x - side);
            else if (player.facing !== side) toward(foe.x);
            else { set(null); throwSack(); }
        } else if (net || (foe && foe.windup > 0)) {
            set('down');
        } else if (foe) {
            const side = Math.sign(foe.x - player.x) || 1;
            if (player.facing !== side) toward(foe.x);
            else { set(foe.kind === 'shield' ? null : 'down'); throwSack(); }
        } else if (player.floor === to.floor) {
            toward(to.x);
        } else {
            const [shaft, floor] = nextRide(player.floor, to.floor)[0];
            leaveAt = floor;
            const x = shafts[shaft].x + SHAFT_W / 2;
            if (Math.abs(x - player.x) > 3) toward(x);
            else set(floor < player.floor ? 'up' : 'down');
        }
        step(1 / 60);
        if (state === 'playing') left = lives; // clearing a city can change it
    }
    set(null);
    return { cleared: state === 'cleared' || won, caught: 99 - left, seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playCity };
