const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Curling on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Curling'); });

    test('fits the screen with aim, power, handle and throw buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'h', ' ']) await expect(T.control(page, k)).toBeVisible();
    });

    test('the sheet fills the screen at full zoom, above the buttons, with nothing to scroll', async ({ page }) => {
        const m = await page.evaluate(() => ({
            innerW: window.innerWidth,
            innerH: window.innerHeight,
            scrollH: document.documentElement.scrollHeight,
            scale: window.visualViewport ? window.visualViewport.scale : 1,
            rect: document.querySelector('#canvas').getBoundingClientRect().toJSON(),
            bar: document.querySelector('#tc-bar').getBoundingClientRect().toJSON(),
        }));
        // The sheet sizes itself, so the shared zoom-to-fit is off and the page
        // is shown at its natural size rather than shrunk to 55 %.
        expect(m.scale, 'the page is not zoomed out').toBeCloseTo(1, 1);
        expect(m.rect.width, 'the sheet uses most of the width').toBeGreaterThanOrEqual(m.innerW * 0.65);
        expect(m.rect.height, 'and most of the height').toBeGreaterThanOrEqual(m.innerH * 0.6);
        expect(m.rect.width, 'the stones are big enough to aim at').toBeGreaterThanOrEqual(240);
        expect(m.rect.height / m.rect.width, 'the sheet keeps its shape').toBeCloseTo(700 / 400, 1);
        expect(m.scrollH, 'the page does not scroll').toBeLessThanOrEqual(m.innerH + 1);
        expect(m.rect.bottom, 'the hack is clear of the buttons').toBeLessThanOrEqual(m.bar.top + 1);
        expect(m.rect.top, 'the house is on screen').toBeGreaterThanOrEqual(-1);
    });

    test('aim by drag or buttons, set power, then throw', async ({ page }) => {
        await T.tapControl(page, ' ');
        await page.waitForFunction(() => playerReady(), null, { timeout: 8000 });
        await T.drag(page, page.locator('#canvas'), [0.5, 0.4], [0.2, 0.3]);
        expect(await page.evaluate(() => aim)).toBeLessThan(0);
        await T.tapControl(page, 'ArrowRight', 3);
        const p0 = await page.evaluate(() => power);
        await T.tapControl(page, 'ArrowUp');
        expect(await page.evaluate(() => power)).toBeGreaterThan(p0);
        const h0 = await page.evaluate(() => handle);
        await T.tapControl(page, 'h');
        expect(await page.evaluate(() => handle)).toBe(-h0);
        const n = await page.evaluate(() => stonesThrown);
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => stonesThrown)).toBe(n + 1);
    });

    test('the level can be picked with a thumb', async ({ page }) => {
        const pick = page.locator('#level');
        await expect(pick).toBeVisible();
        const box = await pick.boundingBox();
        expect(box.height, 'the picker is a comfortable tap target').toBeGreaterThanOrEqual(28);
        await pick.selectOption('championship');
        expect(await page.evaluate(() => level)).toBe('championship');
        await expect(page.locator('#level-name')).toHaveText('Championship');
    });

    test('a sideways phone is asked to turn upright', async ({ page }) => {
        await expect(page.locator('#rotate-hint')).toBeHidden();
        await page.setViewportSize({ width: 844, height: 390 });
        await expect(page.locator('#rotate-hint')).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(page.locator('#rotate-hint')).toBeHidden();
    });

    test('the keyboard help is replaced by touch wording', async ({ page }) => {
        const help = page.locator('.help');
        await expect(help).toContainText(/drag|tap/i);
        await expect(help.locator('kbd').first(), 'no keyboard keys are shown').toBeHidden();
        await expect(page.locator('#overlay-sub')).not.toContainText(/space/i);
    });
});
