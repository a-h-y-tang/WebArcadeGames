const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Manna Catch on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'MannaCatch'); });

    test('fits the screen with move and pause buttons and touch help', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.locator('.help .tc-hint')).toBeVisible();
        await expect(page.getByText(/mouse/)).toBeHidden();
    });

    test('drag a finger or use the buttons to move the baskets', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await T.drag(page, page.locator('#canvas'), [0.5, 0.8], [0.15, 0.8]);
        const x1 = await page.evaluate(() => player.x);
        expect(x1).toBeLessThan(200);
        await T.hold(page, T.control(page, 'ArrowRight'), 300);
        expect(await page.evaluate(() => player.x)).toBeGreaterThan(x1);
    });

    async function layout(page) {
        return page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const covered = [...document.querySelectorAll('#tc-bar .tc-btn')]
                .map((b) => b.getBoundingClientRect())
                .filter((b) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top).length;
            return {
                w: c.width, top: c.top, bottom: c.bottom, covered, backing: canvas.width,
                iw: innerWidth, ih: innerHeight, sh: document.documentElement.scrollHeight,
            };
        });
    }

    test('portrait: the board fills the width, sharp and clear of the buttons', async ({ page }) => {
        const r = await layout(page);
        expect(r.iw).toBe(390);                             // not zoomed out
        expect(r.w).toBeGreaterThan(r.iw * 0.9);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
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
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.w).toBeGreaterThan(380);
        // The heading stays inside the panel, even with long numbers in it.
        const spill = await page.evaluate(() => {
            startGame(12); score = 1234; best = 1234; caughtThisWave = 12; updateHud();
            const g = gameEl.getBoundingClientRect(), s = document.querySelector('.stats').getBoundingClientRect();
            return Math.max(g.left - s.left, s.right - g.right);
        });
        expect(spill).toBeLessThanOrEqual(0);
    });

    test('dragging below the board steers, so the finger hides nothing', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const from = await page.evaluate(() => (canvas.getBoundingClientRect().bottom + 25) / innerHeight);
        await T.drag(page, page.locator('html'), [0.5, from], [0.2, from + 0.02]);
        expect(await page.evaluate(() => player.x)).toBeLessThan(150);
        expect(await page.evaluate(() => scrollY)).toBe(0);
    });

    test('choosing a morning and going on to the next by touch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('manna-catch-day', '4'));
        await page.reload();
        await page.waitForTimeout(400);
        await page.locator('#btn-prev').tap();
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => wave)).toBe(3);
        await page.evaluate(() => { caughtThisWave = 9; spawnBomb({ x: player.x, y: CATCH_Y }); step(0.01); });
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => [state, wave])).toEqual(['running', 4]);
    });

    test('every card fits inside the board and names no key', async ({ page }) => {
        const look = async () => {
            await page.waitForTimeout(50);
            expect(await page.locator('.game').innerText()).not.toMatch(/press|space|arrow|mouse/i);
            const m = await page.evaluate(() => {
                const o = document.getElementById('overlay').getBoundingClientRect();
                const kids = [...document.getElementById('overlay').children].filter((k) => k.offsetHeight)
                    .map((k) => k.getBoundingClientRect());
                return kids.every((k) => k.top >= o.top && k.bottom <= o.bottom && k.left >= o.left && k.right <= o.right);
            });
            expect(m).toBe(true);
        };
        const cards = async () => {
            await page.evaluate(() => { startGame(); togglePause(); }); await look();
            await page.evaluate(() => { togglePause(); endGame(); }); await look();
            for (let d = 1; d <= 12; d++) {
                await page.evaluate((n) => { startGame(n); completeWave(); }, d); await look();
            }
        };
        await look();
        await cards();
        await page.setViewportSize({ width: 667, height: 320 });
        await page.waitForTimeout(500);
        await cards();
    });
});
