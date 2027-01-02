// The rules: steering, the travellers, a knock, the score.
const { test, expect } = require('@playwright/test');
const { open, start, advance, meet } = require('./helpers');

test.beforeEach(({ page }) => open(page));
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('steering', () => {
    for (const [key, way] of [['ArrowLeft', -1], ['a', -1], ['ArrowRight', 1], ['D', 1]]) {
        test(`${key} steers, for as long as it is held`, async ({ page }) => {
            await start(page);
            await page.keyboard.down(key);
            await advance(page, 100);
            await page.keyboard.up(key);
            await advance(page, 100);
            expect(await page.evaluate(() => player.x + player.w / 2 - 200)).toBeCloseTo(way * 34, 5);
        });
    }

    test('two keys for one side: letting go of one keeps the other', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('a');
        await page.keyboard.up('a');
        expect(await page.evaluate(() => keys.left)).toBe(true);
        await page.keyboard.up('ArrowLeft');
        expect(await page.evaluate(() => keys.left)).toBe(false);
    });

    test('the runner keeps to the road on both sides', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await advance(page, 2000);
        expect(await page.evaluate(() => player.x === ROAD_LEFT)).toBe(true);
        await page.keyboard.up('ArrowLeft');
        await page.keyboard.down('ArrowRight');
        await advance(page, 2000);
        expect(await page.evaluate(() => player.x + player.w === ROAD_RIGHT)).toBe(true);
    });

    test('the mouse, held on the road, draws the runner to it at the usual speed', async ({ page }) => {
        await start(page);
        const box = await page.locator('#canvas').boundingBox();
        const move = (x) => page.mouse.move(box.x + box.width * x, box.y + box.height * 0.8, { steps: 3 });
        await move(0.5);
        await page.mouse.down();
        await move(0.7);
        await advance(page, 100);
        expect(await page.evaluate(() => player.x + player.w / 2)).toBeCloseTo(234, 5);
        await advance(page, 600);
        expect(await page.evaluate(() => player.x + player.w / 2)).toBeCloseTo(280, 0);
        await move(0.01);
        await advance(page, 1500);
        expect(await page.evaluate(() => player.x === ROAD_LEFT)).toBe(true);
        await page.mouse.up();
        expect(await page.evaluate(() => steer)).toBe(null);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.keyboard.press('Control+p');
        await page.keyboard.down('Control');
        await page.keyboard.down('d');
        expect(await page.evaluate(() => [state, keys.right])).toEqual(['running', false]);
        await page.keyboard.up('d');
        await page.keyboard.up('Control');
    });
});

test.describe('the travellers', () => {
    /** Everyone who comes in a run with nobody to be met, as each was when it came. */
    const comers = (page, seconds = 60) => page.evaluate((s) => {
        startGame(1);
        seedRng(7);
        player.y = 1e6; // out of the way
        const out = [];
        for (let i = 0; i < s * 100; i++) {
            const last = carts.at(-1);
            step(10);
            if (carts.at(-1) !== last && carts.length) out.push({ ...carts.at(-1) });
        }
        return out.map((c) => ({ lane: c.lane, off: c.x + c.w / 2 - laneCenter(c.lane), y: c.y }));
    }, seconds);

    test('come one at a time, from above the board, in all three lanes', async ({ page }) => {
        const seen = await comers(page);
        expect(seen.length).toBeGreaterThan(60);
        expect(new Set(seen.map((c) => c.lane))).toEqual(new Set([0, 1, 2]));
        expect(seen.every((c) => c.y < -70)).toBe(true);
    });

    test('keep off the middle of the lane, but inside it', async ({ page }) => {
        const offs = (await comers(page)).map((c) => Math.abs(c.off));
        expect(Math.max(...offs)).toBeLessThanOrEqual(25);
        expect(Math.max(...offs)).toBeGreaterThan(18);
    });

    test('are overtaken: they go down the board slower than the road, and are gone past the end', async ({ page }) => {
        await start(page);
        await meet(page, { x: 60, lane: 0, y: 100, pace: 0.5 });
        await advance(page, 100);
        expect(await page.evaluate(() => carts[0].y)).toBeCloseTo(111, 0);
        await advance(page, 5000);
        expect(await page.evaluate(() => carts.length)).toBe(0);
    });

    test('never come up with the one in front, so they cannot shut the road', async ({ page }) => {
        const least = await page.evaluate(() => {
            let gap = Infinity;
            for (const seed of [1, 2, 3]) {
                startGame(12);
                seedRng(seed);
                player.y = 1e6;
                for (let i = 0; i < 6000; i++) {
                    step(10);
                    for (let j = 1; j < carts.length; j++) gap = Math.min(gap, carts[j - 1].y - carts[j].y);
                }
            }
            return [gap, TRAFFIC_GAP, CAR_H];
        });
        expect(least[0]).toBeGreaterThanOrEqual(least[1] - 1e-6);
        expect(least[1]).toBeGreaterThan(least[2]);
    });
});

test.describe('a knock', () => {
    test('ends the run, and says where', async ({ page }) => {
        await start(page, 6);
        await meet(page);
        await advance(page, 10);
        expect(await page.evaluate(() => state)).toBe('over');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('Megiddo');
    });

    test('needs more than a brush', async ({ page }) => {
        await start(page);
        await meet(page, { x: 200 + 23 - 11 });
        await advance(page, 10);
        expect(await page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { carts = []; });
        await meet(page, { x: 200 + 23 - 14 });
        await advance(page, 10);
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('comes to one who never steers, wherever they stand', async ({ page }) => {
        // On the line between two lanes one could once stand for ever.
        const far = await page.evaluate(() => [104, 152, 200, 248, 296].map((x) => {
            startGame(1);
            seedRng(3);
            player.x = x - CAR_W / 2;
            for (let t = 0; t < 120_000 && state === 'running'; t += 10) step(10);
            return state;
        }));
        expect(far).toEqual(Array(5).fill('over'));
    });
});

test.describe('the score', () => {
    test('is a point for every 12 units of road', async ({ page }) => {
        await start(page);
        await advance(page, 3000);
        const [d, s] = await page.evaluate(() => [distance, score]);
        expect(d).toBeGreaterThan(600);
        expect(s).toBe(Math.floor(d / 12));
        await expect(page.locator('#score')).toHaveText(String(s));
    });

    test('starts from nothing wherever the run starts', async ({ page }) => {
        await start(page, 8);
        expect(await page.evaluate(() => [score, distance])).toEqual([0, 0]);
    });
});

test('nothing moves on the menu or while paused', async ({ page }) => {
    await advance(page, 500);
    expect(await page.evaluate(() => distance)).toBe(0);
    await start(page);
    await meet(page, { x: 60, lane: 0, y: 100 });
    await page.keyboard.press('p');
    await advance(page, 500);
    expect(await page.evaluate(() => [state, distance, carts[0].y])).toEqual(['paused', 0, 100]);
});

test('the page runs the game by itself, no faster after a stall', async ({ page }) => {
    await start(page);
    await page.clock.runFor(1000);
    const after = await page.evaluate(() => distance);
    expect(after).toBeGreaterThan(190);
    expect(after).toBeLessThan(240);
    await page.clock.fastForward(30_000); // as if the computer had slept
    expect(await page.evaluate(() => distance) - after).toBeLessThan(30);
});
