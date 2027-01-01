const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { SETTLE, start, finish } = require('./helpers');

const furrow = (page, n) => page.locator(`#furrows button[data-pit="${n - 1}"]`);

test.describe('Seedtime and Harvest on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Mancala');
        await page.evaluate(() => { autoStep = false; });
    });

    test('fits the screen and does not talk of keys or clicks', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/click|press|keys?\b/i);
    });

    test('a tap sows a furrow', async ({ page }) => {
        await start(page, 1, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
        await furrow(page, 3).tap();
        expect(await page.evaluate(() => journey.board.slice(0, 7))).toEqual([4, 4, 0, 5, 5, 5, 1]);
        await page.evaluate(() => settle());
        expect(await page.evaluate(() => aimed), 'no mark is left behind').toBe(-1);
    });

    test('hint, undo and menu work by touch', async ({ page }) => {
        await start(page);
        await page.locator('#btn-hint').tap();
        await expect(page.locator('#status')).toContainText(/furrow \d/);
        await page.locator('#btn-menu').tap();
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('upright or sideways, every furrow can take a finger and nothing overlaps', async ({ page }) => {
        await start(page);
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320], [810, 1080]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const boxes = await page.evaluate(() => [...document.querySelectorAll('#play button, #play .stat, #status')].map((e) => {
                const r = e.getBoundingClientRect();
                return { id: e.id || e.dataset.pit || e.textContent, l: r.left, t: r.top, r: r.right, b: r.bottom };
            }));
            const where = `${width}×${height}`;
            boxes.forEach((a, i) => {
                expect(Math.min(a.l, a.t, width - a.r + 1, height - a.b + 1), `${a.id} at ${where}`).toBeGreaterThanOrEqual(0);
                for (const c of boxes.slice(i + 1)) {
                    const apart = a.r <= c.l + 0.5 || c.r <= a.l + 0.5 || a.b <= c.t + 0.5 || c.b <= a.t + 0.5;
                    expect(apart, `${a.id} and ${c.id} at ${where}`).toBe(true);
                }
            });
            for (let n = 1; n <= 6; n++) {
                const b = await furrow(page, n).boundingBox();
                expect(Math.min(b.width, b.height), `furrow ${n} at ${where}`).toBeGreaterThanOrEqual(width >= 390 && height >= 340 ? 44 : 34);
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await start(page, 2, null, { score: 340, tries: 1 });
        await finish(page, 'lost');
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every button on the menu is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
