const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('RallyChase on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'RallyChase'); });

    test('fits the screen with a d-pad, dust and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'p']) await expect(T.control(page, k)).toBeVisible();
    });

    test('the dust button starts, arrows and swipes steer, dust raises a cloud', async ({ page }) => {
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const d0 = await page.evaluate(() => JSON.stringify(car.want));
        for (const k of ['ArrowDown', 'ArrowLeft']) await T.tapControl(page, k);
        const d1 = await page.evaluate(() => JSON.stringify(car.want));
        await T.swipe(page, page.locator('#canvas'), 'up');
        const d2 = await page.evaluate(() => JSON.stringify(car.want));
        expect(new Set([d0, d1, d2]).size).toBeGreaterThan(1);
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => smokes.length)).toBeGreaterThan(0);
    });

    async function layout(page) {
        return page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const hit = [...document.querySelectorAll('#tc-bar .tc-btn')]
                .map((b) => b.getBoundingClientRect())
                .filter((b) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top);
            const view = VIEW_W / CANVAS_W * c.width;
            return { w: c.width, view, top: c.top, bottom: c.bottom, covered: hit.length, iw: innerWidth, ih: innerHeight,
                sh: document.documentElement.scrollHeight, backing: canvas.width };
        });
    }

    test('portrait: the road fills the width, clear of the buttons', async ({ page }) => {
        const r = await layout(page);
        expect(r.iw).toBe(390);                         // not zoomed out
        expect(r.view).toBeGreaterThan(r.iw * 0.85);    // it was 78% of a shrunken page before
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.backing).toBeGreaterThan(r.w * 1.9);   // sharp on a retina screen
    });

    test('landscape: the buttons sit either side of the board', async ({ page }) => {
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

    test('a swipe steers before the finger is lifted', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const box = await page.locator('#canvas').boundingBox();
        const s = await page.context().newCDPSession(page);
        const pt = (dx) => [{ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2, id: 5 }];
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0) });
        for (const dx of [-15, -30, -45]) await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(dx) });
        await expect.poll(() => page.evaluate(() => car.want.x)).toBe(-1);
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    });

    test('choosing a tribe, pausing and resuming by touch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('rallychase-unlocked', '3'));
        await page.reload();
        await page.waitForTimeout(400);
        await page.locator('#btn-prev').tap();
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => level)).toBe(2);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('no message mentions a key', async ({ page }) => {
        const seen = [];
        const look = async () => { await page.waitForTimeout(50); seen.push(await page.locator('.game').innerText()); };
        await look();
        await page.evaluate(() => { startGame(); togglePause(); }); await look();
        await page.evaluate(() => { togglePause(); gameOver(); }); await look();
        await page.evaluate(() => { startGame(); winJourney(); }); await look();
        expect(seen.join('\n')).not.toMatch(/press|space|arrow/i);
    });
});
