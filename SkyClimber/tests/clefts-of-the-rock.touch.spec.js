const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const PADS = ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
const apart = (a, b) => a.x >= b.x + b.width - 0.5 || a.x + a.width <= b.x + 0.5 || a.y >= b.y + b.height - 0.5 || a.y + a.height <= b.y + 0.5;
const quiet = (page) => page.evaluate(() => { autoStep = false; stonesFall = false; cleftsLoosen = false; });

test.describe('Clefts of the Rock on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'SkyClimber'); });

    test('fits the screen with a pad for each hand', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of PADS) await expect(T.control(page, k)).toBeVisible();
        await expect(T.control(page, 'w')).toHaveAttribute('aria-label', 'Left hand up');
        await expect(T.control(page, 'ArrowUp')).toHaveAttribute('aria-label', 'Right hand up');
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('the two pads move the two hands, together if need be, and a tap pauses', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await quiet(page);
        await T.touchDown(page, T.control(page, 'w'));
        await T.touchDown(page, T.control(page, 'ArrowUp'), 2); // both thumbs at once
        await expect.poll(() => page.evaluate(() => [leftHand.row, rightHand.row])).toEqual([1, 1]);
        await T.touchUp(page, 2);
        await T.touchUp(page);
        await page.locator('#btn-pause').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-help')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('the board, the figures and the pads keep clear of each other, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 820, height: 1180 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.width, where).toBeGreaterThan(230);
            const pads = await Promise.all(PADS.map((k) => T.control(page, k).boundingBox()));
            pads.forEach((b, i) => {
                expect(apart(b, board), `${PADS[i]} and the board at ${where}`).toBe(true);
                expect(b.x, where).toBeGreaterThanOrEqual(0);
                expect(b.x + b.width, where).toBeLessThanOrEqual(size.width);
                expect(b.width, `${PADS[i]} at ${where}`).toBeGreaterThan(42);
                pads.slice(i + 1).forEach((c) => expect(apart(b, c), where).toBe(true));
            });
            for (const id of ['#score', '#level', '#lives', '#height', '#btn-pause']) {
                const stat = await page.locator(id).boundingBox();
                expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(stat.x + stat.width, `${id} at ${where}`).toBeLessThanOrEqual(size.width);
                expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                pads.forEach((b, i) => expect(apart(b, stat), `${PADS[i]} and ${id} at ${where}`).toBe(true));
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await quiet(page);
        await page.evaluate(() => { score = 1234; endGame(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Caleb');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Caleb']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
