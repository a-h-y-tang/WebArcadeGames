// The game on a phone, by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Shield of Faith on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'ShieldOfFaith'); });

    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => screen)).toBe('playing');
        await page.evaluate(() => { run.wait = 1e9; }); // no darts while things are tried
    };

    test('fits the screen, and speaks of no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.getByText(/\b(press|space|arrow|click)\b/i).locator('visible=true')).toHaveCount(0);
        await start(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
    });

    test('a tap raises one shield where the finger was', async ({ page }) => {
        await start(page);
        await T.tapAt(page, page.locator('#canvas'), 0.25, 0.4);
        const beams = await page.evaluate(() => [run.rays, [...run.beams.map((b) => [b.toX, b.toY]), ...run.shields.map((s) => [s.x, s.y])]]);
        expect(beams[0]).toBe(24);
        expect(Math.abs(beams[1][0][0] - 150)).toBeLessThan(5);
        expect(Math.abs(beams[1][0][1] - 200)).toBeLessThan(5);
    });

    test('two thumbs can tap at once', async ({ page }) => {
        await start(page);
        const box = await page.locator('#canvas').boundingBox();
        const s = await page.context().newCDPSession(page);
        const at = (fx, id) => ({ x: box.x + box.width * fx, y: box.y + box.height * 0.3, id });
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0.2, 1)] });
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0.2, 1), at(0.8, 2)] });
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        expect(await page.evaluate(() => run.rays)).toBe(23);
    });

    test('pause and go on', async ({ page }) => {
        await start(page);
        await page.locator('#btn-pause').tap();
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('field, figures and pause button keep clear of each other, upright and sideways', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { autoRun = false; run.score = 108650; updateHud(); });
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 820, height: 1106 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const at = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, at).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, at).toBeLessThanOrEqual(size.height + 1);
            expect(Math.max(board.width / size.width, board.height / size.height), at).toBeGreaterThan(0.9);
            const things = [];
            for (const id of ['#score', '#place', '#villages', '#rays', '#darts', '#btn-pause']) things.push([id, await page.locator(id).boundingBox()]);
            for (const [name, box] of things) {
                expect(box.x, `${name} at ${at}`).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width, `${name} at ${at}`).toBeLessThanOrEqual(size.width);
                expect(box.y + box.height, `${name} at ${at}`).toBeLessThanOrEqual(size.height);
                expect(apart(box, board), `${name} and the field at ${at}`).toBe(true);
            }
            for (const [a, boxA] of things) for (const [b, boxB] of things) if (a < b) expect(apart(boxA, boxB), `${a} and ${b} at ${at}`).toBe(true);
        }
    });

    test('sign a top five score by touch and find it from the menu', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            run.score = 1234;
            run.lit = [true, false, false, false, false, false];
            run.darts = [{ x: VILLAGES[0], y: ROOF - 1, fromX: VILLAGES[0], vx: 0, vy: 90, village: 0 }];
        });
        await expect(page.locator('#name-form')).toBeVisible();
        await page.waitForFunction(() => !settling());
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every button is big enough for a finger', async ({ page }) => {
        const big = async (buttons) => {
            for (const b of buttons) {
                const box = await b.boundingBox();
                expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
            }
        };
        await big(await page.locator('#overlay button:visible').all());
        await start(page);
        await big([page.locator('#btn-pause')]);
        await page.locator('#btn-pause').tap();
        await big(await page.locator('#overlay button:visible').all());
    });
});
