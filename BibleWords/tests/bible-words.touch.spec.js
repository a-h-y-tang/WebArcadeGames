// The game on a phone, played by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const tapKey = (page, key) => page.locator(`.key[data-key="${key}"]`).tap();
async function tapWord(page, word) {
    for (const letter of word) await tapKey(page, letter);
    await tapKey(page, 'Enter');
}

test.beforeEach(async ({ page }) => { await T.openGame(page, 'BibleWords'); });

test('fits the screen and does not talk of keys', async ({ page }) => {
    await T.expectPhoneReady(page);
    await expect(page.locator('body')).not.toContainText(/press/i);
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    await expect(page.locator('#controls-hint')).toBeHidden();
});

test('a word can be found, and the next one begun, by tapping', async ({ page }) => {
    await page.evaluate(() => startGame(0, ['light', 'earth', 'night']));
    await tapKey(page, 'x');
    await tapKey(page, 'Backspace');
    await tapWord(page, 'night');
    await page.locator('#btn-hint').tap();
    await expect(page.locator('#hint-verse')).toBeVisible();
    await tapWord(page, 'light');
    await expect(page.locator('#score')).toHaveText('250');
    await page.locator('#btn-next').tap();
    await expect(page.locator('#word')).toHaveText('2/3');
});

test('letters tapped with two thumbs at once all count', async ({ page }) => {
    await page.evaluate(() => startGame(0, ['light', 'earth', 'night']));
    await T.touchDown(page, page.locator('.key[data-key="a"]'), 1);
    await T.touchDown(page, page.locator('.key[data-key="l"]'), 2);
    await T.touchUp(page, 1);
    await T.touchUp(page, 2);
    await expect.poll(() => page.evaluate(() => game.current)).toBe('al');
});

test('a tap on a letter types it once', async ({ page }) => {
    await page.evaluate(() => startGame(0, ['light', 'earth', 'night']));
    await tapKey(page, 'g');
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => game.current)).toBe('g');
});

test('the menu opens from a button, and the name can be saved by touch', async ({ page }) => {
    await page.evaluate(() => startGame(0, ['light', 'earth', 'night']));
    await page.locator('#btn-menu').tap();
    await page.locator('#btn-continue').tap();
    await tapWord(page, 'light');
    await page.locator('#btn-next').tap();
    for (let w = 0; w < 3; w++) {
        await page.evaluate(() => { for (let i = 0; i < 6; i++) [...'moldy', 'Enter'].forEach(press); });
        await page.locator('#btn-next').tap();
    }
    await page.locator('#name-input').fill('Naomi');
    await page.locator('#name-form button').tap();
    await expect(page.locator('#scores .mine')).toContainText('Naomi');
});

test('keys are big enough for a thumb', async ({ page }) => {
    await page.locator('#btn-start').tap();
    const sizes = await page.locator('.key').evaluateAll((keys) => keys.map((k) => [k.offsetWidth, k.offsetHeight]));
    expect(sizes).toHaveLength(28);
    for (const [w, h] of sizes) {
        expect(w).toBeGreaterThanOrEqual(32);
        expect(h).toBeGreaterThanOrEqual(44);
    }
});
