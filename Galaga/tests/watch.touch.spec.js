const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const KEYS = ['ArrowLeft', 'ArrowRight', ' ', 'p'];

test.describe('Abram\'s Watch on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Galaga');
        await page.evaluate(() => { autoStep = false; });
    });

    test('fits the screen with move, throw and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of KEYS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press Space/)).toHaveCount(0);
    });

    test('walk, throw and pause with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.touchDown(page, T.control(page, 'ArrowLeft'), 1);
        await T.touchDown(page, T.control(page, ' '), 2);
        const got = await page.evaluate(() => {
            const x = abram.x;
            for (let i = 0; i < 10; i++) step(16);
            return [abram.x < x, shots.length > 0];
        });
        expect(got).toEqual([true, true]);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
        expect(await page.evaluate(() => steering())).toBe(0);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('a finger held on the field leads him and throws', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const cdp = await page.context().newCDPSession(page);
        const box = await page.locator('#canvas').boundingBox();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * 0.2, y: box.y + box.height * 0.7, id: 1 }] });
        const got = await page.evaluate(() => {
            let thrown = false;
            for (let i = 0; i < 100; i++) { step(16); thrown = thrown || shots.length > 0; }
            return [Math.abs(abram.x + abram.w / 2 - WIDTH * 0.2) < 8, thrown];
        });
        expect(got).toEqual([true, true]);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        expect(await page.evaluate(() => steering())).toBe(0);
    });

    test('the field, figures and buttons do not overlap, upright or sideways', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height).toBeLessThanOrEqual(size.height + 1);
            expect(board.height).toBeGreaterThan(size.height * 0.5);
            for (const k of KEYS) {
                const b = await T.control(page, k).boundingBox();
                for (const id of ['#canvas', '#score', '#lives', '#best']) {
                    const s = await page.locator(id).boundingBox();
                    const apart = b.x >= s.x + s.width || b.x + b.width <= s.x || b.y >= s.y + s.height || b.y + b.height <= s.y;
                    expect(apart, `${k} and ${id} at ${size.width}×${size.height}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; endGame(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
