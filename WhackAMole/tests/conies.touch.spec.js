// The game on a phone, by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Conies in the Rocks on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'WhackAMole'); });

    /** Starts, and stands a cony in the middle cleft with no more to come. */
    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => screen)).toBe('playing');
        await page.evaluate(() => {
            autoRun = false;
            run.nextComing = Infinity;
            run.due = [];
            comeOut(run, 4);
        });
    };

    test('fits the screen with a pause button, and speaks of no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(T.control(page, 'p')).toBeVisible();
        await expect(page.getByText(/\b(press|space|click|mouse|keys?)\b/i).locator('visible=true')).toHaveCount(0);
    });

    test('a tap feeds a cony, and the page does not move', async ({ page }) => {
        await start(page);
        await T.tapAt(page, page.locator('#canvas'), 0.5, 0.55);
        await expect(page.locator('#score')).toHaveText('10');
        expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
    });

    test('two thumbs can feed two conies at once', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            comeOut(run, 3);
            const box = canvas.getBoundingClientRect();
            [[11, 1 / 6], [12, 1 / 2]].forEach(([id, x]) => canvas.dispatchEvent(new PointerEvent('pointerdown', {
                pointerId: id, pointerType: 'touch', isPrimary: id === 11, bubbles: true,
                clientX: box.left + box.width * x, clientY: box.top + box.height * 0.55,
            })));
        });
        await expect(page.locator('#score')).toHaveText('20');
    });

    test('pause and go on', async ({ page }) => {
        await start(page);
        await T.tapControl(page, 'p');
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('board, figures and button keep clear of each other, upright and sideways', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { run.score = 4280; run.fed = 38; updateHud(); });
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 820, height: 1106 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const at = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, at).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, at).toBeLessThanOrEqual(size.height + 1);
            expect(Math.max(board.width / size.width, board.height / size.height), at).toBeGreaterThan(0.9);
            const things = [['pause', await T.control(page, 'p').boundingBox()]];
            for (const id of ['#score', '#rock', '#fed', '#time']) things.push([id, await page.locator(id).boundingBox()]);
            for (const [name, box] of things) {
                expect(box.x, `${name} at ${at}`).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width, `${name} at ${at}`).toBeLessThanOrEqual(size.width);
                expect(apart(box, board), `${name} and the board at ${at}`).toBe(true);
            }
            for (const [a, boxA] of things) for (const [b, boxB] of things) if (a < b) expect(apart(boxA, boxB), `${a} and ${b} at ${at}`).toBe(true);
        }
    });

    test('sign a top five score by touch and find it from the menu', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { run.score = 120; run.left = DT / 2; tick(); });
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

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
