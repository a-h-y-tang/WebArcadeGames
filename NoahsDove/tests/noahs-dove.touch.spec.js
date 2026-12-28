const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe("Noah's Dove on a phone", () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'NoahsDove'); });

    test('fits the screen with a pause button', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(T.control(page, 'p')).toBeVisible();
        await expect(page.locator('body')).not.toContainText(/Space/);
    });

    test('tapping starts and flaps', async ({ page }) => {
        await T.tapAt(page, page.locator('#overlay'), 0.5, 0.3);
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.waitForTimeout(250);
        await T.tapAt(page, page.locator('#canvas'), 0.5, 0.5);
        expect(await page.evaluate(() => bird.vy)).toBeLessThan(0);
    });

    test('the dove flaps as the finger lands, not when it lifts', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { bird.vy = 5; });
        await T.touchDown(page, page.locator('#canvas'));
        const vy = await page.evaluate(() => bird.vy);
        await T.touchUp(page);
        expect(vy).toBeLessThan(0);
    });

    test('a tap beside the canvas also flaps, but the pause button only pauses', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { bird.vy = 5; });
        await T.tapAt(page, page.locator('h1'));
        expect(await page.evaluate(() => bird.vy)).toBeLessThan(0);
        await page.evaluate(() => { bird.vy = 0; });
        await T.tapControl(page, 'p');
        expect(await page.evaluate(() => ({ state, up: bird.vy < 0 }))).toEqual({ state: 'paused', up: false });
    });

    test('the sky fills most of the phone without scrolling', async ({ page }) => {
        const r = await page.evaluate(() => {
            const b = canvas.getBoundingClientRect();
            return { w: b.width / innerWidth, h: b.height / innerHeight,
                sh: document.documentElement.scrollHeight - innerHeight };
        });
        expect(r.w).toBeGreaterThan(0.8);
        expect(r.h).toBeGreaterThan(0.6);
        expect(r.sh).toBeLessThanOrEqual(2);
    });

    test('the picture is drawn at the phone\'s full resolution', async ({ page }) => {
        const r = await page.evaluate(() => canvas.width / canvas.getBoundingClientRect().width);
        expect(r).toBeGreaterThan(1.9);
    });

    test('a crash and the wait that follows never mention a key', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { enterStage(3); endGame(); });
        await expect(page.locator('#overlay')).not.toContainText(/Space|press/i);
        await page.locator('#btn-continue').tap();
        expect(await page.evaluate(() => stage)).toBe(3);
    });

    test('works on its side', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(700);
        await T.expectPhoneReady(page);
        const r = await page.evaluate(() => ({
            sh: document.documentElement.scrollHeight - innerHeight, viewW,
            h: canvas.getBoundingClientRect().height / innerHeight,
        }));
        expect(r.sh).toBeLessThanOrEqual(2);
        expect(r.h).toBeGreaterThan(0.45);
        expect(r.viewW).toBeGreaterThan(700);
    });
});
