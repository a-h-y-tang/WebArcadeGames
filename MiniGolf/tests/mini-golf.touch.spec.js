// The game on a phone, played by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.beforeEach(async ({ page }) => { await T.openGame(page, 'MiniGolf'); });

test('fits the screen and does not talk of keys', async ({ page }) => {
    await T.expectPhoneReady(page);
    await expect(page.locator('body')).not.toContainText(/press|click|WASD/i);
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    await expect(page.locator('#controls-hint')).toBeHidden();
});

test('pull back and let go to putt', async ({ page }) => {
    await page.locator('#btn-start').tap();
    await T.drag(page, page.locator('#canvas'), [0.5, 0.6], [0.5, 0.8]);
    await expect.poll(() => page.evaluate(() => game.strokes)).toBe(1);
    await expect.poll(() => page.evaluate(() => game.ball.y)).toBeLessThan(400);
});

test('or aim with the buttons, which turn on while held', async ({ page }) => {
    await page.locator('#btn-start').tap();
    const a = await page.evaluate(() => aim.angle);
    await page.locator('#btn-left').tap();
    const one = await page.evaluate(() => aim.angle);
    expect(one).toBeLessThan(a);
    await T.hold(page, page.locator('#btn-left'), 900);
    expect(await page.evaluate(() => aim.angle)).toBeLessThan(one - 0.1);
    await page.locator('#btn-putt').tap();
    await expect.poll(() => page.evaluate(() => game.strokes)).toBe(1);
});

test('buttons are big enough for a finger', async ({ page }) => {
    await page.locator('#btn-start').tap();
    for (const b of await page.locator('#game button').all()) {
        const box = await b.boundingBox();
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
});

test('held sideways it still fits and plays', async ({ page }) => {
    await page.setViewportSize({ width: 750, height: 342 });
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    const box = await page.locator('#canvas').boundingBox();
    expect(box.height).toBeGreaterThan(320);
    expect(box.y + box.height).toBeLessThanOrEqual(342);
    await T.drag(page, page.locator('#canvas'), [0.5, 0.5], [0.5, 0.7]);
    await expect.poll(() => page.evaluate(() => game.strokes)).toBe(1);
});

test('a round can be finished, and a name saved, by touch', async ({ page }) => {
    await page.locator('#btn-start').tap();
    await page.evaluate(() => {
        Object.assign(game, { hole: 11, card: Array(11).fill(3), strokes: 2 });
        placeBall(HOLES[11].cup.x + 15, HOLES[11].cup.y);
        aim = { angle: Math.PI, power: 0.2 };
    });
    await page.locator('#btn-putt').tap();
    await expect(page.locator('#name-form')).toBeVisible();
    await page.waitForTimeout(700);
    await page.locator('#name-input').fill('Naomi');
    await page.locator('#name-form button').tap();
    await expect(page.locator('#scores .mine')).toContainText('Naomi');
});
