// The game on a phone, played by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { state, begin, finishSong, lose } = require('./helpers');

const icon = (page, i) => page.locator('#pads .icon').nth(i);

test.beforeEach(async ({ page }) => { await T.openGame(page, 'PraiseEcho'); });
test.afterEach(async ({ page }) => { expect(page.__gameErrors).toEqual([]); });

test('fits the screen and does not talk of keys', async ({ page }) => {
    await T.expectPhoneReady(page);
    await expect(page.locator('body')).not.toContainText(/press|click/i);
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    await expect(page.locator('#controls-hint')).toBeHidden();
    await expect(page.locator('.pad .key').first()).toBeHidden();
});

test('a melody is heard and echoed by tapping', async ({ page }) => {
    await page.locator('#btn-start').tap();
    await expect(page.locator('#turn')).toHaveText('Your turn');
    await icon(page, (await state(page)).melody[0]).tap();
    await expect(page.locator('#score')).toHaveText('10');
});

test('two thumbs at once both count, and a tap counts once', async ({ page }) => {
    await begin(page, 1, [0, 3, 1, 2]);
    await T.touchDown(page, icon(page, 0), 1);
    await T.touchDown(page, icon(page, 3), 2);
    await T.touchUp(page, 1);
    await T.touchUp(page, 2);
    await expect.poll(async () => (await state(page)).at).toBe(2);
    await icon(page, 1).tap();
    await page.waitForTimeout(400);
    expect(await state(page)).toMatchObject({ at: 3, chances: 3 });
});

test('Hear again, the next song and the name all work by touch', async ({ page }) => {
    await begin(page, 0, [0, 1]);
    await page.locator('#btn-again').tap();
    expect((await state(page)).heard).toBe(true);
    await finishSong(page);
    await expect(page.locator('#btn-next')).toBeEnabled();
    await page.locator('#btn-next').tap();
    await expect(page.locator('#song')).toHaveText('2/12');
    await lose(page);
    await page.locator('#name-input').fill('Naomi');
    await page.locator('#name-form button').tap();
    await expect(page.locator('#scores .mine')).toContainText('Naomi');
});

test('what is tapped is big enough for a finger', async ({ page }) => {
    await begin(page, 8, [0]);
    const sizes = await page.locator('#game button:visible, .pad').evaluateAll((all) => all.map((b) => {
        const r = b.getBoundingClientRect();
        return Math.min(r.width, r.height);
    }));
    expect(sizes).toHaveLength(9);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
});
