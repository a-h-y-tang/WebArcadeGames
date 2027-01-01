// The game on a phone, by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Boar out of the Wood on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TankBattle'); });

    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => screen)).toBe('playing');
        // Nothing to be hurt by while the buttons are tried.
        await page.evaluate(() => { run.nextIn = 1e9; run.boars = []; run.keeper.shield = 0; });
    };

    test('fits the screen with a pad, sling and pause buttons, and speaks of no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/\b(press|space|arrow|click)\b/i).locator('visible=true')).toHaveCount(0);
    });

    test('walk with one thumb and sling with the other', async ({ page }) => {
        await start(page);
        const y0 = await page.evaluate(() => run.keeper.y);
        await T.touchDown(page, T.control(page, 'ArrowUp'));
        await expect.poll(() => page.evaluate(() => run.keeper.y)).toBeLessThan(y0);
        await T.touchDown(page, T.control(page, ' '), 2);
        await expect.poll(() => page.evaluate(() => run.shots.length)).toBe(1);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
        const y1 = await page.evaluate(() => run.keeper.y);
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => run.keeper.y)).toBe(y1);
    });

    test('pause and go on', async ({ page }) => {
        await start(page);
        await T.tapControl(page, 'p');
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('board, figures and buttons keep clear of each other, upright and sideways', async ({ page }) => {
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
            expect(Math.max(board.width / size.width, board.height / size.height), at).toBeGreaterThan(size.height < 330 ? 0.55 : 0.7); // on the smallest phone held sideways, the thumbs need the sides
            const things = [];
            for (const k of BUTTONS) things.push([k, await T.control(page, k).boundingBox()]);
            for (const id of ['#score', '#field', '#lives', '#boars']) things.push([id, await page.locator(id).boundingBox()]);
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
        await page.evaluate(() => {
            run.score = 1234;
            run.lives = 1;
            run.shots = [{ x: run.keeper.x, y: run.keeper.y - 20, dir: 'down', mine: false, by: null }];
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

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
