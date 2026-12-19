const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Temple Stones on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TempleStones'); });

    test('fits the screen with touch controls and touch wording', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'c', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press any arrow key or Space/)).toHaveCount(0);
    });

    test('move, rotate, drop and pause with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const x0 = await page.evaluate(() => current.x);
        await T.tapControl(page, 'ArrowLeft');
        await expect.poll(() => page.evaluate(() => current.x)).toBe(x0 - 1);
        await page.evaluate(() => { window.__rot = 0; const f = rotateCurrent; rotateCurrent = () => { __rot++; return f(); }; });
        await T.tapControl(page, 'ArrowUp');
        await expect.poll(() => page.evaluate(() => __rot)).toBe(1);
        const s0 = await page.evaluate(() => score);
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => score)).toBeGreaterThan(s0);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
    });

    test('the Hold button sets a stone aside', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const front = await page.evaluate(() => { spawn('O'); return nextQueue[0]; });
        await T.tapControl(page, 'c');
        await expect.poll(() => page.evaluate(() => held)).toBe('O');
        await expect.poll(() => page.evaluate(() => current.type)).toBe(front);
        await expect.poll(() => page.evaluate(() => holdUsed)).toBe(true);
    });

    test('the well fills the screen it is given and clears the touch bar', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            const bar = document.getElementById('tc-bar').getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, height: r.height, barTop: bar.top, innerH: window.innerHeight };
        });
        // The buttons never cover the well.
        expect(m.bottom).toBeLessThanOrEqual(m.barTop + 1);
        // The well is the main thing on the screen, not a thumbnail.
        expect(m.height).toBeGreaterThan(m.innerH * 0.4);
        expect(m.top).toBeGreaterThanOrEqual(0);
    });

    test('swiping the well moves and drops the stone', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const canvas = page.locator('#canvas');
        const x0 = await page.evaluate(() => current.x);
        await T.swipe(page, canvas, 'right');
        await expect.poll(() => page.evaluate(() => current.x)).toBe(x0 + 1);
        const y0 = await page.evaluate(() => current.y);
        await T.swipe(page, canvas, 'down');
        await expect.poll(() => page.evaluate(() => current.y)).toBeGreaterThan(y0);
    });

    test('turning the phone sideways still fits the screen', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(600);
        await T.expectFitsScreen(page);
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            return { bottom: r.bottom, innerH: window.innerHeight, cell: CELL, min: MIN_CELL };
        });
        expect(m.bottom).toBeLessThanOrEqual(m.innerH + 1);
        expect(m.cell).toBeGreaterThanOrEqual(m.min);
    });

    test('held sideways, the game asks for the phone upright', async ({ page }) => {
        // Upright there is room for the well, so there is nothing to say.
        await expect(page.locator('#rotate-hint')).toBeHidden();
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(600);
        await expect(page.locator('#rotate-hint')).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(600);
        await expect(page.locator('#rotate-hint')).toBeHidden();
    });
});
