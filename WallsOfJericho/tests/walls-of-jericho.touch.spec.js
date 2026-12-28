const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Walls of Jericho on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'WallsOfJericho'); });

    test('fits the screen with steering and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press Space|Space to launch/)).toHaveCount(0);
    });

    test('drag and the buttons move the paddle, and pause pauses', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await T.drag(page, page.locator('#canvas'), [0.5, 0.9], [0.15, 0.9]);
        const x1 = await page.evaluate(() => paddle.x);
        expect(x1).toBeLessThan(await page.evaluate(() => WIDTH / 3));
        await T.hold(page, T.control(page, 'ArrowRight'), 300);
        expect(await page.evaluate(() => paddle.x)).toBeGreaterThan(x1);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
    });

    // Nothing on the button bar may cover the field.
    const layout = (page) => page.evaluate(() => {
        const c = canvas.getBoundingClientRect();
        const hit = [...document.querySelectorAll('#tc-bar .tc-btn')]
            .map((b) => b.getBoundingClientRect())
            .filter((b) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top);
        return {
            w: c.width, top: c.top, bottom: c.bottom, covered: hit.length,
            iw: innerWidth, ih: innerHeight, sh: document.documentElement.scrollHeight, backing: canvas.width,
        };
    });

    test('portrait: the field fills the width, clear of the buttons', async ({ page }) => {
        const r = await layout(page);
        expect(r.iw).toBe(390);                         // not zoomed out
        expect(r.w).toBeGreaterThan(r.iw * 0.9);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.backing).toBeGreaterThan(r.w * 1.9);   // sharp on a retina screen
    });

    test('landscape: the buttons sit beside the field', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(600);
        await T.expectFitsScreen(page);
        const r = await layout(page);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.w).toBeGreaterThan(260);
    });

    test('a drag that slides off the field keeps steering', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.drag(page, page.locator('#canvas'), [0.5, 0.9], [0.95, 1.2]);
        expect(await page.evaluate(() => paddle.x)).toBeGreaterThan(370);
    });

    test('a tap on the field serves the waiting blast', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { nextLevel(); hold = 5000; });
        await T.tapAt(page, page.locator('#canvas'), 0.5, 0.5);
        expect(await page.evaluate(() => hold)).toBe(0);
    });

    test('choosing a circuit by touch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('jericho-reached', '4'));
        await page.reload();
        await page.waitForTimeout(400);
        await page.locator('#btn-prev').tap();
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('3');
    });

    test('no message mentions a key', async ({ page }) => {
        const seen = [];
        const look = async () => { await page.waitForTimeout(50); seen.push(await page.locator('#container').innerText()); };
        await look();
        await page.evaluate(() => { startGame(); pauseGame(); }); await look();
        await page.evaluate(() => { resumeGame(); endGame(); }); await look();
        await page.evaluate(() => { startGame(13); winGame(); }); await look();
        expect(seen.join('\n')).not.toMatch(/press|space|arrow|mouse/i);
    });

    test('the overlay text fits inside a small field', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('jericho-reached', '13'));
        await page.setViewportSize({ width: 750, height: 342 });
        await page.reload();
        await page.waitForTimeout(500);
        for (const act of ['', 'startGame(13); winGame()', 'startGame(12); endGame()']) {
            await page.evaluate(act);
            const o = await page.evaluate(() => [overlay.scrollHeight - overlay.clientHeight, overlay.scrollWidth - overlay.clientWidth]);
            expect(o[0]).toBeLessThanOrEqual(0);
            expect(o[1]).toBeLessThanOrEqual(0);
        }
    });
});
