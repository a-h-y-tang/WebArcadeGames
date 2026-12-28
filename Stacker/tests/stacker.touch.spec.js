const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Stacker on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Stacker'); });

    test('fits the screen with a pause button', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(T.control(page, 'p')).toBeVisible();
        await expect(page.getByText(/press Space/i)).toHaveCount(0);
    });

    test('the tower is drawn large enough to play', async ({ page }) => {
        const r = await page.evaluate(() => ({
            width: document.querySelector('#canvas').getBoundingClientRect().width,
            inner: window.innerWidth,
        }));
        // The tower should take most of the width it is given, not a thin strip.
        expect(r.width).toBeGreaterThan(r.inner * 0.6);
    });

    test('the canvas backing store matches its laid-out size', async ({ page }) => {
        const r = await page.evaluate(() => {
            const c = document.querySelector('#canvas');
            return { attr: c.width, css: Math.round(c.getBoundingClientRect().width) };
        });
        expect(Math.abs(r.attr - r.css)).toBeLessThanOrEqual(2);
    });

    test('the whole game fits without scrolling down', async ({ page }) => {
        const r = await page.evaluate(() => ({
            scrollH: document.documentElement.scrollHeight,
            inner: window.innerHeight,
        }));
        expect(r.scrollH).toBeLessThanOrEqual(r.inner + 2);
    });

    test('the HUD shows lives and the storey', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect(page.locator('#lives')).toContainText('3');
        await expect(page.locator('#stage')).toHaveText('1');
        await expect(page.locator('#stage-name')).not.toBeEmpty();
    });

    test('tapping the tower drops the block, and pause pauses', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const n = await page.evaluate(() => tower.length);
        await T.tapAt(page, page.locator('#canvas'));
        await expect
            .poll(() => page.evaluate((n0) => tower.length > n0 || lives < 3, n))
            .toBe(true);
        if (await page.evaluate(() => state) === 'running') {
            await T.tapControl(page, 'p');
            await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        }
    });

    test('a tap anywhere on the tower drops, wherever it lands', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { lives = 99; });
        const before = await page.evaluate(() => score);
        for (const [fx, fy] of [[0.1, 0.1], [0.9, 0.9], [0.5, 0.5]]) {
            await T.tapAt(page, page.locator('#canvas'), fx, fy);
            await page.waitForTimeout(60);
        }
        const after = await page.evaluate(() => score);
        expect(after).toBeGreaterThan(before);
    });

    test('a missed drop costs a life instead of ending the run', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const r = await page.evaluate(() => {
            state = 'paused';
            lives = 3;
            tower = [{ x: 0, w: 100 }];
            active = { x: 380, w: 100, vx: 0 };
            drop();
            return { lives, state };
        });
        expect(r.lives).toBe(2);
        expect(r.state).not.toBe('over');
    });

    test('the game survives a rotation to landscape', async ({ page }) => {
        const errors = page.__gameErrors || [];
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(500);
        await T.expectFitsScreen(page);
        const r = await page.evaluate(() => ({ w: canvas.width, h: canvas.height }));
        expect(r.w).toBeGreaterThan(0);
        expect(r.h).toBeGreaterThan(0);
        expect(errors).toEqual([]);
    });
});
