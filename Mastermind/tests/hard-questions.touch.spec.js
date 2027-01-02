// The game on a phone, played by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { state } = require('./helpers');

const stone = (page, i) => page.locator('#palette button').nth(i);
const begin = (page) => page.evaluate(() => startGame(3, [0, 1, 2, 3]));

test.beforeEach(async ({ page }) => { await T.openGame(page, 'Mastermind'); });
test.afterEach(async ({ page }) => { expect(page.__gameErrors).toEqual([]); });

test('fits the screen and does not talk of keys', async ({ page }) => {
    await T.expectPhoneReady(page);
    await expect(page.locator('body')).not.toContainText(/press|mastermind/i);
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    await expect(page.locator('#controls-hint')).toBeHidden();
});

test('a question can be answered by tapping', async ({ page }) => {
    await begin(page);
    for (const s of [0, 1, 2]) await stone(page, s).tap();
    await page.locator('#btn-take').tap();
    for (const s of [2, 4]) await stone(page, s).tap();
    await page.locator('.row.now .place').nth(3).tap();
    await stone(page, 3).tap();
    expect((await state(page)).row).toEqual([0, 1, 2, 3]);
    await page.locator('#btn-hint').tap();
    await page.locator('#btn-ask').tap();
    await expect(page.locator('#score')).toHaveText('425');
    await page.locator('#btn-next').tap();
    await expect(page.locator('#question')).toHaveText('5/12');
});

test('two thumbs at once both count, and a tap counts once', async ({ page }) => {
    await begin(page);
    await T.touchDown(page, stone(page, 0), 1);
    await T.touchDown(page, stone(page, 5), 2);
    await T.touchUp(page, 1);
    await T.touchUp(page, 2);
    await expect.poll(async () => (await state(page)).row).toEqual([0, 5, null, null]);
    await stone(page, 2).tap();
    await page.waitForTimeout(400);
    expect((await state(page)).row).toEqual([0, 5, 2, null]);
});

test('the name can be saved by touch', async ({ page }) => {
    await page.evaluate(() => {
        startGame(11, [0, 1, 2, 3, 4]);
        for (const k of '12345') press(k);
    });
    await page.locator('#btn-ask').tap();
    await page.locator('#btn-next').tap();
    await page.locator('#name-input').fill('Naomi');
    await page.locator('#name-form button').tap();
    await expect(page.locator('#scores .mine')).toContainText('Naomi');
});

test('what is tapped is big enough for a finger', async ({ page }) => {
    await page.evaluate(() => startGame(11));
    const sizes = await page.locator('#palette button, .row.now .place, #desk .tools button, #btn-menu')
        .evaluateAll((all) => all.map((b) => [b.offsetWidth, b.offsetHeight]));
    expect(sizes).toHaveLength(17);
    for (const [w, h] of sizes) {
        expect(w).toBeGreaterThanOrEqual(40);
        expect(h).toBeGreaterThanOrEqual(44);
    }
});
