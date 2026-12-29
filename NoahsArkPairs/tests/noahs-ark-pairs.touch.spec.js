const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { setDeck, playBoard, clearBoard } = require('./helpers');

test.describe("Noah's Ark Pairs on a phone", () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'NoahsArkPairs'); });

    test('fits the screen, with no keyboard help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-voyage').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
    });

    test('a pair is found by tapping', async ({ page }) => {
        await page.locator('#btn-voyage').tap();
        await setDeck(page);
        await page.locator('.card-tile').nth(0).tap();
        await page.locator('.card-tile').nth(1).tap();
        await expect(page.locator('#pairs')).toHaveText('1/4');
    });

    test('cards on the largest board are big enough for a finger', async ({ page }) => {
        await playBoard(page, 12);
        await page.evaluate(() => fitBoard());
        const box = await page.locator('.card-tile').first().boundingBox();
        expect(box.width).toBeGreaterThanOrEqual(44);
        await T.expectPhoneReady(page);
    });

    test('pause, and back, by tapping', async ({ page }) => {
        await page.locator('#btn-voyage').tap();
        await page.locator('#btn-pause').tap();
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.locator('#btn-resume').tap();
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('a score can be signed without the keyboard jumping up first', async ({ page }) => {
        await page.locator('#btn-voyage').tap();
        await clearBoard(page);
        await page.locator('#btn-home').tap();
        await page.locator('#btn-end').tap();
        await page.locator('#btn-finish').tap();
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Tabitha');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tr.mine')).toContainText('Tabitha');
        await T.expectPhoneReady(page);
    });
});
