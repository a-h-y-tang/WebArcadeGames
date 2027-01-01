const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const apart = (a, b) => a.x >= b.x + b.width - 0.5 || a.x + a.width <= b.x + 0.5 || a.y >= b.y + b.height - 0.5 || a.y + a.height <= b.y + 0.5;

test.describe('Bowling on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Bowling'); });

    test('fits the screen and does not speak of keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.getByText(/Space|← →|Esc|mouse/).filter({ visible: true })).toHaveCount(0);
        await page.locator('#btn-start').tap();
        await expect(page.getByText(/Space|← →|Esc|mouse/).filter({ visible: true })).toHaveCount(0);
    });

    test('drag to aim, tap to bowl', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { aim = 0; });
        await T.drag(page, page.locator('#canvas'), [0.3, 0.8], [0.5, 0.8]);
        const at = await page.evaluate(() => [aim, state]);
        expect(at[0]).toBeGreaterThan(0.2);
        expect(at[0]).toBeLessThan(1);
        expect(at[1]).toBe('aiming');
        await page.locator('#canvas').tap();
        expect(await page.evaluate(() => state)).toBe('rolling');
        await expect.poll(() => page.evaluate(() => state)).toBe('aiming');
        expect(await page.evaluate(() => rolls.length)).toBe(1);
    });

    test('a finger down when a card comes up does not block the next one', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.touchDown(page, page.locator('#canvas'));
        await page.evaluate(() => pause());
        expect(await page.evaluate(() => finger)).toBe(null);
        await T.touchUp(page); // which may itself press the card's button
        await page.evaluate(() => { if (screen) proceed(); });
        await page.locator('#canvas').tap();
        expect(await page.evaluate(() => state)).toBe('rolling');
    });

    test('the buttons: hold to slide, then bowl', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { aim = 0; });
        await T.hold(page, page.locator('#btn-left'), 400);
        const once = await page.evaluate(() => aim);
        expect(once).toBeLessThan(-0.1);
        await page.waitForTimeout(150);
        expect(await page.evaluate(() => aim)).toBe(once);
        await page.locator('#btn-bowl').tap();
        expect(await page.evaluate(() => state)).toBe('rolling');
    });

    test('nothing covers anything else, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 480 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.evaluate(() => { startGame(12); for (let i = 0; i < 11; i++) roll(10); nextBall(); });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const boxes = [];
            for (const id of ['#canvas', '#lane-no', '#target', '#lane-about', '#scorecard table', '#message', '#btn-left', '#btn-bowl', '#btn-right', '#btn-menu']) boxes.push([id, await page.locator(id).boundingBox()]);
            for (const [i, [id, a]] of boxes.entries()) {
                expect(a.x >= -0.5 && a.y >= -0.5 && a.x + a.width <= size.width + 0.5 && a.y + a.height <= size.height + 0.5, `${id} is on the screen at ${where}: ${JSON.stringify(a)}`).toBe(true);
                for (const [other, b] of boxes.slice(i + 1)) expect(apart(a, b), `${id} and ${other} at ${where}`).toBe(true);
                if (id.startsWith('#btn')) expect(Math.min(a.width, a.height), `${id} at ${where}`).toBeGreaterThanOrEqual(43.5);
            }
            expect(boxes[0][1].height, where).toBeGreaterThan(size.height * 0.4);
            const wide = await page.locator('#scorecard td').evaluateAll((all) => all.filter((td) => td.scrollWidth > td.clientWidth + 1).length);
            expect(wide, `figures fit their boxes at ${where}`).toBe(0);
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { startGame(1); for (let i = 0; i < 12; i++) roll(10); finishGame(); });
        await page.waitForTimeout(400);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
