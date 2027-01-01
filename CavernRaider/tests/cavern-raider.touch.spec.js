const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe("Hezekiah's Tunnel on a phone", () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'CavernRaider'); });

    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    };
    // Keeps the flight safe while a test works the buttons.
    const calm = (page) => page.evaluate(() => { crash = () => {}; });

    const layout = (page) => page.evaluate(() => {
        const c = canvas.getBoundingClientRect();
        const covered = [...document.querySelectorAll('#tc-bar .tc-btn')].map((b) => b.getBoundingClientRect())
            .filter((b) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top).length;
        return { w: c.width, top: c.top, bottom: c.bottom, covered, iw: innerWidth, ih: innerHeight,
            sh: document.documentElement.scrollHeight, backing: canvas.width, spill: overlay.scrollHeight - overlay.clientHeight };
    });

    test('fits the screen with a d-pad, beam, spark and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'x', 'p']) await expect(T.control(page, k)).toBeVisible();
    });

    test('the beam starts, the pad flies and the spark drops', async ({ page }) => {
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const y0 = await page.evaluate(() => ship.y);
        await T.hold(page, T.control(page, 'ArrowUp'), 300);
        expect(await page.evaluate(() => ship.y)).toBeLessThan(y0);
        await T.tapControl(page, 'x');
        await expect.poll(() => page.evaluate(() => bombs.length)).toBeGreaterThan(0);
    });

    test('holding the beam button keeps shining', async ({ page }) => {
        await start(page);
        await calm(page);
        await page.evaluate(() => { window.shots = 0; const push = bullets.push.bind(bullets); bullets.push = (b) => { window.shots++; return push(b); }; });
        await T.hold(page, T.control(page, ' '), 900);
        expect(await page.evaluate(() => window.shots)).toBeGreaterThanOrEqual(3);
    });

    test('a finger on the board leads the dove', async ({ page }) => {
        await start(page);
        await calm(page);
        const y0 = await page.evaluate(() => ship.y);
        await T.drag(page, page.locator('#canvas'), [0.4, 0.5], [0.4, 0.85], 14);
        expect(await page.evaluate(() => ship.y)).toBeGreaterThan(y0 + 10);
    });

    test('portrait: the board fills the width, clear of the buttons', async ({ page }) => {
        const r = await layout(page);
        expect(r.w).toBeGreaterThan(r.iw * 0.93);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.spill).toBeLessThanOrEqual(0);
        expect(r.backing).toBeGreaterThan(r.w * 1.9);
    });

    test('landscape: the buttons sit beside the board', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(600);
        await T.expectFitsScreen(page);
        const r = await layout(page);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.spill).toBeLessThanOrEqual(0);
        expect(r.w).toBeGreaterThan(400);
    });

    test('no instruction names a key a phone does not have', async ({ page }) => {
        const seen = () => page.evaluate(() => document.querySelector('.game').innerText);
        const keys = /\b(Space|Press|Esc|W A S D|arrow keys)\b/;
        expect(await seen()).not.toMatch(keys);
        await start(page);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect.poll(seen).not.toMatch(keys);
        await page.evaluate(() => { togglePause(); lives = 1; crash(); });
        await expect.poll(seen).not.toMatch(keys);
    });
});
