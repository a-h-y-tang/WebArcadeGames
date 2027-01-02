const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { at, corners } = require('./helpers');

/** Drags one finger from square to square, each [row, column]. */
async function swipe(page, from, to) {
    const pitch = await page.evaluate(() => canvas.width / size);
    const middle = ([r, c]) => [(c + 0.5) * pitch, (r + 0.5) * pitch];
    await T.dragCanvas(page, page.locator('#canvas'), middle(from), middle(to));
}

test.describe('Land of Inheritance on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'LandOfInheritance');
        await page.locator('#btn-start').tap();
    });

    test('fits the screen and talks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#status')).toContainText('tap');
    });

    test('a land can be divided by dragging a finger', async ({ page }) => {
        for (const field of await page.evaluate(() => answer)) await swipe(page, ...corners(field));
        await expect(page.locator('#overlay-title')).toHaveText('The land of Reuben is divided');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('a field can be marked by two taps and cleared by one', async ({ page }) => {
        const field = await page.evaluate(() => answer[0]);
        for (const end of corners(field)) await page.touchscreen.tap(...await at(page, ...end));
        expect(await page.evaluate(() => fields.length)).toBe(1);
        await page.touchscreen.tap(...await at(page, field.r, field.c));
        expect(await page.evaluate(() => fields.length)).toBe(0);
    });

    test('squares and tools are big enough and apart, upright or sideways', async ({ page }) => {
        await page.evaluate(() => startJourney(12));
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const land = await page.locator('#canvas').boundingBox();
            expect(land.width / 11, `a square at ${width}×${height}`).toBeGreaterThan(26);
            for (const button of await page.locator('.foot button').all()) {
                const b = await button.boundingBox();
                const where = `${await button.textContent()} at ${width}×${height}`;
                expect(b.height, where).toBeGreaterThanOrEqual(43.5);
                expect(b.width, where).toBeGreaterThanOrEqual(40);
                expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth), where).toBe(true);
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, where).toBe(true);
                expect(b.x >= land.x + land.width || b.y >= land.y + land.height, where).toBe(true);
            }
        }
    });

    test('the land does not move under the finger, whatever the status line says', async ({ page }) => {
        for (const [width, height] of [[390, 664], [320, 500], [750, 342], [568, 320]]) {
            await page.setViewportSize({ width, height });
            const boxes = await page.evaluate(() => {
                const spot = () => { const b = canvas.getBoundingClientRect(); return [b.x, b.y, b.width].map(Math.round).join(); };
                const longest = 'Some of that ground has been given already.';
                return ['', null, 'Free.', `12 squares. ${longest}`, '12 fields were not right, and have been taken away.',
                    'Zareth-shahar: this is the only field of 6 that fits its stone.'].map((text) => {
                    if (text === null) refresh(); // the help that stands there at first
                    else byId('status').textContent = text;
                    const { scrollHeight, clientHeight } = byId('status');
                    return `${spot()}${scrollHeight > clientHeight + 1 ? ' too long' : ''}`;
                });
            });
            expect(new Set(boxes).size, `${width}×${height}: ${boxes}`).toBe(1);
            expect(boxes[0]).not.toContain('too long');
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { score = 1234; endJourney(); });
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Tabitha');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Tabitha']);
    });
});
