// Shared by the Threefold Cord specs.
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

const start = (page, n = 1) => page.evaluate((w) => startGame(w), n);

/**
 * Lays out a line, one letter for each colour, leader first, with nothing more to come.
 * A dot leaves a gap one ball wide, as if a cord had just been twisted there.
 */
const lay = (page, text, head) => page.evaluate(({ text, head }) => {
    line.length = queue.length = shots.length = 0;
    let loose = 0;
    [...text].forEach((c, i) => {
        if (c === '.') { loose = 1; return; }
        line.push({ color: 'abcdef'.indexOf(c), dist: head - i * D, gold: false, loose });
        loose = 0;
    });
}, { text, head });

/** The line as letters, leader first. */
const letters = (page) => page.evaluate(() => line.map((b) => 'abcdef'[b.color]).join(''));

/** Lands a ball on the line: just ahead of the ball at `index` (side 1) or behind it (-1). */
const land = (page, index, color, side) => page.evaluate(({ index, color, side }) => {
    const { dist } = line[index];
    const p = pathPoint(dist);
    const dir = pathDir(dist);
    shots.push({ x: p.x + dir.x * side * 6, y: p.y + dir.y * side * 6, vx: 0, vy: 0, color: 'abcdef'.indexOf(color) });
    step(1 / 600);
}, { index, color, side });

const advance = (page, frames) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, frames);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one work the way a careful person might, until it is done or a life is lost, and
 * says how it went. It throws every `every` seconds, by the sight line, with its aim up
 * to `off` radians out, and only looks for the longest run it can add to, not for chains.
 * Runs in the page: page.evaluate(playWork, { n, seed }).
 */
function playWork({ n, seed, every = 0.9, off = 0.03, seconds = 400 }) {
    let s = seed * 7919;
    random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    let e = seed;
    const error = () => { e = (e * 48271) % 2147483647; return (e / 2147483647 - 0.5) * 2 * off; };
    startGame(n);
    const before = lives;
    let least = LEN; // the nearest the leader came to the basket
    const run = (i, color) => {
        let k = 0;
        for (let j = i; j >= 0 && line[j].color === color; j--) k++;
        for (let j = i + 1; j < line.length && line[j].color === color; j++) k++;
        return k;
    };
    let t = 0;
    for (let f = 1; t < seconds && state === 'running' && lives === before; f++) {
        if (f % Math.round(every * 60) === 0) {
            // What can be hit, and the angles that hit it.
            const seen = new Map();
            for (let a = 0; a < 360; a++) {
                const angle = (a * Math.PI) / 180;
                const { hit } = castRay(angle);
                if (hit >= 0) seen.set(hit, [...(seen.get(hit) || []), angle]);
            }
            let top = null;
            for (const [hit, angles] of seen) {
                for (const swap of [false, true]) {
                    const k = run(hit, swap ? spindle.next : spindle.now);
                    // Long runs first, then those nearest the basket. With nothing to match,
                    // anywhere but the front, where a ball brings the line a place nearer.
                    const place = k >= 2 ? line[hit].dist / LEN : (error() / off) * 2 - (hit === 0 ? 5 : 0);
                    const worth = k * 10 + place - (swap ? 0.1 : 0);
                    if (!top || worth > top.worth) top = { worth, angle: angles[angles.length >> 1], swap };
                }
            }
            if (top) {
                if (top.swap) swapYarn();
                spindle.angle = top.angle + error();
                throwYarn();
            }
        }
        step(1 / 60);
        t += 1 / 60;
        if (line.length) least = Math.min(least, LEN - line[0].dist);
    }
    return { cleared: state === 'cleared' || won, seconds: Math.round(t), least: Math.round(least), score };
}

module.exports = { GAME_URL, SETTLE, open, start, lay, letters, land, advance, finish, playWork };
