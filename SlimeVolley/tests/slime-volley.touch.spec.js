const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Slime Volley on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'SlimeVolley'); });

    test('fits the screen with move, jump and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press Space/)).toHaveCount(0);
    });

    test('move, jump and pause with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const x0 = await page.evaluate(() => player.x);
        await T.hold(page, T.control(page, 'ArrowRight'), 300);
        expect(await page.evaluate(() => player.x)).toBeGreaterThan(x0);
        await page.waitForTimeout(300);
        await T.tapControl(page, 'ArrowUp');
        await expect.poll(() => page.evaluate(() => player.y)).toBeLessThan(await page.evaluate(() => GROUND_Y));
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
    });

    // Nothing on the button bar may cover the court.
    async function layout(page) {
        return page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const hit = [...document.querySelectorAll('#tc-bar .tc-btn')]
                .map((b) => b.getBoundingClientRect())
                .filter((b) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top);
            return {
                w: c.width, top: c.top, bottom: c.bottom, covered: hit.length,
                iw: innerWidth, ih: innerHeight,
                sh: document.documentElement.scrollHeight,
                backing: canvas.width,
            };
        });
    }

    test('portrait: the court fills the width, clear of the buttons', async ({ page }) => {
        const r = await layout(page);
        expect(r.iw).toBe(390);                             // not zoomed out
        expect(r.w).toBeGreaterThan(r.iw * 0.9);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.backing).toBeGreaterThan(r.w * 1.9);       // sharp on a retina screen
    });

    test('landscape: the buttons sit beside the court', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(600);
        await T.expectFitsScreen(page);
        const r = await layout(page);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.w).toBeGreaterThan(380);
    });

    test('two thumbs: run and jump at the same time', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.touchDown(page, T.control(page, 'ArrowRight'), 1);
        await T.touchDown(page, T.control(page, 'ArrowUp'), 2);
        await expect.poll(() => page.evaluate(() => player.dir === 1 && player.y < GROUND_Y)).toBe(true);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
        expect(await page.evaluate(() => player.dir)).toBe(0);
    });

    test('tapping the court jumps', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.tapAt(page, page.locator('#canvas'), 0.3, 0.5);
        await expect.poll(() => page.evaluate(() => player.y < GROUND_Y)).toBe(true);
    });

    test('choosing a rival by touch', async ({ page }) => {
        await page.evaluate(() => { localStorage.setItem('slime-volley-unlocked', '3'); });
        await page.reload();
        await page.waitForTimeout(400);
        await page.locator('#btn-prev').tap();
        await expect(page.locator('#round')).toHaveText('3/12');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => level)).toBe(2);
    });

    test('no message mentions a key', async ({ page }) => {
        const seen = [];
        const look = async () => { await page.waitForTimeout(50); seen.push(await page.locator('.game').innerText()); };
        await look();
        await page.evaluate(() => { startGame(); togglePause(); }); await look();
        await page.evaluate(() => { togglePause(); endGame('p1'); }); await look();
        await page.evaluate(() => { startGame(); endGame('p2'); }); await look();
        expect(seen.join('\n')).not.toMatch(/press|space|arrow/i);
    });
});
