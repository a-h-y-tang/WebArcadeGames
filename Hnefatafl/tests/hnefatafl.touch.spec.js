const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Hnefatafl on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Hnefatafl'); });

    test('fits the screen and says tap', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click/i);
    });

    test('tap a gold piece, then a highlighted square, to move', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.waitForFunction(() => state === 'playing' && turn === 'defenders' && !aiPending, null, { timeout: 8000 });
        const size = await page.evaluate(() => SIZE);
        const box = await page.locator('#canvas').boundingBox();
        const at = (c, r) => [box.x + (c + 0.5) * box.width / size, box.y + (r + 0.5) * box.height / size];
        let moved = false;
        for (let r = 0; r < size && !moved; r++) for (let c = 0; c < size && !moved; c++) {
            await page.touchscreen.tap(...at(c, r));
            const h = await page.evaluate(() => highlight.slice(0, 1));
            if (h.length) {
                await page.touchscreen.tap(...at(h[0].c, h[0].r));
                await expect.poll(() => page.evaluate(() => turn !== 'defenders' || aiPending)).toBe(true);
                moved = true;
            }
        }
        expect(moved).toBe(true);
    });

    test('the whole board is on screen, top to bottom', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return {
                top: r.top, bottom: r.bottom, left: r.left, right: r.right,
                h: window.innerHeight, w: window.innerWidth,
                scrollH: document.documentElement.scrollHeight,
            };
        });
        expect(m.top).toBeGreaterThanOrEqual(0);
        expect(m.left).toBeGreaterThanOrEqual(-1);
        expect(m.right).toBeLessThanOrEqual(m.w + 1);
        expect(m.scrollH).toBeLessThanOrEqual(m.h + 1);
    });

    test('the biggest board still fits a phone, with a finger-sized cell', async ({ page }) => {
        await page.selectOption('#variant', 'hnefatafl');
        await page.waitForTimeout(250);
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return {
                cell: CELL, size: SIZE, right: r.right, bottom: r.bottom,
                w: window.innerWidth, h: window.innerHeight,
                scroll: document.documentElement.scrollWidth,
            };
        });
        expect(m.size).toBe(11);
        expect(m.cell).toBeGreaterThanOrEqual(22);
        expect(m.right).toBeLessThanOrEqual(m.w + 1);
        expect(m.scroll).toBeLessThanOrEqual(m.w + 1);
        await T.expectFitsScreen(page);
    });

    test('the level picker is on the page and within reach', async ({ page }) => {
        await page.selectOption('#difficulty', 'jarl');
        expect(await page.evaluate(() => level)).toBe('jarl');
        const box = await page.locator('#difficulty').boundingBox();
        const w = await page.evaluate(() => window.innerWidth);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(w + 1);
        expect(box.height).toBeGreaterThanOrEqual(28);
    });

    test('Undo is a tap away once a move has been made', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.waitForFunction(() => state === 'playing' && turn === 'defenders' && !aiPending, null, { timeout: 8000 });
        await page.evaluate(() => {
            const from = legalMovesFrom(3, 2).length ? { c: 3, r: 2 } : { c: 2, r: 3 };
            const to = legalMovesFrom(from.c, from.r)[0];
            move(from.c, from.r, to.c, to.r);
            refresh();
        });
        const before = await page.evaluate(() => history.length);
        const btn = page.locator('#btn-undo');
        await expect(btn).toBeEnabled();
        const box = await btn.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(36);  // a thumb can hit it
        await btn.tap();
        await expect.poll(() => page.evaluate(() => history.length)).toBeLessThan(before);
        expect(await page.evaluate(() => turn)).toBe('defenders');
    });

    test('turning the phone sideways asks for upright on a big board', async ({ page }) => {
        await page.selectOption('#variant', 'hnefatafl');
        await expect(page.locator('#rotate-hint')).toBeHidden();
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(300);
        await expect(page.locator('#rotate-hint')).toBeVisible();
        await T.expectFitsScreen(page);
    });

    test('no floating button bar covers the board', async ({ page }) => {
        await expect(page.locator('#tc-bar')).toHaveCount(0);
    });
});
