const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Air Hockey on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'AirHockey'); });

    const layout = (page) => page.evaluate(() => {
        const c = canvas.getBoundingClientRect();
        return {
            w: c.width, h: c.height, top: c.top, left: c.left, right: c.right, bottom: c.bottom, backing: canvas.width,
            iw: innerWidth, ih: innerHeight, sh: document.documentElement.scrollHeight,
        };
    });

    test('portrait: the table fills the screen, sharp and with no button bar', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#tc-bar')).toHaveCount(0);
        const r = await layout(page);
        expect(r.iw).toBe(390);
        expect(r.w).toBeGreaterThan(r.iw * 0.85);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.backing).toBeGreaterThan(r.w * 1.9);
    });

    test('landscape: the table lies on its side and fills the height', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(500);
        await T.expectFitsScreen(page);
        const r = await layout(page);
        expect(r.w).toBeGreaterThan(r.h);
        expect(r.h).toBeGreaterThan(r.ih * 0.85);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        const p = await page.locator('#btn-pause').boundingBox();
        expect(p.x + p.width <= r.left || p.x >= r.right).toBe(true);
    });

    test('a finger drags the mallet by as much as it moves, without covering it', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        // Freeze the puck far away so only the finger moves the mallet.
        const from = await page.evaluate(() => { serveTimer = 99; return { x: player.x, y: player.y }; });
        const board = page.locator('#canvas');
        await T.drag(page, board, [0.7, 0.95], [0.45, 0.85]);
        await expect.poll(() => page.evaluate(() => player.x)).toBeLessThan(from.x - 90);
        const p = await page.evaluate(() => ({ x: player.x, y: player.y, k: viewScale, w: boardWrap.clientWidth, h: boardWrap.clientHeight }));
        expect(p.x - from.x).toBeCloseTo(-0.25 * p.w / p.k, -1);
        expect(p.y - from.y).toBeCloseTo(-0.1 * p.h / p.k, -1);
    });

    test('a second finger does not snatch the mallet', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { serveTimer = 99; });
        await T.touchDown(page, page.locator('#canvas'), 1);
        await page.waitForTimeout(80);
        const a = await page.evaluate(() => player.x);
        await T.touchDown(page, page.locator('#score-player'), 2);
        await page.waitForTimeout(80);
        expect(await page.evaluate(() => player.x)).toBeCloseTo(a, 0);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
    });

    test('pausing and choosing a table by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-pause').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await page.evaluate(() => { localStorage.setItem('airhockey-unlocked', '3'); });
        await page.reload();
        await page.waitForTimeout(400);
        await page.locator('#btn-prev').tap();
        await expect(page.locator('#table-no')).toHaveText('3/12');
        for (const id of ['#btn-prev', '#btn-next', '#btn-pause', '#btn-start']) {
            const b = await page.locator(id).boundingBox();
            expect(Math.min(b.width, b.height), id).toBeGreaterThanOrEqual(40);
        }
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => level)).toBe(2);
    });

    test('no message mentions a key', async ({ page }) => {
        const seen = [];
        const look = async () => { await page.waitForTimeout(50); seen.push(await page.locator('.game').innerText()); };
        await look();
        await page.evaluate(() => { startGame(); pauseGame(); }); await look();
        await page.evaluate(() => { resumeGame(); endGame('player'); }); await look();
        await page.evaluate(() => { startGame(); endGame('cpu'); }); await look();
        expect(seen.join('\n')).not.toMatch(/press|space|arrow|mouse|←/i);
    });
});
