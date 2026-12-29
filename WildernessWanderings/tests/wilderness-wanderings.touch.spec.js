const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { build, at } = require('./helpers');

const BUTTONS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'h', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
const LANE = ['#########', '#S      #', '####### #', '#E      #', '#########'];

test.describe('Wilderness Wanderings on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'WildernessWanderings'); });

    test('fits the screen with a d-pad, the pillar and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Arrow keys|Press/)).toHaveCount(0);
    });

    test('one swipe runs the whole passage; the pad takes single steps', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await build(page, LANE);
        await T.tapControl(page, 'ArrowRight');
        expect(await at(page)).toEqual([1, 0]);
        await T.swipe(page, page.locator('#canvas'), 'right');
        await expect.poll(() => page.evaluate(() => state)).toBe('arrived');
    });

    test('ask the pillar, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.tapControl(page, 'h');
        await expect.poll(() => page.evaluate(() => trail.length)).toBeGreaterThan(0);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; startGame(12); });
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(Math.min(size.width, size.height) * 0.7);
            expect(await page.evaluate(() => {
                const el = document.getElementById('caption');
                return el.scrollWidth <= el.clientWidth;
            }), `the caption fits at ${where}`).toBe(true);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#time', '#level', '#tries', '#bread', '#standards']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(stat.x + stat.width, `${id} at ${where}`).toBeLessThanOrEqual(size.width);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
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
