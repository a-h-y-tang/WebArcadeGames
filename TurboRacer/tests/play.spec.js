// The rules: steering, the road, knocks, scoring and the way through the stretches.
const { test, expect } = require('@playwright/test');
const { open, start, advance, meet } = require('./helpers');

const at = (page, body) => page.evaluate(body);

test.beforeEach(({ page }) => open(page));

test.describe('steering', () => {
    test('the chariot starts in the middle of a 400 by 600 board, near the bottom', async ({ page }) => {
        expect(await at(page, () => [W, H, player.x + player.w / 2, player.y > H / 2])).toEqual([400, 600, 200, true]);
    });

    for (const [key, way] of [['ArrowLeft', -1], ['a', -1], ['ArrowRight', 1], ['d', 1]]) {
        test(`${key} steers`, async ({ page }) => {
            await start(page);
            await page.keyboard.down(key);
            await advance(page, 100);
            await page.keyboard.up(key);
            expect(await at(page, () => player.x - 176)).toBeCloseTo(way * 34, 5);
            await advance(page, 100);
            expect(await at(page, () => player.x - 176)).toBeCloseTo(way * 34, 5);
        });
    }

    test('the chariot keeps to the road on both sides', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await advance(page, 2000);
        expect(await at(page, () => player.x)).toBe(40);
        await page.keyboard.up('ArrowLeft');
        await page.keyboard.down('ArrowRight');
        await advance(page, 2000);
        expect(await at(page, () => player.x + player.w)).toBe(360);
    });
});

test.describe('the pointer', () => {
    const point = async (page, x, y = 0.8) => {
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 3 });
    };

    test.beforeEach(async ({ page }) => {
        await start(page);
        await point(page, 0.5);
        await page.mouse.down();
    });

    test('draws the chariot to it, at its usual speed, and holds it there', async ({ page }) => {
        await point(page, 0.75);
        await advance(page, 100);
        expect(await at(page, () => player.x)).toBeCloseTo(210, 5);
        await advance(page, 600);
        expect(await at(page, () => player.x + player.w / 2)).toBeCloseTo(300, 0);
    });

    test('never draws it off the road', async ({ page }) => {
        await point(page, 0.01);
        await advance(page, 1000);
        expect(await at(page, () => player.x)).toBe(40);
    });

    test('let go, hands the chariot back to the keys', async ({ page }) => {
        await page.mouse.up();
        expect(await at(page, () => steer)).toBe(null);
    });

    test('held through a knock, steers again from the middle as soon as it moves', async ({ page }) => {
        await point(page, 0.8);
        await advance(page, 600);
        await meet(page);
        await advance(page, 10);
        expect(await at(page, () => [lives, player.x])).toEqual([2, 176]);
        await advance(page, 300);
        expect(await at(page, () => player.x)).toBe(176);
        await point(page, 0.7);
        await advance(page, 100);
        expect(await at(page, () => player.x)).toBeGreaterThan(200);
    });
});

test.describe('the travellers', () => {
    test('come along the lanes, from the top, one at a time', async ({ page }) => {
        const seen = await at(page, () => {
            startGame(1);
            const out = [];
            for (let i = 0; i < 1500; i++) {
                const before = carts.length;
                step(10);
                invuln = 1e9;
                if (carts.length > before) out.push({ ...carts.at(-1) });
            }
            return out.map((c) => [c.x - laneX(c.lane), c.lane, c.y < 0]);
        });
        expect(seen.length).toBeGreaterThan(8);
        for (const [off, lane, above] of seen) expect([Math.abs(off) <= 14, lane >= 0 && lane < 4, above]).toEqual([true, true, true]);
        // Off the middle of the lane: else the line between two lanes would be safe for ever.
        expect(new Set(seen.map((s) => s[0])).size).toBeGreaterThan(5);
        expect(new Set(seen.map((s) => s[1])).size).toBeGreaterThan(2);
    });

    test('move down with the road and are gone past the bottom', async ({ page }) => {
        await start(page);
        await meet(page, { x: 40, y: 100, speed: 0.05 });
        await advance(page, 100);
        expect(await at(page, () => carts[0].y)).toBeCloseTo(127, 0);
        await advance(page, 2500);
        expect(await at(page, () => carts.length)).toBe(0);
    });

    test('a quick one waits behind a slow one in its lane', async ({ page }) => {
        await start(page);
        await meet(page, { x: 56, lane: 0, y: 150, speed: 0 });
        await meet(page, { x: 56, lane: 0, y: 40, speed: 0.09 });
        await advance(page, 1200);
        const [slow, quick] = await at(page, () => carts.map((c) => c.y));
        expect(slow - quick).toBeGreaterThanOrEqual(78);
        expect(slow - quick).toBeLessThan(100);
    });

    test('never shut the whole road: no more than two come level', async ({ page }) => {
        await start(page);
        for (const [i, lane] of [0, 1, 2].entries()) {
            await meet(page, { x: 56 + 80 * lane, lane, y: 190 - 180 * i, speed: i === 2 ? 0.09 : 0 });
        }
        await advance(page, 1500);
        const ys = await at(page, () => carts.map((c) => c.y));
        expect(ys[0] - ys[2]).toBeGreaterThanOrEqual(170 - 0.001);
    });
});

test.describe('a knock', () => {
    test.beforeEach(({ page }) => start(page));

    test('costs a wheel, goes back to the middle and turns those near aside', async ({ page }) => {
        await at(page, () => { player.x = 60; });
        await meet(page);
        await meet(page, { x: 300, lane: 3, y: 420 });
        await meet(page, { x: 300, lane: 3, y: 60 });
        await advance(page, 10);
        expect(await at(page, () => [lives, state, player.x, carts.length, aside.length])).toEqual([2, 'playing', 176, 1, 2]);
        await expect(page.locator('#lives')).toHaveText('2');
    });

    test('is followed by a moment in which nothing can touch the chariot', async ({ page }) => {
        await meet(page);
        await advance(page, 10);
        await meet(page);
        await advance(page, 100);
        expect(await at(page, () => lives)).toBe(2);
        await at(page, () => { carts = []; });
        await advance(page, 1600);
        await meet(page);
        await advance(page, 10);
        expect(await at(page, () => lives)).toBe(1);
    });

    test('is not had by corners that only just meet, or from the next lane', async ({ page }) => {
        await meet(page, { x: 176 + 48 - 12, y: 498 + 78 - 20 });
        await meet(page, { x: 300 });
        await advance(page, 10);
        expect(await at(page, () => lives)).toBe(3);
    });

    test('at the last wheel ends the drive', async ({ page }) => {
        await at(page, () => { lives = 1; });
        await meet(page);
        await advance(page, 10);
        expect(await at(page, () => [state, lives, won])).toEqual(['over', 0, false]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-sub')).toContainText('The Desert Way');
        const before = await at(page, () => distance);
        await advance(page, 500);
        expect(await at(page, () => distance)).toBe(before);
    });
});

test.describe('scoring and the road ahead', () => {
    test('every 20 units of road are a point', async ({ page }) => {
        await start(page);
        await advance(page, 2000);
        expect(await at(page, () => [score, distance > 440])).toEqual([await at(page, () => Math.floor(distance / 20)), true]);
        await expect(page.locator('#score')).toHaveText(String(await at(page, () => score)));
    });

    test('the road gets faster along a stretch, as its table says', async ({ page }) => {
        await start(page, 3);
        const speeds = await at(page, () => {
            step(0.01);
            const first = scroll;
            gone = PLACES[2].dist / 2;
            step(0.01);
            return [first, scroll];
        });
        expect(speeds[0]).toBeCloseTo(0.33, 3);
        expect(speeds[1]).toBeCloseTo(0.355, 3);
    });

    test('the end of a stretch pays 25 for each so far and goes straight on', async ({ page }) => {
        await start(page, 2);
        await meet(page, { x: 56, lane: 0, y: 100 });
        const paid = await at(page, () => {
            gone = PLACES[1].dist - 1;
            distance = 0;
            paidRoad = 0;
            step(10);
            return score;
        });
        expect(paid).toBe(50);
        expect(await at(page, () => [state, level, gone, carts.length, lives, reached])).toEqual(['playing', 3, 0, 0, 3, 3]);
        await expect(page.locator('#level')).toHaveText('3/12');
        expect(await at(page, () => note.text)).toContain('The Way to Shur');
    });

    test('the name of the stretch fades from the board', async ({ page }) => {
        await start(page, 2);
        expect(await at(page, () => note.text)).toContain('The River of Egypt');
        await advance(page, 2100);
        expect(await at(page, () => note)).toBe(null);
    });

    test('home is reached at the end of the twelfth, and every whole wheel pays', async ({ page }) => {
        await start(page, 12);
        await at(page, () => {
            lives = 2;
            gone = PLACES[11].dist - 1;
            distance = 0;
            step(10);
        });
        expect(await at(page, () => [state, won, score, level])).toEqual(['over', true, 300 + 2 * 250, 12]);
        await expect(page.locator('#overlay-title')).toHaveText('Home, rejoicing!');
        await expect(page.locator('#overlay-goal')).toContainText('500');
    });
});
