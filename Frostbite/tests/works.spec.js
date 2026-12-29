// The twelve works: that they get harder, and that every one can be done.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve, each with a verse of its own', async ({ page }) => {
    const works = await page.evaluate(() => WORKS);
    expect(works).toHaveLength(12);
    expect(new Set(works.map((w) => w.name)).size).toBe(12);
    expect(new Set(works.map((w) => w.verse)).size).toBe(12);
    for (const w of works) expect(w.ref).toMatch(/^(1 Kings|2 Chronicles) \d+:\d+$/);
});

test('they only get harder', async ({ page }) => {
    const works = await page.evaluate(() => WORKS);
    for (let i = 1; i < works.length; i++) {
        expect(works[i].speed).toBeGreaterThan(works[i - 1].speed);
        expect(works[i].width).toBeLessThanOrEqual(works[i - 1].width);
        expect(works[i].need).toBeGreaterThanOrEqual(works[i - 1].need);
    }
});

test('the first hop from the near shore is safe on every work', async ({ page }) => {
    const r = await page.evaluate(() => WORKS.map((_, i) => { startGame(i + 1); hop(-1); return player.row === 4 && lives === 3; }));
    expect(r).toEqual(Array(12).fill(true));
});

/**
 * Plays a work through with hops a person could make: it looks four times a second,
 * hops only when well over a float, and hops back from swells and the sides of the board.
 */
function play(n) {
    startGame(n);
    const LOOK = 250;
    const span = (row) => (isLane(row) ? floatAt(lanes[row - 1], player.x) : 0);
    const roomy = (row) => {
        if (row < 0 || row > 5) return false;
        if (!isLane(row)) return true;
        const k = span(row);
        if (k === null) return false;
        const from = player.x - floatLeft(lanes[row - 1], k);
        return from > 10 && from < work.width - 10 && !(swell && swell.lane === row - 1);
    };
    let t = 0;
    for (; state === 'running' && t < 300000 && lives === START_LIVES; t += LOOK) {
        const { row } = player;
        const fresh = [1, 2, 3, 4].filter((r) => lanes[r - 1].fresh && r !== row);
        const goal = timber >= work.need ? 0 : fresh.sort((a, b) => Math.abs(a - row) - Math.abs(b - row))[0];
        const by = Math.sign(goal - row);
        const lane = isLane(row) && lanes[row - 1];
        const chased = lane && ((swell && swell.lane === row - 1) || (lane.dir > 0 ? player.x > W - 90 : player.x < 90));
        if (roomy(row + by)) hop(by);
        else if (chased && roomy(row - by)) hop(-by);
        // Keep off the sides; otherwise go to where the next float is.
        walking = 0;
        if (player.x < 80) walking = 1;
        else if (player.x > W - 80) walking = -1;
        else if (isLane(player.row + by) && !roomy(player.row + by)) {
            const next = lanes[player.row + by - 1];
            const mids = [-1, 0, 1].map((d) => floatLeft(next, floatNear(next, player.x) + d) + work.width / 2);
            const mid = mids.sort((a, b) => Math.abs(a - player.x) - Math.abs(b - player.x))[0];
            walking = Math.sign(mid - player.x);
        }
        step(LOOK);
    }
    return { state, lives, left: Math.round(daylight / 1000), took: t / 1000 };
}

for (let n = 1; n <= 12; n++) {
    test(`work ${n} can be done in one day without a fall`, async ({ page }) => {
        const r = await page.evaluate(`(${play})(${n})`);
        expect(r, JSON.stringify(r)).toMatchObject({ state: n === 12 ? 'over' : 'cleared' });
        expect(r.left, JSON.stringify(r)).toBeGreaterThanOrEqual(8);
    });
}
