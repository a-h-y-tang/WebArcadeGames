const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Taps the middle of a cell. */
async function tapCell(page, b, c) {
    const box = await page.locator('#canvas').boundingBox();
    const p = await page.evaluate(([bb, cc]) => cellCentre(bb, cc), [b, c]);
    await page.touchscreen.tap(box.x + p.x, box.y + p.y);
}

test.describe('Ultimate Tic-Tac-Toe on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'UltimateTicTacToe');
        await page.evaluate(() => { pace.reply = pace.result = 0; });
    });

    test('a round starts and is played by tapping', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await tapCell(page, 4, 4);
        await page.waitForFunction(() => yourTurn());
        expect(await page.evaluate(() => [...game.pos.cells].filter(Boolean).length)).toBe(2);
        await page.locator('#btn-undo').tap();
        expect(await page.evaluate(() => [...game.pos.cells].filter(Boolean).length)).toBe(0);
    });

    test('upright and sideways, the board and its buttons fit with no scrolling', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const [width, height] of [[390, 664], [664, 390], [320, 568], [568, 320], [820, 1180]]) {
            await page.setViewportSize({ width, height });
            await expect.poll(() => page.evaluate(() => {
                const parts = [...document.querySelectorAll('#canvas, .tools button')].map((e) => e.getBoundingClientRect());
                return parts.every((r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)
                    && document.documentElement.scrollHeight <= innerHeight;
            }), `${width}x${height}`).toBe(true);
        }
    });

    test('a tap leaves no pointed-at cell behind', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await tapCell(page, 4, 4);
        await page.waitForFunction(() => yourTurn());
        expect(await page.evaluate(() => sendsTo())).toEqual([]);
    });

    test('a name can be signed by touch', async ({ page }) => {
        await page.evaluate(() => { newJourney(2); journey.score = 300; showMenu(); });
        await page.locator('#btn-end').tap();
        await expect(page.locator('#name-input')).not.toBeFocused(); // or the keyboard would cover the result
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Lydia');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tbody tr')).toContainText('Lydia');
    });
});
