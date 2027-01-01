const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
const at = (page) => page.evaluate(() => [player.r, player.c]);
const begin = async (page) => {
    await page.locator('#btn-start').tap();
    await page.evaluate(() => { autoStep = false; });
};

test.describe('Founded upon a Rock on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'DigDug'); });

    test('fits the screen with a pad and a pause button, and no talk of keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('the pad digs, Puff blows, and pause goes on again', async ({ page }) => {
        await begin(page);
        await T.tapControl(page, 'ArrowDown');
        expect(await at(page)).toEqual([1, 6]);
        await T.touchDown(page, T.control(page, 'ArrowRight'));
        await page.evaluate(() => step(PLAYER_STEP_MS * 2 + 5));
        await T.touchUp(page);
        expect(await at(page)).toEqual([1, 8]);
        await T.tapControl(page, ' ');
        expect(await page.evaluate(() => gust !== null)).toBe(true);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('one thumb can dig while the other puffs', async ({ page }) => {
        await begin(page);
        await T.touchDown(page, T.control(page, 'ArrowDown'), 1);
        await T.touchDown(page, T.control(page, ' '), 2);
        expect(await page.evaluate(() => { step(PLAYER_STEP_MS + 5); return [player.r, gust !== null]; })).toEqual([2, true]);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
    });

    test('on the board, a drag digs that way and a tap puffs', async ({ page }) => {
        await begin(page);
        await T.swipe(page, page.locator('#canvas'), 'down');
        expect(await at(page)).toEqual([1, 6]);
        expect(await page.evaluate(() => { step(500); return gust; })).toBe(null);
        await T.tapAt(page, page.locator('#canvas'), 0.5, 0.4);
        expect(await page.evaluate(() => gust !== null)).toBe(true);
        expect(await at(page)).toEqual([1, 6]);
    });

    test('board, figures and buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { loadGround(12); score = best = 28888; updateHud(); }); // as wide as they get
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 320, height: 460 }, { width: 568, height: 320 }, { width: 820, height: 1180 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.45);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#level', '#moles', '#lives', '#best']) {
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
        await begin(page);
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
