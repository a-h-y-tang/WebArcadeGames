const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Page position of a point in board coordinates (CSS pixels inside the canvas). */
async function onPage(page, p) {
    const box = await page.locator('#canvas').boundingBox();
    return { x: box.x + p.x, y: box.y + p.y };
}
const mid = async (page, key) => onPage(page, await page.evaluate((k) => edgeMidpoint(k), key));
const dot = async (page, r, c) => onPage(page, await page.evaluate(([a, b]) => dotPoint(a, b), [r, c]));

async function tapEdge(page, key) {
    const p = await mid(page, key);
    await page.touchscreen.tap(p.x, p.y);
}

async function touch(page, type, points) {
    page.__touch = page.__touch || await page.context().newCDPSession(page);
    await page.__touch.send('Input.dispatchTouchEvent', { type, touchPoints: points });
}

async function start(page, i = 0) {
    await page.locator('#btn-start').tap();
    await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    if (i) {
        await page.locator('.level-btn').nth(i).tap();
        await expect.poll(() => page.evaluate(() => level)).toBe(i);
    }
    await page.waitForTimeout(80);
}

for (const [name, viewport] of [['upright', null], ['sideways', { width: 750, height: 342 }]]) {
    test.describe(`Slitherlink on a phone, ${name}`, () => {
        test.beforeEach(async ({ page }) => {
            if (viewport) await page.setViewportSize(viewport);
            await T.openGame(page, 'Slitherlink');
        });

        test('fits the screen, buttons and all, with no scrolling', async ({ page }) => {
            await start(page, 11);
            await T.expectPhoneReady(page);
            const m = await page.evaluate(() => ({
                over: document.documentElement.scrollHeight - window.innerHeight,
                low: Math.max(...[...document.querySelectorAll('#toolbar button, #canvas')].map((e) => e.getBoundingClientRect().bottom)),
                small: Math.min(...[...document.querySelectorAll('#toolbar button, .level-btn')].map((e) => e.getBoundingClientRect().height)),
                h: window.innerHeight,
                sharp: canvas.width / canvas.clientWidth,
            }));
            expect(m.over).toBeLessThanOrEqual(0);
            expect(m.low).toBeLessThanOrEqual(m.h);
            expect(m.small).toBeGreaterThanOrEqual(28);
            expect(m.sharp).toBeGreaterThan(1.9);
            await expect(page.getByText(/right-click/i).filter({ visible: true })).toHaveCount(0);
        });

        test('tapping an edge cycles line, blocked and clear', async ({ page }) => {
            await start(page);
            for (const want of [1, 2, 0]) {
                await tapEdge(page, 'H:0:0');
                await expect.poll(() => page.evaluate(() => edgeState('H:0:0'))).toBe(want);
            }
        });

        test('taps land on the right edge of the biggest board', async ({ page }) => {
            await start(page, 11);
            for (const k of ['H:10:9', 'V:9:10', 'H:5:4', 'V:0:3']) {
                await tapEdge(page, k);
                await expect.poll(() => page.evaluate((e) => edgeState(e), k)).toBe(1);
            }
            await expect(page.locator('#moves')).toHaveText('4');
        });

        test('holding an edge marks it blocked, once', async ({ page }) => {
            await start(page);
            const p = await mid(page, 'V:0:0');
            await touch(page, 'touchStart', [{ ...p, id: 1 }]);
            await page.waitForTimeout(650);
            await touch(page, 'touchEnd', []);
            await page.waitForTimeout(80);
            expect(await page.evaluate(() => [edgeState('V:0:0'), moves])).toEqual([2, 1]);
        });

        test('sliding a finger along the dots draws the loop', async ({ page }) => {
            await start(page);
            const pts = [await dot(page, 0, 0), await dot(page, 0, 2), await dot(page, 1, 2)];
            await touch(page, 'touchStart', [{ ...pts[0], id: 1 }]);
            for (let i = 1; i < pts.length; i++) {
                for (let f = 1; f <= 6; f++) {
                    await touch(page, 'touchMove', [{
                        x: pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * f) / 6,
                        y: pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * f) / 6, id: 1,
                    }]);
                }
            }
            await touch(page, 'touchEnd', []);
            await expect.poll(() => page.evaluate(() => allEdgeKeys().filter((k) => edgeState(k) === 1)))
                .toEqual(['H:0:0', 'H:0:1', 'V:0:2']);
        });

        test('a second finger does not mark a second time', async ({ page }) => {
            await start(page);
            const a = await mid(page, 'H:0:0');
            const b = await mid(page, 'H:4:3');
            await touch(page, 'touchStart', [{ ...a, id: 1 }]);
            await touch(page, 'touchStart', [{ ...a, id: 1 }, { ...b, id: 2 }]);
            await touch(page, 'touchEnd', [{ ...a, id: 1 }]);
            await touch(page, 'touchEnd', []);
            await page.waitForTimeout(80);
            expect(await page.evaluate(() => [edgeState('H:0:0'), edgeState('H:4:3'), moves])).toEqual([1, 0, 1]);
        });

        test('undo, hint, restart and next all work by touch', async ({ page }) => {
            await start(page);
            await page.locator('#btn-hint').tap();
            await expect(page.locator('#moves')).toHaveText('1');
            await page.locator('#btn-undo').tap();
            expect(await page.evaluate(() => allEdgeKeys().every((k) => edgeState(k) === 0))).toBe(true);
            await tapEdge(page, 'H:0:0');
            await page.locator('#btn-restart').tap();
            await expect(page.locator('#moves')).toHaveText('0');
            await page.locator('#btn-next').tap();
            await expect.poll(() => page.evaluate(() => level)).toBe(1);
        });

        test('a level can be won entirely by tapping', async ({ page }) => {
            await start(page);
            for (const k of await page.evaluate(() => LEVELS[0].solution)) await tapEdge(page, k);
            await expect(page.locator('#overlay-title')).toHaveText(/solved/i);
            await page.locator('#btn-start').tap();
            await expect.poll(() => page.evaluate(() => [state, level].join())).toBe('playing,1');
        });
    });
}
