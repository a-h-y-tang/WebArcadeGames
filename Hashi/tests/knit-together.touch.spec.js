const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { spot, houseSpot } = require('./helpers');

const tap = async (page, p) => page.touchscreen.tap(p.x, p.y);

test.describe('Knit Together on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Hashi'); });

    test('fits the screen and hides keyboard-only help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-journey').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        for (const n of [0, 1]) {
            await page.evaluate((i) => loadLevel(i), n);
            await expect(page.locator('#message')).toContainText(/^Tap/);
            await expect(page.locator('#message')).not.toContainText(/click/i);
        }
    });

    test('buttons are big enough for a finger', async ({ page }) => {
        const small = [];
        const check = async () => {
            small.push(...await page.locator('button:visible, input:visible').evaluateAll((els) => els
                .map((e) => ({ id: e.id || e.textContent, r: e.getBoundingClientRect() }))
                .filter(({ r }) => r.width < 44 || r.height < 44).map(({ id }) => id)));
        };
        await check();
        await page.locator('#btn-boards').tap();
        await check();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-journey').tap();
        await check();
        expect(small).toEqual([]);
    });

    test('the houses of the largest board are no smaller than they can be tapped', async ({ page }) => {
        const cell = await page.evaluate(() => { loadLevel(11); return canvas.clientWidth / board.size; });
        expect(cell).toBeGreaterThanOrEqual(40);
    });

    test('tap two houses, or tap between them', async ({ page }) => {
        await page.evaluate(() => loadLevel(0));
        await tap(page, await houseSpot(page, 0));
        await tap(page, await houseSpot(page, 1));
        await expect.poll(() => page.evaluate(() => cords[pairBetween(board, 0, 1)])).toBe(1);
        await tap(page, await spot(page, 2.5, 0.7));
        await expect.poll(() => page.evaluate(() => cords[pairBetween(board, 0, 1)])).toBe(2);
    });

    test('drag a finger from house to house', async ({ page }) => {
        await page.evaluate(() => loadLevel(0));
        await T.drag(page, page.locator('#canvas'), [0.1, 0.1], [0.1, 0.8]);
        await expect.poll(() => page.evaluate(() => [cords[pairBetween(board, 0, 2)], moves])).toEqual([1, 1]);
    });

    test('a second finger does not tie a cord of its own', async ({ page }) => {
        await page.evaluate(() => loadLevel(0));
        const s = await page.context().newCDPSession(page);
        const [a, b] = [await houseSpot(page, 0), await houseSpot(page, 3)];
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }] });
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }, { ...b, id: 2 }] });
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...a, id: 1 }] });
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => [moves, held])).toEqual([0, 0]);
    });

    test('the first boards can be solved and a score signed by touch alone', async ({ page }) => {
        await page.locator('#btn-journey').tap();
        for (let i = 0; i < 2; i++) {
            const list = await page.evaluate(() => answer.flatMap((n, p) => Array(n).fill(board.pairs[p])));
            for (const { a, b } of list) {
                await tap(page, await houseSpot(page, a));
                await tap(page, await houseSpot(page, b));
            }
            await page.locator('#btn-next').tap();
        }
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Priscilla');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Priscilla');
        await expect(page.locator('#scores')).toContainText('200');
    });

    test('the name field can be typed in, does not zoom the page or bring up the keyboard', async ({ page }) => {
        await page.evaluate(() => { startJourney(); run.points = 100; endJourney(); });
        const css = await page.locator('#name-input').evaluate((e) => {
            const s = getComputedStyle(e);
            return [s.webkitUserSelect, parseFloat(s.fontSize)];
        });
        expect(css[0]).toBe('text');
        expect(css[1]).toBeGreaterThanOrEqual(16);
        expect(await page.evaluate(() => document.activeElement.className)).toBe('card');
    });

    test('works with the phone on its side', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(400);
        await page.locator('#btn-journey').tap();
        await T.expectPhoneReady(page);
        const b = await page.locator('#btn-menu').boundingBox();
        expect(b.y + b.height).toBeLessThanOrEqual(342);
        await tap(page, await spot(page, 2.5, 0.5));
        await expect.poll(() => page.evaluate(() => moves)).toBe(1);
    });
});
