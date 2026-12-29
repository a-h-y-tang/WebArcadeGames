const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const at = (i, n = 3) => [(i + 0.5) / n, 0.6];

test.describe('Stone upon Stone on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TowerOfHanoi'); });

    test('fits the screen, with no keyboard wording', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
    });

    test('tap a place, then another, to carry a stone', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const cv = page.locator('#canvas');
        await T.tapAt(page, cv, ...at(0));
        await expect.poll(() => page.evaluate(() => selected)).toBe(0);
        await T.tapAt(page, cv, ...at(2));
        await expect.poll(() => page.evaluate(() => pegs)).toEqual([[3, 2], [], [1]]);
        expect(await page.evaluate(() => moves)).toBe(1);
    });

    test('drag a stone with a finger', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.drag(page, page.locator('#canvas'), at(0), at(1));
        await expect.poll(() => page.evaluate(() => [pegs, selected])).toEqual([[[3, 2], [1], []], null]);
    });

    test('board, buttons and score never overlap, upright or sideways', async ({ page }) => {
        await page.evaluate(() => startCourse(11));
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.height).toBeGreaterThan(size.height * 0.4);
            for (const id of ['#btn-undo', '#btn-hint', '#btn-restart', '#btn-menu', '#score', '#moves', '#status']) {
                const b = await page.locator(id).boundingBox();
                const apart = b.y >= board.y + board.height - 1 || b.y + b.height <= board.y + 1;
                expect(apart, `${id} at ${size.width}×${size.height}`).toBe(true);
                expect(b.y + b.height).toBeLessThanOrEqual(size.height + 1);
            }
        }
    });

    test('every button is big enough for a finger', async ({ page }) => {
        const check = async (sel) => {
            for (const b of await page.locator(sel).all()) {
                const box = await b.boundingBox();
                expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
            }
        };
        await check('#overlay button:visible');
        await page.locator('#btn-practice').tap();
        await page.setViewportSize({ width: 320, height: 500 });
        await check('#toolbar button:visible');
        await T.expectPhoneReady(page);
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { startJourney(0); total = 1234; finishJourney(); });
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });
});
