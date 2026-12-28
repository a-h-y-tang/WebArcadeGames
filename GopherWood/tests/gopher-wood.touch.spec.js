// Gopher Wood on a phone.
//
// These run in the "iphone" Playwright project: an iPhone 13 screen with a
// touch digitiser and no keyboard at all. Nothing here presses a key - the
// trunk is chopped with the on-screen buttons or by tapping a side of the
// canvas, and the stage read-out has to stay legible on the small screen.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const DIR = 'GopherWood';

/** Lands exactly the planks still owed on the current stage, always on the safe side. */
const clearStage = (page) => page.evaluate(() => {
    const need = LEVELS[level - 1].planks;
    for (let i = planks; i < need; i++) {
        trunk[1].branch = 'none';
        chop('left');
    }
});

test.describe('Gopher Wood on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, DIR); });

    test('fits the screen with chop buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight']) await expect(T.control(page, k)).toBeVisible();
    });

    test('the trunk and the read-outs fit the screen without scrolling', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            const bar = document.getElementById('tc-bar');
            return {
                top: r.top,
                bottom: r.bottom,
                height: r.height,
                scrollHeight: document.documentElement.scrollHeight,
                innerHeight: window.innerHeight,
                barTop: bar ? bar.getBoundingClientRect().top : Infinity,
            };
        });
        expect(m.scrollHeight, 'no vertical scrolling').toBeLessThanOrEqual(m.innerHeight + 1);
        expect(m.top, 'the top of the trunk is on screen').toBeGreaterThanOrEqual(-1);
        expect(m.bottom, 'the foot of the trunk is on screen').toBeLessThanOrEqual(m.innerHeight + 1);
        expect(m.height, 'the trunk is still worth looking at').toBeGreaterThan(200);
        expect(m.bottom, 'the chop buttons do not cover the trunk').toBeLessThanOrEqual(m.barTop + 1);
    });

    test('the stage name, reference and plank count are all on screen', async ({ page }) => {
        for (const id of ['#level-name', '#level-ref', '#level-count', '#planks']) {
            await expect(page.locator(id)).toBeVisible();
        }
        await expect(page.locator('#level-count')).toHaveText('Stage 1 of 12');
    });

    test('tapping a side or a chop button chops there', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { trunk[1].branch = 'left'; });
        await T.tapAt(page, page.locator('#canvas'), 0.85, 0.7);
        expect(await page.evaluate(() => player.side)).toBe('right');
        await page.evaluate(() => { trunk[1].branch = 'right'; });
        await T.tapControl(page, 'ArrowLeft');
        expect(await page.evaluate(() => player.side)).toBe('left');
    });

    test('a stage can be cleared and carried on by touch alone', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await clearStage(page);
        expect(await page.evaluate(() => state)).toBe('cleared');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);

        await T.tapControl(page, 'ArrowRight');
        expect(await page.evaluate(() => level)).toBe(2);
        await expect(page.locator('#level-count')).toHaveText('Stage 2 of 12');
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
    });

    test('the hint speaks of taps rather than keys', async ({ page }) => {
        const hint = await page.locator('#controls-hint').innerText();
        expect(hint).toMatch(/tap/i);
    });
});
