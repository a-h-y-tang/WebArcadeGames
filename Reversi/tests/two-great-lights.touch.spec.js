const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Two Great Lights on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Reversi'); });

    async function tapSquare(page, r, c) {
        const box = await page.locator('#canvas').boundingBox();
        const p = await page.evaluate(([row, col]) => squareCentre(row, col), [r, c]);
        await page.touchscreen.tap(box.x + p.x, box.y + p.y);
    }

    async function wholeGameInView(page) {
        const size = page.viewportSize();
        for (const sel of ['#canvas', '.hud', '#tip', '.tools']) {
            const box = await page.locator(sel).boundingBox();
            expect(box.x, sel).toBeGreaterThanOrEqual(0);
            expect(box.y, sel).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width, sel).toBeLessThanOrEqual(size.width);
            expect(box.y + box.height, sel).toBeLessThanOrEqual(size.height);
        }
    }

    test('fits the screen and names no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('#tip')).not.toContainText(/click|press/i);
        await wholeGameInView(page);
    });

    test('a square is big enough for a finger', async ({ page }) => {
        await page.evaluate(() => newJourney(CLASSIC_SKY));
        const gap = await page.evaluate(() => squareCentre(0, 1).x - squareCentre(0, 0).x);
        expect(gap).toBeGreaterThanOrEqual(40);
    });

    test('tapping a legal square plays there, and the moon answers', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const [r, c] = await page.evaluate(() => game.legalMoves(SUN)[0]);
        await tapSquare(page, r, c);
        await expect.poll(() => page.evaluate(() => game.scores().sun + game.scores().moon)).toBe(6);
    });

    test('Undo, Hint and Menu all work by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-hint').tap();
        expect(await page.evaluate(() => game.hint)).not.toBeNull();
        const [r, c] = await page.evaluate(() => game.legalMoves(SUN)[0]);
        await tapSquare(page, r, c);
        await page.locator('#btn-undo').tap();
        expect(await page.evaluate(() => game.scores())).toEqual({ sun: 2, moon: 2 });
        await page.locator('#btn-menu').tap();
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('fits sideways and on a small phone, menus included', async ({ page }) => {
        for (const size of [{ width: 750, height: 342 }, { width: 320, height: 568 }]) {
            await page.setViewportSize(size);
            await page.evaluate(() => showScreen('menu'));
            await page.locator('#btn-scores').scrollIntoViewIfNeeded();
            await expect(page.locator('#btn-scores')).toBeInViewport({ ratio: 1 });
            await page.evaluate(() => newJourney(CLASSIC_SKY));
            await page.waitForTimeout(300);
            await wholeGameInView(page);
        }
    });

    test('a name can be typed and saved by touch', async ({ page }) => {
        await page.evaluate(() => {
            newJourney(1);
            Object.assign(journey, { score: 640, tries: 1 });
            endJourney();
        });
        const input = page.locator('#name-input');
        expect(await input.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
        await input.tap();
        await input.fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tbody tr').first()).toContainText('Ruth');
    });
});
