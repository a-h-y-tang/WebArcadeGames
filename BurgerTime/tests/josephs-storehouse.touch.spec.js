const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe("Joseph's Storehouse on a phone", () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'BurgerTime'); });

    test('fits the screen with a d-pad, chaff and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'p']) await expect(T.control(page, k)).toBeVisible();
    });

    test('Start starts, the pad walks and Chaff tosses', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const x0 = await page.evaluate(() => steward.x);
        await T.hold(page, T.control(page, 'ArrowLeft'), 300);
        expect(await page.evaluate(() => steward.x)).toBeLessThan(x0);
        await T.tapControl(page, ' ');
        expect(await page.evaluate(() => chaff)).toBe(4);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
    });

    async function layout(page) {
        return page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const hit = [...document.querySelectorAll('#tc-bar .tc-btn')]
                .map((b) => b.getBoundingClientRect())
                .filter((b) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top);
            return {
                w: c.width, h: c.height, top: c.top, bottom: c.bottom, covered: hit.length,
                iw: innerWidth, ih: innerHeight, sh: document.documentElement.scrollHeight, backing: canvas.width,
            };
        });
    }

    test('upright: the board fills the width, clear of the buttons', async ({ page }) => {
        const r = await layout(page);
        expect(r.iw).toBe(390); // not zoomed out
        expect(r.w).toBeGreaterThan(r.iw * 0.9);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.backing).toBeGreaterThan(r.w * 1.9); // sharp on a retina screen
    });

    test('sideways: the buttons sit beside the board', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(600);
        await T.expectFitsScreen(page);
        const r = await layout(page);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.h).toBeGreaterThan(250);
    });

    test('two thumbs: walk and toss chaff at once', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.touchDown(page, T.control(page, 'ArrowRight'), 1);
        await T.touchDown(page, T.control(page, ' '), 2);
        await expect.poll(() => page.evaluate(() => steward.dir.x === 1 && chaff === 4)).toBe(true);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
        expect(await page.evaluate(() => steward.dir.x)).toBe(0);
    });

    test('choosing a year by touch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('josephs-storehouse-unlocked', '4'));
        await page.reload();
        await page.waitForTimeout(400);
        await page.locator('#btn-prev').tap();
        await expect(page.locator('#pick-name')).toContainText('Year 3');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => level)).toBe(3);
    });

    test('no message mentions a key', async ({ page }) => {
        const seen = [];
        const look = async () => { await page.waitForTimeout(50); seen.push(await page.locator('.game').innerText()); };
        await look();
        await page.evaluate(() => { startGame(); togglePause(); }); await look();
        await page.evaluate(() => { togglePause(); gameOver(); }); await look();
        await page.evaluate(() => { startGame(14); storeEverythingForTest(); for (let i = 0; i < 200; i++) step(1 / 60); }); await look();
        expect(seen.join('\n')).not.toMatch(/press|space|enter|arrow/i);
    });
});
