const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Turbo Racer on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TurboRacer'); });

    test('fits the screen with steering and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press Space/)).toHaveCount(0);
    });

    test('the road and the whole HUD are on screen at once', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            const hud = document.getElementById('hud').getBoundingClientRect();
            const bar = document.getElementById('tc-bar');
            return {
                top: hud.top, bottom: r.bottom, w: r.width,
                barTop: bar ? bar.getBoundingClientRect().top : window.innerHeight,
                h: window.innerHeight,
            };
        });
        expect(m.top).toBeGreaterThanOrEqual(-1);
        expect(m.bottom).toBeLessThanOrEqual(m.barTop + 1);
        expect(m.w).toBeGreaterThan(200);
    });

    test('steer and pause with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const x0 = await page.evaluate(() => player.x);
        await T.hold(page, T.control(page, 'ArrowLeft'), 300);
        expect(await page.evaluate(() => player.x)).toBeLessThan(x0);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
    });

    test('drag the road to steer', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { player.x = ROAD_LEFT; });
        // Fractions of the canvas box, so the drag is right whatever size
        // fitRoad() has settled the road at.
        await T.drag(page, page.locator('#canvas'), [0.3, 0.85], [0.9, 0.85], 10);
        expect(await page.evaluate(() => player.x)).toBeGreaterThan(
            await page.evaluate(() => ROAD_LEFT)
        );
    });

    test('the stage name and lives are readable', async ({ page }) => {
        await expect(page.locator('#stage')).toHaveText('1');
        await expect(page.locator('#lives')).toHaveText('3');
        await expect(page.locator('#stage-name')).not.toBeEmpty();
    });

    test('a hit costs one of three lives rather than ending the drive', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const out = await page.evaluate(() => {
            enemies.length = 0;
            enemies.push({ x: player.x, y: player.y, w: CAR_W, h: CAR_H, speed: 0, lane: 0 });
            step(16);
            return { lives, state };
        });
        expect(out).toEqual({ lives: 2, state: 'running' });
    });

    test('landscape still fits the screen', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(500);
        await T.expectFitsScreen(page);
        const visible = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            return r.width > 120 && r.height > 180;
        });
        expect(visible).toBe(true);
    });
});
