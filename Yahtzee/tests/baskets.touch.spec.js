const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { quick, begin, setRun, throwing, getRun } = require('./helpers');

test.describe('Twelve Baskets on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Yahtzee');
        await quick(page);
    });

    test('fits the screen, without keyboard help or the word click', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click/i);
        await page.locator('#btn-start').tap();
        await expect(page.locator('.help')).toBeHidden();
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('a turn is played by tapping', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await throwing(page, '66123', '645');
        await page.locator('#btn-roll').tap();
        await page.locator('.die').nth(0).tap();
        await page.locator('.die').nth(1).tap();
        await page.locator('#btn-roll').tap();
        await page.locator('#row-sixes').tap();
        expect(await getRun(page)).toMatchObject({ card: { sixes: 18 }, rolls: 3 });
    });

    test('dice, rows and buttons are big enough for a finger, even with the full card', async ({ page }) => {
        await begin(page, 12);
        const sizes = await page.evaluate(() => [...document.querySelectorAll('.wrap button')].map((b) => b.getBoundingClientRect().height));
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(43);
    });

    test('a score is signed without the keyboard jumping up', async ({ page }) => {
        await begin(page);
        await setRun(page, { score: 250 });
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#place-scores .mine')).toContainText('Ruth');
    });
});
