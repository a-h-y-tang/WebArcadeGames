const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Count the Cost on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Stacker'); });

    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => screen)).toBe('playing');
        await page.evaluate(() => { autoSlide = false; });
    };
    const aim = (page) => page.evaluate(() => { run.active.x = run.tower.at(-1).x; });

    test('fits the screen and speaks of taps, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#overlay-sub')).toContainText('Tap');
        await expect(page.getByText(/\b(press|space|key)\b/i).locator('visible=true')).toHaveCount(0);
    });

    test('a tap anywhere on the board drops exactly one block', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => run.tower.length)).toBe(1);
        let n = 1;
        for (const [x, y] of [[0.05, 0.05], [0.95, 0.95], [0.5, 0.5]]) {
            await aim(page);
            await T.tapAt(page, page.locator('#canvas'), x, y);
            expect(await page.evaluate(() => run.tower.length)).toBe(++n);
        }
    });

    test('the pause button pauses without dropping, and Resume goes on', async ({ page }) => {
        await start(page);
        await page.locator('#btn-pause').tap();
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => [run.tower.length, run.lives])).toEqual([1, 3]);
    });

    test('board and header fit upright and sideways', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { startRun(11); run.score = 3340; updateHud(); }); // the widest figures
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 667, height: 331 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const at = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y + board.height, at).toBeLessThanOrEqual(size.height + 0.5);
            expect(board.width, at).toBeGreaterThan(size.width * 0.9);
            expect(board.height, at).toBeGreaterThan(size.height * 0.75);
            const hud = await page.locator('.hud').evaluate((el) => [el.scrollWidth, el.clientWidth]);
            expect(hud[0], at).toBeLessThanOrEqual(hud[1]);
            const last = await page.locator('#courses').boundingBox();
            const pause = await page.locator('#btn-pause').boundingBox();
            expect(last.x + last.width, at).toBeLessThan(pause.x);
        }
    });

    test('sign a top five score by touch and find it from the menu', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { run.score = 1234; run.lives = 1; run.tower.at(-1).x = 0; run.active.x = 280; });
        await T.tapAt(page, page.locator('#canvas'));
        await page.waitForFunction(() => !settling());
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
