// Gopher Wood on a phone, upright and sideways, played by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { begin, clearStage, settled } = require('./helpers');

const noBranch = (page) => page.evaluate(() => { game.trunk[1] = 'none'; });
const pad = (page, side) => page.locator(`#chop-${side}`);

test.beforeEach(({ page }) => T.openGame(page, 'GopherWood'));

test('is ready for a phone', async ({ page }) => {
    await T.expectPhoneReady(page);
    await expect(page.locator('#controls-hint')).toBeHidden();
});

for (const [name, size] of [['upright', null], ['sideways', { width: 750, height: 342 }]]) {
    test(`${name}: everything is on the screen and nothing covers Noah`, async ({ page }) => {
        if (size) await page.setViewportSize(size);
        await page.locator('#btn-start').tap();
        const m = await page.evaluate(() => {
            const box = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
            const c = box('#canvas');
            const middle = c.left + c.width / 2;
            return {
                left: box('#chop-left'), right: box('#chop-right'), menu: box('#btn-menu'), canvas: c,
                noah: [middle - 115 * view.scale, middle + 115 * view.scale],
                inner: [innerWidth, innerHeight],
                scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
            };
        });
        expect(m.scroll[0]).toBeLessThanOrEqual(m.inner[0]);
        expect(m.scroll[1]).toBeLessThanOrEqual(m.inner[1]);
        for (const b of [m.left, m.right, m.menu]) {
            expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
            expect(b.left).toBeGreaterThanOrEqual(0);
            expect(b.right).toBeLessThanOrEqual(m.inner[0]);
            expect(b.bottom).toBeLessThanOrEqual(m.inner[1]);
        }
        const beside = m.left.right <= m.noah[0] && m.right.left >= m.noah[1];
        const below = m.left.top >= m.canvas.bottom - 1;
        expect(beside || below).toBe(true);
    });
}

test('the buttons and both halves of the picture chop', async ({ page }) => {
    await page.locator('#btn-start').tap();
    await begin(page);
    const taps = [
        [() => pad(page, 'right').tap(), 'right'],
        [() => pad(page, 'left').tap(), 'left'],
        [() => T.tapAt(page, page.locator('#canvas'), 0.85, 0.5), 'right'],
        [() => T.tapAt(page, page.locator('#canvas'), 0.15, 0.5), 'left'],
    ];
    for (const [i, [tap, side]] of taps.entries()) {
        await noBranch(page);
        await tap();
        expect(await page.evaluate(() => [game.side, game.cut])).toEqual([side, i + 1]);
    }
});

test('the second thumb chops while the first is still down', async ({ page }) => {
    await begin(page);
    await page.evaluate(() => { game.trunk = game.trunk.map(() => 'none'); });
    await T.touchDown(page, pad(page, 'left'), 1);
    await T.touchDown(page, pad(page, 'right'), 2);
    await T.touchUp(page, 2);
    await T.touchUp(page, 1);
    expect(await page.evaluate(() => [game.side, game.cut])).toEqual(['right', 2]);
});

test('a stage, the next one, a name and the list, all by touch', async ({ page }) => {
    await begin(page);
    await clearStage(page);
    await settled(page);
    await page.locator('#btn-start').tap();
    expect(await page.evaluate(() => game.stage)).toBe(1);
    await page.evaluate(() => { game.trunk[1] = 'left'; });
    await pad(page, 'left').tap();
    await settled(page);
    await page.locator('#name-input').fill('Shem');
    await page.locator('#name-form button').tap();
    await expect(page.locator('#scores .mine')).toContainText('Shem');
    await page.locator('#btn-home').tap();
    await page.locator('#btn-scores').tap();
    await expect(page.locator('#scores')).toContainText('Shem');
});
