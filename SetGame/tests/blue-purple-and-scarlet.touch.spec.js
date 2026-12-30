const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { lay, piece, weaveUntil } = require('./helpers');

test.describe('Blue, Purple and Scarlet on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'SetGame'); });

    test('fits the screen and talks of taps, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await expect(page.locator('#board .piece').first()).toBeVisible();
        await expect(page.locator('#controls-hint')).toBeHidden();
        await T.expectPhoneReady(page);
    });

    test('tapping three pieces takes a trio, and Hint lights a piece', async ({ page }) => {
        await lay(page);
        for (const slot of [0, 1, 2]) await piece(page, slot).tap();
        await expect(page.locator('#trios')).toHaveText('1/6');
        await page.locator('#btn-hint').tap();
        await expect(page.locator('#board .hinted')).toHaveCount(1);
    });

    test('pieces are big enough for a finger', async ({ page }) => {
        await lay(page);
        const box = await piece(page, 0).boundingBox();
        expect(box.width).toBeGreaterThan(80);
        expect(box.height).toBeGreaterThan(60);
    });

    test('a work can be finished and the next begun by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await weaveUntil(page, 1);
        const slots = await page.evaluate(() => goodTrios()[0]);
        for (const slot of slots) await piece(page, slot).tap();
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('a score can be signed by touch', async ({ page }) => {
        await page.evaluate(() => { startJourney(1); game.earned = 400; endJourney(); });
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Aholiab');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores .mine')).toContainText('Aholiab');
    });
});
