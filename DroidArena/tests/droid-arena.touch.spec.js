const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Sets the fingers on the screen: a list of [id, xFraction, yFraction]. */
async function fingers(page, type, list) {
    page.__c = page.__c || await page.context().newCDPSession(page);
    const s = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    await page.__c.send('Input.dispatchTouchEvent', {
        type, touchPoints: list.map(([id, x, y]) => ({ id, x: x * s.w, y: y * s.h })),
    });
}

const start = async (page) => {
    await page.locator('#btn-start').tap();
    await expect.poll(() => page.evaluate(() => state)).toBe('running');
    await page.evaluate(() => { introTimer = 0; player.invuln = 1e9; });
};

for (const [name, size] of [['upright', null], ['sideways', { width: 750, height: 342 }]]) {
    test.describe(`The Lion and the Bear on a phone held ${name}`, () => {
        test.beforeEach(async ({ page }) => {
            if (size) await page.setViewportSize(size);
            await T.openGame(page, 'DroidArena');
        });

        test('fits the screen, with both sticks clear of the field', async ({ page }) => {
            await T.expectPhoneReady(page);
            const m = await page.evaluate(() => {
                const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
                return { c: box('#canvas'), a: box('#stick-move'), b: box('#stick-aim'), w: innerWidth, h: innerHeight, sh: document.documentElement.scrollHeight };
            });
            expect(m.sh).toBeLessThanOrEqual(m.h + 1);
            for (const s of [m.a, m.b]) {
                expect(s[0]).toBeGreaterThanOrEqual(0);
                expect(s[2]).toBeLessThanOrEqual(m.w);
                expect(s[3]).toBeLessThanOrEqual(m.h);
                expect(s[1] >= m.c[3] || s[2] <= m.c[0] || s[0] >= m.c[2]).toBe(true);
            }
            const wide = size ? (m.c[3] - m.c[1]) / m.h : (m.c[2] - m.c[0]) / m.w;
            expect(wide).toBeGreaterThan(size ? 0.8 : 0.92);
        });

        test('one thumb moves while the other slings, in any direction', async ({ page }) => {
            await start(page);
            const x0 = await page.evaluate(() => player.x);
            await fingers(page, 'touchStart', [[1, 0.15, 0.8]]);
            await fingers(page, 'touchStart', [[1, 0.15, 0.8], [2, 0.85, 0.8]]);
            await fingers(page, 'touchMove', [[1, 0.05, 0.8], [2, 0.92, 0.75]]);
            await expect.poll(() => page.evaluate(() => stones.length)).toBeGreaterThan(0);
            await page.waitForTimeout(200);
            const r = await page.evaluate(() => ({ x: player.x, ax: player.aimX, ay: player.aimY }));
            expect(r.x).toBeLessThan(x0);
            expect(r.ax).toBeGreaterThan(0.1);
            expect(r.ay).toBeLessThan(-0.1);
            // Lifting one thumb leaves the other working.
            await fingers(page, 'touchEnd', [[2, 0.92, 0.75]]);
            await expect.poll(() => page.evaluate(() => [move.x < 0, aim.x].join())).toBe('true,0');
            await fingers(page, 'touchEnd', []);
            await expect.poll(() => page.evaluate(() => [move.x, move.y].join())).toBe('0,0');
        });

        test('pausing by touch lets go of the sticks', async ({ page }) => {
            await start(page);
            await fingers(page, 'touchStart', [[1, 0.15, 0.8]]);
            await fingers(page, 'touchMove', [[1, 0.05, 0.8]]);
            await expect.poll(() => page.evaluate(() => move.x)).toBeLessThan(0);
            await page.evaluate(() => togglePause());
            expect(await page.evaluate(() => move.x)).toBe(0);
            await fingers(page, 'touchEnd', []);
            await page.locator('#btn-start').tap();
            await page.locator('#btn-pause').tap();
            expect(await page.evaluate(() => state)).toBe('paused');
        });
    });
}

test('no keyboard wording on a phone', async ({ page }) => {
    await T.openGame(page, 'DroidArena');
    const words = () => page.evaluate(() => document.body.innerText);
    expect(await words()).not.toMatch(/Press|Space|WASD|arrow/i);
    await page.locator('#btn-start').tap();
    await page.locator('#btn-pause').tap();
    expect(await words()).not.toMatch(/Press|\bP\b/);
});
