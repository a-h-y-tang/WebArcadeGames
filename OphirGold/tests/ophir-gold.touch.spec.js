const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'z', 'x', 'p'];

test.describe('Ophir Gold on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'OphirGold'); });

    test('fits the screen with a d-pad, two dig buttons and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        for (const k of KEYS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)\b/)).toHaveCount(0);
    });

    test('Start begins, the pad runs, the dig buttons dig and pause pauses', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { guards.length = 0; placePlayer(9, 3); });
        await T.tapControl(page, 'z');
        expect(await page.evaluate(() => holes.map((h) => h.c))).toEqual([8]);
        await page.waitForTimeout(350); // the pause between digs
        await T.tapControl(page, 'x');
        expect(await page.evaluate(() => holes.map((h) => h.c))).toEqual([8, 10]);
        await page.evaluate(() => placePlayer(20, 12));
        await T.hold(page, T.control(page, 'ArrowLeft'), 300);
        expect(await page.evaluate(() => player.x)).toBeLessThan(20);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-help')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('a finger held on the pad keeps the miner running after a lost life', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; startGame(); guards.length = 0; });
        await T.touchDown(page, T.control(page, 'ArrowLeft'));
        await expect.poll(() => page.evaluate(() => keys.left)).toBe(true);
        const moved = await page.evaluate(() => {
            killPlayer();
            for (let i = 0; i < 100; i++) step(1 / 60);
            return [state, player.x < 11];
        });
        expect(moved).toEqual(['running', true]);
        await T.touchUp(page);
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.evaluate(() => { startGame(); autoStep = false; });
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 667, height: 331 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const at = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, at).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, at).toBeLessThanOrEqual(size.height + 1);
            expect(board.width, at).toBeGreaterThan(Math.min(size.width, size.height) * 0.85);
            const [left, right] = [await T.control(page, 'z').boundingBox(), await T.control(page, 'x').boundingBox()];
            expect(right.x, `dig right is to the right of dig left at ${at}`).toBeGreaterThanOrEqual(left.x + left.width);
            const boxes = [board];
            for (const id of ['#score', '#level', '#lives', '#gold']) boxes.push(await page.locator(id).boundingBox());
            for (const k of KEYS) {
                const b = await T.control(page, k).boundingBox();
                expect(Math.min(b.width, b.height), `${k} at ${at}`).toBeGreaterThanOrEqual(38);
                for (const o of boxes) {
                    const apart = b.x >= o.x + o.width - 1 || b.x + b.width <= o.x + 1 || b.y >= o.y + o.height - 1 || b.y + b.height <= o.y + 1;
                    expect(apart, `${k} at ${at}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; finish('over'); });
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
