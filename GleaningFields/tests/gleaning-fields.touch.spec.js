const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const want = (page) => page.evaluate(() => ruth.want);

test.describe('Gleaning Fields on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'GleaningFields'); });

    test('fits the screen with a d-pad and pause, and talks of touch', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of [...ARROWS, 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press/)).toHaveCount(0);
    });

    test('the pad and swipes steer; pause and go on', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
        await T.tapControl(page, 'ArrowRight');
        expect(await want(page)).toEqual([1, 0]);
        await T.swipe(page, page.locator('#canvas'), 'left');
        expect(await want(page)).toEqual([-1, 0]);
        await T.swipe(page, page.locator('#canvas'), 'up');
        expect(await want(page)).toEqual([0, -1]);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-help')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('the board, figures and buttons do not overlap, upright or sideways', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height).toBeLessThanOrEqual(size.height + 1);
            expect(board.height).toBeGreaterThan(size.height * 0.4);
            const others = [...[...ARROWS, 'p'].map((k) => T.control(page, k)), ...['#score', '#field', '#lives', '#best'].map((s) => page.locator(s))];
            const boxes = [board, ...await Promise.all(others.map((o) => o.boundingBox()))];
            boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => {
                const apart = a.x >= b.x + b.width - 1 || b.x >= a.x + a.width - 1 || a.y >= b.y + b.height - 1 || b.y >= a.y + a.height - 1;
                expect(apart, `${i} and ${i + 1 + j} at ${size.width}×${size.height}`).toBe(true);
            }));
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; endGame(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Orpah');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Orpah']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
