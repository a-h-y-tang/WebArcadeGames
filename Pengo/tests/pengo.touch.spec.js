const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const start = (page) => page.locator('#btn-start').tap();
const openField = (page) => page.evaluate(() => {
    calm = 1e9;
    grid = grid.map(row => row.map(() => EMPTY));
    player.r = 6; player.c = 6;
});
const at = (page) => page.evaluate(() => [player.r, player.c]);

test.describe('Benaiah\'s Snowy Day on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Pengo'); });

    test('fits the screen with a d-pad and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/WASD|press [PR]\b/i).filter({ visible: true })).toHaveCount(0);
    });

    test('arrows and swipes move Benaiah', async ({ page }) => {
        await start(page);
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await openField(page);
        await T.tapControl(page, 'ArrowUp');
        expect(await at(page)).toEqual([5, 6]);
        await T.swipe(page, page.locator('#canvas'), 'left');
        const [r, c] = await at(page);
        expect(r).toBe(5);
        expect(c).toBeLessThan(6);
    });

    test('holding a button, or a swipe, walks on until the finger lifts', async ({ page }) => {
        await start(page);
        await openField(page);
        await T.hold(page, T.control(page, 'ArrowRight'), 900);
        const c = (await at(page))[1];
        expect(c).toBeGreaterThan(7);
        await page.waitForTimeout(300);
        expect((await at(page))[1]).toBe(c);
    });

    test('pause pauses and resumes', async ({ page }) => {
        await start(page);
        await T.tapControl(page, 'p');
        expect(await page.evaluate(() => state)).toBe('paused');
        await T.tapControl(page, 'p');
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    for (const [name, size] of [['upright', null], ['sideways', { width: 844, height: 390 }], ['small phone', { width: 320, height: 568 }], ['small phone sideways', { width: 568, height: 320 }]]) {
        test(`${name}: the buttons never cover the pit or the numbers`, async ({ page }) => {
            if (size) await page.setViewportSize(size);
            await page.waitForTimeout(500);
            await T.expectFitsScreen(page);
            const r = await page.evaluate(() => {
                const box = (e) => e.getBoundingClientRect();
                const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
                const things = [canvas, ...document.querySelectorAll('#hud .stat')].map(box);
                const btns = [...document.querySelectorAll('#tc-bar .tc-btn')].map(box);
                const o = box(overlay);
                return {
                    covered: things.some((t) => btns.some((b) => hit(t, b))),
                    overlap: things.some((a, i) => things.some((b, j) => i < j && hit(a, b))),
                    off: things.concat(btns).some((t) => t.left < 0 || t.top < 0 || t.right > innerWidth + 1 || t.bottom > innerHeight + 1),
                    spill: [...overlay.children].some((e) => box(e).height && (box(e).top < o.top - 1 || box(e).bottom > o.bottom + 1)),
                    cell: box(canvas).width / 13,
                };
            });
            expect(r).toMatchObject({ covered: false, overlap: false, off: false, spill: false });
            expect(r.cell).toBeGreaterThan(size && size.width === 568 ? 15 : 20);
        });
    }
});
