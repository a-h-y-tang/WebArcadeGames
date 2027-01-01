const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Clusters of Eshcol on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'BubbleShooter'); });

    test('fits the screen and speaks of touch, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.getByText(/Press (Space|P)|mouse|click/i)).toHaveCount(0);
        await expect(page.locator('#controls-hint')).toContainText('lift');
    });

    test('drag to aim, lift to toss', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('ready');
        await T.drag(page, page.locator('#canvas'), [0.5, 0.6], [0.15, 0.4]);
        expect(await page.evaluate(() => shooter.angle)).toBeLessThan(-Math.PI / 2 - 0.3);
        await expect.poll(() => page.evaluate(() => tosses)).toBe(1);
    });

    test('drag back down to the basket to change your mind', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { shooter.color = 'olive'; shooter.nextColor = 'honey'; });
        await T.drag(page, page.locator('#canvas'), [0.5, 0.5], [0.5, 0.97]);
        expect(await page.evaluate(() => [state, tosses, shooter.color])).toEqual(['ready', 0, 'olive']);
    });

    test('tap the basket to swap', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { shooter.color = 'olive'; shooter.nextColor = 'honey'; });
        await T.tapAt(page, page.locator('#canvas'), 0.5, 490 / 520);
        expect(await page.evaluate(() => [shooter.color, shooter.nextColor, state])).toEqual(['honey', 'olive', 'ready']);
    });

    test('pause and go on by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-pause').tap();
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('ready');
    });

    test('the board and the figures keep clear of each other, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.6);
            for (const id of ['#score', '#sag', '#level', '#lives', '#btn-pause']) {
                const box = await page.locator(id).boundingBox();
                expect(box.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width, `${id} at ${where}`).toBeLessThanOrEqual(size.width);
                expect(apart(board, box), `${id} and the board at ${where}`).toBe(true);
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; endGame(); });
        await page.waitForTimeout(800);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
