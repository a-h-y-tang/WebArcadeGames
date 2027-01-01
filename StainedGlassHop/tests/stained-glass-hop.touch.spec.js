const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const HOP_KEYS = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Stained Glass Hop on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'StainedGlassHop'); });

    const quietStart = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await page.evaluate(() => { for (const k of Object.keys(timers)) timers[k] = 1e9; });
    };

    test('fits the screen, with each hop button where the hop goes', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.getByText(/arrow key|WASD|Press|Q\*bert/)).toHaveCount(0);
        const [ul, dl, ur, dr] = await Promise.all(HOP_KEYS.map((k) => T.control(page, k).boundingBox()));
        expect(ul.x).toBeCloseTo(dl.x, 0);
        expect(ur.x).toBeCloseTo(dr.x, 0);
        expect(ul.y).toBeLessThan(dl.y);
        expect(ur.y).toBeLessThan(dr.y);
        expect(ul.x).toBeLessThan(ur.x);
    });

    test('hop, pause and go on with the buttons', async ({ page }) => {
        await quietStart(page);
        await T.tapControl(page, 'ArrowDown');
        await expect.poll(() => page.evaluate(() => [hopper.r, hopper.c, hopper.mode])).toEqual([1, 0, 'stand']);
        await page.locator('#btn-pause').tap();
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('a tap on the board hops that way', async ({ page }) => {
        await quietStart(page);
        await T.tapAt(page, page.locator('#canvas'), 0.7, 0.5);
        await expect.poll(() => page.evaluate(() => [hopper.r, hopper.c])).toEqual([1, 1]);
    });

    test('a second thumb on the board counts while the first is still down', async ({ page }) => {
        await quietStart(page);
        const touch = (type, id, x, y) => page.evaluate(([t, i, fx, fy]) => {
            const box = canvas.getBoundingClientRect();
            canvas.dispatchEvent(new PointerEvent(t, {
                pointerId: i, isPrimary: i === 1, pointerType: 'touch', bubbles: true,
                clientX: box.left + box.width * fx, clientY: box.top + box.height * fy,
            }));
        }, [type, id, x, y]);
        await touch('pointerdown', 1, 0.2, 0.9);
        await expect.poll(() => page.evaluate(() => [hopper.r, hopper.c, hopper.mode])).toEqual([1, 0, 'stand']);
        await touch('pointerdown', 2, 0.8, 0.9);
        await expect.poll(() => page.evaluate(() => [hopper.r, hopper.c])).toEqual([2, 1]);
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await quietStart(page);
        await page.evaluate(() => { score = 88888; best = 131250; lives = 5; loadWindow(12); updateHud(); });
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 568 }, { width: 320, height: 480 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.4);
            const figures = ['#score', '#panes', '#level', '#lives', '#btn-pause'];
            const boxes = {};
            for (const id of figures) boxes[id] = await page.locator(id).boundingBox();
            for (const k of HOP_KEYS) boxes[k] = await T.control(page, k).boundingBox();
            const names = Object.keys(boxes);
            names.forEach((a, i) => {
                const b = boxes[a];
                expect(b.x >= 0 && b.x + b.width <= size.width && b.y >= 0 && b.y + b.height <= size.height, `${a} on screen at ${where}`).toBe(true);
                expect(apart(b, board), `${a} and the board at ${where}`).toBe(true);
                for (const c of names.slice(i + 1)) expect(apart(b, boxes[c]), `${a} and ${c} at ${where}`).toBe(true);
            });
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await quietStart(page);
        await page.evaluate(() => { score = 1234; endGame(); });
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
