// Shared by the On Eagles' Wings specs.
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

/** Starts a camp with no birds about and none coming. It cannot be cleared. */
const start = (page, n = 1) => page.evaluate((c) => {
    startGame(c);
    spawnEnabled = false;
    thornsEnabled = false;
    campActive = false;
    birds.length = 0;
}, n);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one camp the way a fair player might: goes for the lamb in most danger,
 * lines up, sends gusts, and keeps out of the way. Runs in the page:
 * page.evaluate(playCamp, { n, seed }).
 */
function playCamp({ n, seed, seconds = 240 }) {
    setSeed(seed);
    startGame(n);
    lives = 99;
    let left = lives;
    let t = 0;
    const set = (name, on) => { keys[name] = on; };
    for (; t < seconds * 60 && (state === 'playing' || state === 'dying'); t++) {
        if (t % 6 === 0) { // a tenth of a second to notice and act
            const gap = (o) => wrapDX(eagle.x, o.x);
            const near = (list) => list.slice().sort((a, b) => Math.abs(gap(a)) - Math.abs(gap(b)))[0];
            const falling = near(lambs.filter((l) => l.state === 'falling' && Math.abs(gap(l)) < 500));
            const carrier = near(birds.filter((b) => b.carrying));
            const foe = near(birds.filter((b) => b.type !== 'kite' && Math.abs(gap(b)) < 500));
            const kite = near(birds);
            const target = falling || foe || carrier || kite;
            let dx = 0;
            let dy = 0;
            if (falling && !eagle.held) {
                dx = gap(falling);
                dy = falling.y + 30 - eagle.y;
            } else if (eagle.held && !foe) {
                dy = 400;
            } else if (target) {
                const d = gap(target);
                // Turn to face it, and stand off about 200 units.
                dx = Math.abs(d) > 260 || Math.sign(d) !== eagle.facing ? d : Math.abs(d) < 130 ? 0 : 0;
                dy = target.y - eagle.y;
            }
            const thorn = thorns.find((o) => Math.abs(gap(o)) < 130 && Math.abs(o.y - eagle.y) < 34);
            if (thorn) dy = thorn.y > eagle.y ? -100 : 100;
            const brake = Math.abs(dx) < 10 && Math.abs(eagle.vx) > 120;
            set('left', dx < -10);
            set('right', dx > 10);
            if (brake) set(eagle.vx > 0 ? 'left' : 'right', false);
            set('up', dy < -8);
            set('down', dy > 8);
            set('gust', !!birds.find((b) => Math.sign(gap(b)) === eagle.facing && Math.abs(gap(b)) < 540 && Math.abs(b.y - eagle.y) < 26));
            const crowd = birds.filter((b) => b.type !== 'kite' && Math.abs(gap(b)) < 160).length;
            if (crowd >= 2) greatWind();
        }
        step(1 / 60);
        if (state === 'playing' || state === 'dying') left = Math.min(left, lives);
    }
    for (const k of Object.keys(keys)) keys[k] = false;
    return { cleared: state === 'cleared' || won, lost: 99 - left, seconds: Math.round(t / 60), lambs: lambs.length, score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, playCamp };
