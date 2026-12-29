const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Vineyard Keeper on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'VineyardKeeper'); });

    test('fits the screen with move, flick and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('move, flick, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const x0 = await page.evaluate(() => keeper.x);
        await T.hold(page, T.control(page, 'ArrowLeft'), 300);
        expect(await page.evaluate(() => keeper.x)).toBeLessThan(x0);
        expect(await page.evaluate(() => keys.left)).toBe(false);
        await page.evaluate(() => { autoStep = false; pebble = null; });
        await T.tapControl(page, ' ');
        expect(await page.evaluate(() => (pebble ? 1 : 0))).toBe(1);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('a finger on the field steers and flicks until it is lifted', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => {
            safe = 1e9;
            window.flicked = new Set();
            const tickOnce = tick;
            tick = (dt) => { tickOnce(dt); if (pebble) flicked.add(pebble); };
        });
        await T.drag(page, page.locator('#canvas'), [0.5, 0.8], [0.9, 0.8], 40);
        expect(await page.evaluate(() => keeper.x)).toBeGreaterThan(18);
        expect(await page.evaluate(() => flicked.size)).toBeGreaterThan(0);
        expect(await page.evaluate(() => [aim, keys.fire])).toEqual([null, false]);
    });

    test('the first finger leads, and when it is lifted the second takes over', async ({ page }) => {
        await page.locator('#btn-start').tap();
        // Sent by hand: Chromium's touch emulation lifts the first finger with the second.
        const got = await page.evaluate(() => {
            autoStep = false;
            canvas.setPointerCapture = () => {};
            const box = canvas.getBoundingClientRect();
            const send = (type, id, x, y) => canvas.dispatchEvent(new PointerEvent(type, {
                pointerId: id, pointerType: 'touch', bubbles: true,
                clientX: box.left + ((x + 0.5) / COLS) * box.width, clientY: box.top + ((y + 0.5) / ROWS) * box.height,
            }));
            const seen = [];
            const look = () => seen.push([aim && aim.x, keys.fire]);
            send('pointerdown', 1, 5, 27); look();
            send('pointerdown', 2, 20, 27); look();
            send('pointerup', 1, 5, 27); look();
            send('pointermove', 2, 18, 27); look();
            send('pointerup', 2, 18, 27); look();
            return seen;
        });
        expect(got).toEqual([[5, true], [5, true], [20, true], [18, true], [null, false]]);
    });

    test('the keeper stays above the finger, but can be sent to the last row', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const rows = await page.evaluate(() => {
            const box = canvas.getBoundingClientRect();
            return [26.2, 29.5].map((y) => cellAt({ pointerType: 'touch', clientX: box.left + 9, clientY: box.top + (y / ROWS) * box.height }).y);
        });
        expect(rows).toEqual([24, 29]);
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 820, height: 1180 }, { width: 568, height: 232 }, { width: 480, height: 320 }, { width: 360, height: 360 }, { width: 320, height: 400 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(Math.abs(board.height - board.width * 1.2), where).toBeLessThan(1.5);
            const small = size.height < 300 || size.height / size.width < 1.3 && size.width / size.height < 1.6;
            expect(board.height, where).toBeGreaterThan(Math.min(size.width, size.height) * (small ? 0.3 : 0.75));
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#level', '#lives']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; score = 1234; endGame(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
