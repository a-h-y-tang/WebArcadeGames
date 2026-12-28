const { test, expect } = require('@playwright/test');
const { openGame, expectPhoneReady, tapControl, swipe, control } = require('../../shared/test-helpers/touch');

test.describe('Lost Sheep on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await openGame(page, 'LostSheep');
    });

    test('fits the screen and shows a d-pad and pause button', async ({ page }) => {
        await expectPhoneReady(page);
        for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'p']) {
            await expect(control(page, key)).toBeVisible();
        }
        await expect(page.locator('#overlay-sub')).not.toContainText('arrow key');
    });

    test('the pasture fills the phone screen at full size', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = document.querySelector('#canvas').getBoundingClientRect();
            return {
                scale: Number(document.documentElement.dataset.tcScale),
                layoutW: window.innerWidth,
                canvasW: r.width,
                canvasH: r.height,
            };
        });
        // The page is no longer zoomed far out to make a 500 px board fit: the
        // board itself scales, so the readouts around it stay readable.
        expect(m.scale, 'the page is shown at nearly full size').toBeGreaterThanOrEqual(0.88);
        expect(m.canvasW / m.layoutW, 'the pasture uses the width of the screen').toBeGreaterThan(0.82);
        expect(m.canvasW * m.scale, 'the pasture is big in real pixels').toBeGreaterThan(330);
        expect(Math.abs(m.canvasW - m.canvasH), 'the pasture stays square').toBeLessThanOrEqual(2);
    });

    test('the pasture name and the count are readable on the phone', async ({ page }) => {
        await expect(page.locator('#pasture-name')).toBeVisible();
        await expect(page.locator('#pasture-count')).toContainText('Pasture 1 of 12');
        await expect(page.locator('#gathered')).toBeVisible();
        await expect(page.locator('#lives')).toHaveText('3');
    });

    test('the d-pad starts the game and steers', async ({ page }) => {
        await tapControl(page, 'ArrowDown');
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        await page.waitForFunction(() => dir.y === 1);
        await tapControl(page, 'ArrowLeft');
        await page.waitForFunction(() => dir.x === -1);
    });

    test('swiping on the field steers', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        await swipe(page, page.locator('#canvas'), 'up');
        await page.waitForFunction(() => dir.y === -1);
    });

    test('the pause button pauses and resumes', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('a cleared pasture can be carried on by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { gathered = PASTURES[0].quota - 1; });
        await page.evaluate(() => {
            snake = [{ x: 9, y: 10 }, { x: 8, y: 10 }];
            dir = DIR.ArrowRight;
            pendingDir = null;
            food = { x: 10, y: 10 };
        });
        await expect.poll(() => page.evaluate(() => state), { timeout: 4000 }).toBe('cleared');
        await expect(page.locator('#overlay-sub')).not.toContainText('arrow key');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => pasture)).toBe(2);
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });
});
