const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const SIZE = 600;
const board = (page) => page.locator('#board');
const at = ({ x, y }) => [x / SIZE, y / SIZE];

test.describe('Untangle on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Untangle'); });

    test('fits the screen and does not speak of clicks or keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/click|arrow|enter\b/i, { useInnerText: true });
    });

    test('a net is untangled, signed and followed by the next, all by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const answer = await page.evaluate(() => net.answer);
        for (let i = 0; i < answer.length && await page.evaluate(() => state === 'playing'); i++) {
            await T.drag(page, board(page), at(await page.evaluate((n) => dots[n], i)), at(answer[i]));
        }
        await expect(page.locator('#overlay-title')).toHaveText('Untangled!');
        await expect(page.locator('#name-input')).not.toBeFocused(); // or the keyboard would cover the result
        await page.waitForTimeout(1050);
        await page.locator('#name-input').fill('Naomi');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Naomi']);
        await page.locator('#btn-start').tap();
        await expect(page.locator('#number')).toHaveText('2/12');
    });

    test('a dot is easy to take: a touch 20 pixels off still has it', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const { from, spot } = await page.evaluate(() => {
            const scale = board.getBoundingClientRect().width / SIZE;
            return { from: dots[0], spot: { x: dots[0].x, y: dots[0].y + 20 / scale } };
        });
        await T.drag(page, board(page), at(spot), at({ x: spot.x + 60, y: spot.y + 30 }));
        const to = await page.evaluate(() => dots[0]);
        expect(Math.abs(to.x - from.x - 60)).toBeLessThan(4);
        expect(Math.abs(to.y - from.y - 30)).toBeLessThan(4);
    });

    test('the dots are big enough to see', async ({ page }) => {
        for (const dot of await page.locator('.dot circle').all()) expect((await dot.boundingBox()).width).toBeGreaterThanOrEqual(16);
    });

    test('a second finger does not disturb the dot in hand', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const box = await board(page).boundingBox();
        const spot = await page.evaluate(() => dots.slice(0, 2));
        const [a, b] = spot.map(({ x, y }) => ({ x: box.x + x * box.width / SIZE, y: box.y + y * box.height / SIZE }));
        const s = await page.context().newCDPSession(page);
        const send = (type, touchPoints) => s.send('Input.dispatchTouchEvent', { type, touchPoints });
        await send('touchStart', [{ ...a, id: 1 }]);
        await send('touchStart', [{ ...a, id: 1 }, { ...b, id: 2 }]);
        await send('touchMove', [{ x: a.x + 30, y: a.y + 30, id: 1 }, { x: b.x + 40, y: b.y, id: 2 }]);
        await send('touchEnd', []);
        const now = await page.evaluate(() => dots.slice(0, 2));
        expect(now[0]).not.toEqual(spot[0]);
        expect(now[1]).toEqual(spot[1]);
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('undo, hint, restart and the menu are buttons big enough to tap', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-hint').tap();
        await expect(page.locator('.dot.hinted')).toHaveCount(1);
        const from = await page.evaluate(() => dots[1]);
        await T.drag(page, board(page), at(from), at({ x: from.x + 30, y: from.y + 30 }));
        await expect(page.locator('#moves')).toHaveText('1');
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#moves')).toHaveText('0');
        for (const button of await page.locator('.tools button').all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await page.locator('#btn-menu').tap();
        await expect(page.locator('#overlay')).toBeVisible();
    });
});
