const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'p'];
const FIGURES = ['#score', '#level', '#tries', '#strength', '#down', '#across', '#lean'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Stork in the Heaven on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'LunarLander'); });

    test('fits the screen with lean, beat and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('leans and beats while the buttons are held, both at once', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { phase = 'fly'; });
        await T.touchDown(page, T.control(page, 'ArrowLeft'), 1);
        await T.touchDown(page, T.control(page, 'ArrowUp'), 2);
        await page.waitForTimeout(300);
        const [angle, strength] = await page.evaluate(() => [stork.angle, stork.strength]);
        await T.touchUp(page, 1);
        await T.touchUp(page, 2);
        expect(angle).toBeLessThan(0);
        expect(strength).toBeLessThan(1000);
    });

    test('pauses and goes on', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('the sky, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { Object.assign(stork, { vx: 0.25, vy: 0.25, angle: 1.5 }); score = 4321; updateHud(); });
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const sky = await page.locator('#canvas').boundingBox();
            expect(sky.y, where).toBeGreaterThanOrEqual(0);
            expect(sky.y + sky.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(sky.width, where).toBeGreaterThan(Math.min(size.width, size.height) * 0.8);
            const buttons = await Promise.all(BUTTONS.map((k) => T.control(page, k).boundingBox()));
            const stats = await Promise.all(FIGURES.map((id) => page.locator(id).boundingBox()));
            buttons.forEach((b, i) => {
                expect(apart(b, sky), `${BUTTONS[i]} and the sky at ${where}`).toBe(true);
                stats.forEach((s, j) => expect(apart(b, s), `${BUTTONS[i]} and ${FIGURES[j]} at ${where}`).toBe(true));
            });
            stats.forEach((s, j) => {
                expect(s.x, `${FIGURES[j]} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(s.x + s.width, `${FIGURES[j]} at ${where}`).toBeLessThanOrEqual(size.width);
                expect(apart(sky, s), `${FIGURES[j]} and the sky at ${where}`).toBe(true);
                stats.slice(j + 1).forEach((o, k) => expect(apart(s, o), `${FIGURES[j]} and ${FIGURES[j + 1 + k]} at ${where}`).toBe(true));
            });
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; endGame(false); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
