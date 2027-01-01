const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { holdFriend, setUp, bone } = require('./helpers');

const MID = { road: [[2, 5]], hands: [[[2, 6], [2, 5], [0, 0], [1, 4], [3, 3], [1, 3], [4, 6]], [[1, 1], [3, 4]]], pile: [] };

test.describe('Walk Together on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Dominoes');
        await holdFriend(page);
    });

    const smallButtons = (page) => page.locator('button:visible, input:visible').evaluateAll((els) => els
        .map((e) => ({ id: e.id || e.dataset.bone || e.textContent, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 40 || r.height < 44).map(({ id }) => id));

    test('fits the screen, with bones and buttons big enough for a finger', async ({ page }) => {
        await T.expectPhoneReady(page);
        expect(await smallButtons(page)).toEqual([]);
        await setUp(page, MID);
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        expect(await smallButtons(page)).toEqual([]);
        const m = await page.evaluate(() => [document.getElementById('play').getBoundingClientRect().bottom, innerHeight, view.unit]);
        expect(m[0]).toBeLessThanOrEqual(m[1]);
        expect(m[2]).toBeGreaterThan(18);
    });

    test('a bone and an end are chosen by tapping', async ({ page }) => {
        await setUp(page, MID);
        await bone(page, 2, 5).tap();
        expect(await smallButtons(page)).toEqual([]);
        await page.locator('#end-left').tap();
        expect(await page.evaluate(() => match.road)).toEqual([[5, 2], [2, 5]]);
    });

    test('a journey can be begun, ended and signed by touch alone', async ({ page }) => {
        await page.getByRole('button', { name: 'Begin' }).tap();
        await page.getByRole('button', { name: 'Set out' }).tap();
        await page.evaluate(() => { run.score = 300; });
        await page.locator('#btn-menu').tap();
        await page.getByRole('button', { name: 'End journey' }).tap();
        await page.getByRole('button', { name: 'Yes, end it' }).tap();
        const css = await page.locator('#name-input').evaluate((e) => [getComputedStyle(e).webkitUserSelect, parseFloat(getComputedStyle(e).fontSize)]);
        expect(css[0]).toBe('text');
        expect(css[1]).toBeGreaterThanOrEqual(16);
        await page.locator('#name-input').fill('Naomi');
        await page.getByRole('button', { name: 'Save' }).tap();
        await page.getByRole('button', { name: 'Home' }).tap();
        await page.getByRole('button', { name: 'High scores' }).tap();
        await expect(page.locator('#scores')).toContainText('Naomi');
    });

    test('works with the phone on its side', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(450);
        await setUp(page, MID);
        await T.expectPhoneReady(page);
        for (const b of await page.locator('#play button:visible').all()) {
            const box = await b.boundingBox();
            expect(box.y + box.height).toBeLessThanOrEqual(342);
            expect(box.x + box.width).toBeLessThanOrEqual(750);
        }
        expect(await page.evaluate(() => view.unit)).toBeGreaterThan(18);
    });
});
