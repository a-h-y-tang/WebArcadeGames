const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Dino Run on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'DinoRun'); });

    test('fits the screen with jump and duck buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of [' ', 'ArrowDown', 'p']) await expect(T.control(page, k)).toBeVisible();
    });

    test('tapping the desert jumps; holding duck ducks', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await T.tapAt(page, page.locator('#canvas'), 0.6, 0.5);
        await expect.poll(() => page.evaluate(() => dino.onGround)).toBe(false);
        await expect.poll(() => page.evaluate(() => dino.onGround)).toBe(true);
        await T.touchDown(page, T.control(page, 'ArrowDown'));
        await expect.poll(() => page.evaluate(() => dino.ducking)).toBe(true);
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => dino.ducking)).toBe(false);
    });

    test('the game fills the width and nothing needs scrolling', async ({ page }) => {
        const r = await page.evaluate(() => ({
            w: canvas.getBoundingClientRect().width, inner: innerWidth, innerH: innerHeight,
            scrollH: document.documentElement.scrollHeight,
            bottom: document.querySelector('.game').getBoundingClientRect().bottom,
            bar: document.getElementById('tc-bar').getBoundingClientRect().top,
            backing: canvas.width, dpr: devicePixelRatio,
        }));
        expect(r.inner).toBe(390); // the page itself is not zoomed out
        expect(r.w).toBeGreaterThan(r.inner * 0.9);
        expect(r.scrollH).toBeLessThanOrEqual(r.innerH);
        expect(r.bottom).toBeLessThanOrEqual(r.bar + 1);
        expect(r.backing).toBeCloseTo(r.w * r.dpr, -1); // sharp on a high-density screen
    });

    test('says nothing about keys that a phone does not have', async ({ page }) => {
        const check = () => expect(page.locator('body')).not.toContainText(/press|space\b/i, { useInnerText: true });
        await check();
        await page.locator('#btn-start').tap();
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await check();
        await page.evaluate(() => endGame());
        await check();
    });

    test('tapping a paused game resumes it', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await T.tapAt(page, page.locator('#canvas'), 0.05, 0.1);
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('a stage can be picked by touch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('dino-stage', '4'));
        await page.reload();
        await page.waitForTimeout(350);
        await page.locator('#btn-prev').tap();
        await expect(page.locator('#pick-name')).toContainText('4');
        expect(await page.evaluate(() => state)).toBe('idle');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#stage')).toHaveText('4/12');
    });

    test('turning the phone sideways refits the game', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(500);
        await T.expectPhoneReady(page);
        const r = await page.evaluate(() => ({
            w: canvas.getBoundingClientRect().width, h: innerHeight,
            scrollH: document.documentElement.scrollHeight,
            bottom: canvas.getBoundingClientRect().bottom,
            bar: document.getElementById('tc-bar').getBoundingClientRect().top,
            over: overlay.scrollHeight - overlay.clientHeight,
        }));
        expect(r.w).toBeGreaterThan(450);
        expect(r.scrollH).toBeLessThanOrEqual(r.h);
        expect(r.bottom).toBeLessThanOrEqual(r.bar + 1);
        expect(r.over).toBeLessThanOrEqual(0);
    });
});
