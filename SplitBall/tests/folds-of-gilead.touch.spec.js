const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { begin, cellPoint, clearTown } = require('./helpers');

const STILL = ['ewe', 60, 60, 0, 0];

test.describe('Folds of Gilead on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'SplitBall');
        await page.evaluate(() => { autoStep = false; });
    });

    test('fits the screen, stands the pasture upright and hides keyboard help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        const m = await page.evaluate(() => ({ tall, cell: cellSize, bottom: document.getElementById('play').getBoundingClientRect().bottom, h: innerHeight }));
        expect(m.tall).toBe(true);
        expect(m.cell).toBeGreaterThan(15);
        expect(m.bottom).toBeLessThanOrEqual(m.h);
    });

    test('a tap sets a hurdle where the finger was', async ({ page }) => {
        await begin(page, [STILL]);
        const p = await cellPoint(page, 18, 7);
        await page.touchscreen.tap(p.x, p.y);
        await expect.poll(() => page.evaluate(() => field.wall && field.wall.cells[0])).toEqual([18, 7]);
        expect(await page.evaluate(() => run.lives)).toBe(3);
    });

    test('a drag aims and lifting sets, once; lifting off the pasture sets nothing', async ({ page }) => {
        await begin(page, [STILL]);
        const canvas = page.locator('#canvas');
        await T.drag(page, canvas, [0.5, 0.5], [0.5, 1.12]);
        expect(await page.evaluate(() => field.wall)).toBeNull();
        await page.locator('#btn-turn').tap();
        await T.drag(page, canvas, [0.2, 0.2], [0.525, 0.55]);  // cell 10 across, 16 down
        const wall = await page.evaluate(() => [field.wall.axis, field.wall.cells[0]]);
        expect(wall).toEqual(['h', [16, 10]]);
    });

    test('buttons are big enough for a finger', async ({ page }) => {
        const small = [];
        const check = async () => {
            await page.waitForTimeout(50);
            small.push(...await page.locator('button:visible, input:visible').evaluateAll((els) => els
                .map((e) => ({ id: e.id || e.textContent, r: e.getBoundingClientRect() }))
                .filter(({ r }) => r.width < 44 || r.height < 44).map(({ id }) => id)));
        };
        await check();
        await page.locator('#btn-towns').tap();
        await check();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-start').tap();
        await check();
        await page.locator('#btn-pause').tap();
        await check();
        expect(small).toEqual([]);
    });

    test('a journey can be played, ended and signed by touch alone', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await clearTown(page);
        await page.locator('#btn-next').tap();
        await page.locator('#btn-pause').tap();
        await page.locator('#btn-end').tap();
        const css = await page.locator('#name-input').evaluate((e) => [getComputedStyle(e).webkitUserSelect, parseFloat(getComputedStyle(e).fontSize)]);
        expect(css[0]).toBe('text');
        expect(css[1]).toBeGreaterThanOrEqual(16);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Naomi');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Naomi');
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores')).toContainText('Naomi');
    });

    test('works with the phone on its side', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(450);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        expect(await page.evaluate(() => tall)).toBe(false);
        for (const id of ['btn-turn', 'btn-pause']) {
            const b = await page.locator(`#${id}`).boundingBox();
            expect(b.y + b.height).toBeLessThanOrEqual(342);
        }
    });
});
