// The rules, stepped by hand: nothing here waits for the clock.
const { test, expect } = require('@playwright/test');
const { open, start } = require('./helpers');

/** Puts one caterpillar on the field: head first, the rest trailing behind it. */
const place = (page, { x, y, dir = 1, length = 1, vdir = 1 }) => page.evaluate((c) => {
    const segs = Array.from({ length: c.length }, (_, i) => {
        const at = c.x - i * c.dir;
        return { x: at, y: c.y, px: at, py: c.y, dir: c.dir };
    });
    trains = [{ segs, vdir: c.vdir, rush: false }];
    crawl = 0;
}, { x, y, dir, length, vdir });

const head = (page) => page.evaluate(() => { const { x, y, dir } = trains[0].segs[0]; return { x, y, dir }; });
const crawlOn = (page, steps = 1) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(field().pace); }, steps);

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the keeper', () => {
    test.beforeEach(async ({ page }) => { await start(page, 1, true); });

    test('a tap moves one cell, however short', async ({ page }) => {
        for (const [key, dx, dy] of [['ArrowLeft', -1, 0], ['ArrowUp', 0, -1], ['d', 1, 0], ['s', 0, 1]]) {
            const before = await page.evaluate(() => [keeper.x, keeper.y]);
            await page.keyboard.press(key);
            const after = await page.evaluate(() => { step(300); return [keeper.x, keeper.y]; });
            expect(after, key).toEqual([before[0] + dx, before[1] + dy]);
        }
    });

    test('a press as long as a real tap is still one cell', async ({ page }) => {
        expect(await page.evaluate(() => {
            const { x } = keeper;
            holdWay('left', true);
            step(90);
            holdWay('left', false);
            step(300);
            return x - keeper.x;
        })).toBe(1);
    });

    test('a held key keeps moving, and two held keys go cornerwise', async ({ page }) => {
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('ArrowUp');
        const [x, y] = await page.evaluate(() => { const at = [keeper.x, keeper.y]; step(400); return [keeper.x - at[0], keeper.y - at[1]]; });
        expect(x).toBeLessThan(-3);
        expect(y).toBeLessThan(-3);
    });

    test('an arrow pressed while paused does not move it afterwards', async ({ page }) => {
        await page.keyboard.press('p');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => { const { x } = keeper; step(300); return keeper.x - x; })).toBe(0);
    });

    test('stays in the band at the bottom', async ({ page }) => {
        const go = (way) => page.evaluate((w) => { for (const k in keys) keys[k] = w.includes(k); step(3000); return [keeper.x, keeper.y]; }, way);
        expect(await go(['left', 'up'])).toEqual([0, await page.evaluate(() => BAND_TOP)]);
        expect(await go(['right', 'down'])).toEqual([24, 29]);
    });
});

test.describe('pebbles', () => {
    test.beforeEach(async ({ page }) => { await start(page, 1, true); });

    test('one is in the air at a time, and holding flicks again when it has gone', async ({ page }) => {
        const got = await page.evaluate(() => {
            holdFire(true);
            step(100);
            const first = pebble;
            const same = pebble === first;
            step(1000);
            return { up: first.y < keeper.y, same, again: !!pebble && pebble !== first };
        });
        expect(got).toEqual({ up: true, same: true, again: true });
    });

    test('a tap while one is in the air counts once it has gone', async ({ page }) => {
        expect(await page.evaluate(() => {
            holdFire(true); holdFire(false);
            step(100);
            const first = pebble;
            holdFire(true); holdFire(false);
            step(700);
            return !!pebble && pebble !== first;
        })).toBe(true);
    });

    test('close up, there is still a wait between them', async ({ page }) => {
        expect(await page.evaluate(() => {
            grapes[keeper.y - 1][keeper.x] = 4;
            holdFire(true);
            step(FLICK_GAP - 10);
            return grapes[keeper.y - 1][keeper.x];
        })).toBe(3);
    });

    test('four pebbles bring a cluster down, for a point', async ({ page }) => {
        const got = await page.evaluate(() => {
            grapes[keeper.y - 5][keeper.x] = 4;
            const hp = [];
            for (let i = 0; i < 4; i++) { holdFire(true); holdFire(false); step(400); hp.push(grapes[keeper.y - 5][keeper.x]); }
            return { hp, score };
        });
        expect(got).toEqual({ hp: [3, 2, 1, 0], score: 1 });
    });

    test('hit what is right above the keeper', async ({ page }) => {
        // A pebble used to jump over the first cell.
        const got = await page.evaluate(() => {
            grapes[keeper.y - 1][keeper.x] = 4;
            holdFire(true); holdFire(false);
            step(100);
            return grapes[keeper.y - 1][keeper.x];
        });
        expect(got).toBe(3);
    });

    test('a segment sent off scores ten and leaves a cluster', async ({ page }) => {
        await page.evaluate(() => { trains = [{ segs: [{ x: keeper.x, y: 20, px: keeper.x, py: 20, dir: 1 }, { x: 0, y: 5, px: 0, py: 5, dir: 1 }], vdir: 1, rush: false }]; crawl = -1e6; });
        const got = await page.evaluate(() => { holdFire(true); holdFire(false); step(400); return { score, grape: grapes[20][keeper.x], left: trains.length }; });
        expect(got).toEqual({ score: 10, grape: 4, left: 1 });
    });

    test('never pass through a caterpillar, whatever the frame rate', async ({ page }) => {
        const misses = await page.evaluate(() => {
            let missed = 0;
            for (const ms of [4, 16, 50, 250]) {
                for (let row = 2; row < 26; row++) {
                    startGame(1);
                    hopperTimer = 1e9;
                    for (const r of grapes) r.fill(0);
                    trains = [{ segs: Array.from({ length: 25 }, (_, i) => ({ x: 24 - i, y: row, px: 24 - i, py: row, dir: 1 })), vdir: 1, rush: false }];
                    crawl = -1e6;
                    holdFire(true); holdFire(false);
                    for (let t = 0; t < 1000; t += ms) step(ms);
                    if (score !== 10) missed++;
                }
            }
            return missed;
        });
        expect(misses).toBe(0);
    });
});

test.describe('the caterpillar', () => {
    test.beforeEach(async ({ page }) => { await start(page, 1, true); });

    test('crawls a cell at a time, the rest following the head', async ({ page }) => {
        await place(page, { x: 5, y: 4, length: 3 });
        await crawlOn(page, 2);
        expect(await page.evaluate(() => trains[0].segs.map((s) => [s.x, s.y]))).toEqual([[7, 4], [6, 4], [5, 4]]);
    });

    test('turns down a row at a wall and at a cluster', async ({ page }) => {
        await place(page, { x: 24, y: 4, length: 2 });
        await crawlOn(page);
        expect(await head(page)).toEqual({ x: 24, y: 5, dir: -1 });
        await page.evaluate(() => { grapes[5][23] = 4; });
        await crawlOn(page);
        expect(await head(page)).toEqual({ x: 24, y: 6, dir: 1 });
        expect(await page.evaluate(() => [trains[0].segs[1].x, trains[0].segs[1].y])).toEqual([24, 5]);
    });

    test('eats the cluster it comes down on', async ({ page }) => {
        await page.evaluate(() => { grapes[5][24] = 4; });
        await place(page, { x: 24, y: 4 });
        await crawlOn(page);
        expect(await page.evaluate(() => grapes[5][24])).toBe(0);
    });

    test('hit in the middle becomes two, and the back half turns at the new cluster', async ({ page }) => {
        await place(page, { x: 12, y: 6, length: 7 });
        const got = await page.evaluate(() => {
            sendOff(trains[0], 3);
            step(field().pace);
            return trains.map((t) => t.segs.map((s) => [s.x, s.y, s.dir]));
        });
        expect(got.map((t) => t.length)).toEqual([3, 3]);
        expect(got[0][0]).toEqual([13, 6, 1]);
        expect(got[1][0]).toEqual([8, 7, -1]);
    });

    test('at the bottom it turns back up, and stays within the band', async ({ page }) => {
        await place(page, { x: 24, y: 29 });
        const rows = await page.evaluate(() => {
            safe = 1e9;
            const seen = [];
            for (let i = 0; i < 600; i++) { step(field().pace); seen.push(trains[0].segs[0].y); }
            return [Math.min(...seen), Math.max(...seen), BAND_TOP, seen[0]];
        });
        expect(rows).toEqual([24, 29, 24, 28]);
    });

    test('a spoiled cluster sends it straight down to the band', async ({ page }) => {
        await page.evaluate(() => { grapes[4][10] = 4; spoiled[4][10] = true; grapes[9][9] = 4; safe = 1e9; });
        await place(page, { x: 9, y: 4, length: 2 });
        await crawlOn(page, 20);
        expect(await head(page)).toEqual({ x: 9, y: 24, dir: -1 });
        expect(await page.evaluate(() => grapes[9][9])).toBe(0);
        await crawlOn(page);
        expect(await head(page)).toEqual({ x: 8, y: 24, dir: -1 });
    });

    test('reaching the keeper costs one life, and what is left starts again at the top', async ({ page }) => {
        await place(page, { x: 11, y: 28, length: 4 });
        const got = await page.evaluate(() => {
            for (let i = 0; i < 40 && lives === 3; i++) step(50);
            return { lives, segs: trains.map((t) => t.segs.length), top: trains.every((t) => t.segs.every((s) => s.y === 0 && s.x < 0)), safe: safe > 0 };
        });
        expect(got).toEqual({ lives: 2, segs: [4], top: true, safe: true });
    });

    test('the keeper cannot walk through it either', async ({ page }) => {
        const got = await page.evaluate(() => {
            trains = [{ segs: Array.from({ length: 6 }, (_, i) => ({ x: 8, y: 24 + i, px: 8, py: 24 + i, dir: 1 })), vdir: 1, rush: false }];
            crawl = -1e6;
            keys.left = true;
            step(1500);
            return lives;
        });
        expect(got).toBe(2);
    });

    test('the last life ends the game, and leaves the picture as it was', async ({ page }) => {
        await place(page, { x: 12, y: 27, length: 3 });
        const got = await page.evaluate(() => { lives = 1; keeper.x = 9; loseLife(); return [state, lives, keeper.x, trains[0].segs[0].y]; });
        expect(got).toEqual(['over', 0, 9, 27]);
    });
});

test.describe('visitors', () => {
    test.beforeEach(async ({ page }) => { await start(page, 6, true); });

    test('a grasshopper comes from the far side, hops across and is gone', async ({ page }) => {
        const got = await page.evaluate(() => {
            keeper.x = keeper.px = 3; keeper.y = keeper.py = 29;
            hopperTimer = 1;
            step(10);
            const from = hopper.x;
            safe = 1e9;
            const ys = [];
            for (let t = 0; t < 20000 && hopper; t += 20) { ys.push(hopper.y); step(20); }
            return { right: from > 20, low: Math.max(...ys) <= ROWS - 1, high: Math.min(...ys) >= HOP_TOP - 0.01, gone: hopper === null };
        });
        expect(got).toEqual({ right: true, low: true, high: true, gone: true });
    });

    test('it eats clusters in its way, scores when hit, and costs a life when it lands on you', async ({ page }) => {
        const got = await page.evaluate(() => {
            const out = {};
            grapes[25][10] = 4;
            hopper = { x: 9.9, y: 25, vx: 0.001, vy: 0 };
            step(10);
            out.eaten = grapes[25][10] === 0;
            hopper = { x: keeper.x, y: 25, vx: 0, vy: 0 };
            holdFire(true); holdFire(false);
            step(300);
            out.score = score; out.gone = hopper === null;
            hopper = { x: keeper.x, y: keeper.y, vx: 0, vy: 0 };
            step(10);
            out.lives = lives; out.cleared = hopper === null;
            return out;
        });
        expect(got).toEqual({ eaten: true, score: 50, gone: true, lives: 2, cleared: true });
    });

    test('a snail spoils the clusters in its row, and pays a hundred', async ({ page }) => {
        const got = await page.evaluate(() => {
            for (const x of [5, 9, 20]) grapes[8][x] = 4;
            grapes[12][5] = 4;
            snailsLeft = 1;
            snailTimer = 1;
            step(10);
            const row = snail.y;
            step(30000);
            const all = spoiled.flatMap((r, y) => r.flatMap((s, x) => (s ? [[x, y]] : [])));
            snail = { x: keeper.x, y: 10, vx: 0 };
            holdFire(true); holdFire(false);
            step(1000);
            return { row, all, score, gone: snail === null };
        });
        expect(got).toEqual({ row: 8, all: [[5, 8], [9, 8], [20, 8]], score: 100, gone: true });
    });

    test('come no faster than the vineyard says', async ({ page }) => {
        const got = await page.evaluate(() => {
            safe = 1e12;
            hopperTimer = snailTimer = 1;
            const at = { hopper: [], snail: [] };
            for (let t = 0; t < 20000; t += 10) {
                step(10);
                if (hopper) { at.hopper.push(t); hopper = null; }
                if (snail) { at.snail.push(t); snail = null; }
            }
            return [at.hopper[1] - at.hopper[0], at.snail[1] - at.snail[0], field().hopperEvery, field().snailEvery];
        });
        expect(Math.abs(got[0] - got[2])).toBeLessThanOrEqual(20);
        expect(Math.abs(got[1] - got[3])).toBeLessThanOrEqual(20);
    });

    test('only so many come to one vineyard, so waiting does not pay', async ({ page }) => {
        const got = await page.evaluate(() => {
            safe = 1e12;
            hopperTimer = snailTimer = 1;
            let hoppers = 0;
            let snails = 0;
            for (let t = 0; t < 600000; t += 100) {
                step(100);
                trains = [{ segs: [{ x: -90, y: 0, px: -90, py: 0, dir: 1 }], vdir: 1, rush: false }];
                if (hopper) { hoppers++; hopper = null; }
                if (snail) { snails++; snail = null; }
            }
            return [hoppers, snails];
        });
        expect(got).toEqual([4, 2]);
    });
});

test.describe('the water jar', () => {
    test('comes once half the segments have gone, and makes the clusters whole', async ({ page }) => {
        await start(page, 6);
        const got = await page.evaluate(() => {
            crawl = -1e6;
            const half = Math.ceil(total / 2);
            for (let i = 0; i < half - 1; i++) sendOff(trains[0], trains[0].segs.length - 1);
            const early = jar;
            sendOff(trains[0], trains[0].segs.length - 1);
            const at = { ...jar };
            const [y, x] = [grapes.findIndex((r) => r.some(Boolean)), 0];
            const col = grapes[y].findIndex(Boolean);
            grapes[y][col] = 1; spoiled[y][col] = true;
            const before = score;
            keeper.x = keeper.px = at.x; keeper.y = keeper.py = at.y;
            step(10);
            return { early, inBand: at.y >= BAND_TOP, hp: grapes[y][col], spoiled: spoiled[y][col], paid: score - before, jar };
        });
        expect(got).toEqual({ early: null, inBand: true, hp: 4, spoiled: false, paid: 50, jar: null });
    });

    test('comes once only', async ({ page }) => {
        await start(page, 1);
        expect(await page.evaluate(() => {
            crawl = -1e6;
            while (trains[0].segs.length > 2) sendOff(trains[0], trains[0].segs.length - 1);
            jar = null;
            sendOff(trains[0], 1);
            return jar;
        })).toBe(null);
    });
});

test.describe('the end of a vineyard', () => {
    test('comes first when the last segment goes as a grasshopper lands on the keeper', async ({ page }) => {
        await start(page, 3, true);
        const got = await page.evaluate(() => {
            lives = 1;
            trains = [{ segs: [{ x: keeper.x, y: 26, px: keeper.x, py: 26, dir: 1 }], vdir: 1, rush: false }];
            crawl = -1e6;
            pebble = { x: keeper.x, y: 26.5, from: keeper.y };
            hopper = { x: keeper.x, y: keeper.y, vx: 0, vy: 0 };
            step(10);
            return [state, lives];
        });
        expect(got).toEqual(['cleared', 1]);
    });

    test('pays for the vineyard and for each good cluster', async ({ page }) => {
        await start(page, 6, true);
        const got = await page.evaluate(() => {
            grapes[5][5] = 4; grapes[6][6] = 1; grapes[7][7] = 4; spoiled[7][7] = true;
            trains = [];
            step(10);
            return { state, score, reached };
        });
        expect(got).toEqual({ state: 'cleared', score: 600 + 2 * 5, reached: 7 });
    });

    test('there is a life more after the fourth and the eighth, but never more than five', async ({ page }) => {
        const got = [];
        for (const [n, have] of [[3, 3], [4, 3], [8, 3], [8, 5]]) {
            await start(page, n, true);
            got.push(await page.evaluate((l) => { lives = l; trains = []; step(10); return lives; }, have));
        }
        expect(got).toEqual([3, 4, 4, 5]);
    });

    test('the last vineyard pays for lives left', async ({ page }) => {
        await start(page, 12, true);
        expect(await page.evaluate(() => { trains = []; step(10); return [state, won, score]; })).toEqual(['over', true, 1200 + 3 * 500]);
    });

    test('nothing moves while paused', async ({ page }) => {
        await start(page, 1);
        const same = await page.evaluate(() => {
            step(500);
            pauseGame();
            const before = JSON.stringify([trains, crawl]);
            step(2000);
            return before === JSON.stringify([trains, crawl]);
        });
        expect(same).toBe(true);
    });
});
