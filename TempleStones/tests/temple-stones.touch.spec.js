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
        await expect.poll(() => page.evaluate(() => current.x)).toBeGreaterThan(x0);
        const y0 = await page.evaluate(() => current.y);
        await T.swipe(page, canvas, 'down');
        await expect.poll(() => page.evaluate(() => current.y)).toBeGreaterThan(y0);
    });

    test('a finger drags the stone a square at a time, and a tap turns it', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { cancelAnimationFrame(animId); spawn('T'); });
        const canvas = page.locator('#canvas');
        const before = await page.evaluate(() => ({ x: current.x, m: JSON.stringify(current.matrix) }));
        await T.drag(page, canvas, [0.55, 0.5], [0.24, 0.5]); // three squares and a little
        expect(await page.evaluate(() => ({ x: current.x, m: JSON.stringify(current.matrix) }))).toEqual({ x: before.x - 3, m: before.m });
        await T.tapAt(page, canvas, 0.5, 0.5);
        expect(await page.evaluate(() => JSON.stringify(current.matrix))).not.toBe(before.m);
    });

    test('a drag that lands one stone does not carry on to the next', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { cancelAnimationFrame(animId); spawn('O'); });
        const box = await page.locator('#canvas').boundingBox();
        const y = await page.evaluate(({ x, top, cell }) => {
            const send = (type, dy) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: x, clientY: top + dy }));
            send('pointerdown', 0);
            send('pointermove', cell * 3);
            hardDrop();
            const start = current.y;
            send('pointermove', cell * 9);
            send('pointerup', cell * 9);
            return current.y - start;
        }, { x: box.x + 50, top: box.y + 5, cell: box.width / 10 });
        expect(y).toBe(0);
    });

    // Phones upright and on their sides, down to the smallest still in use.
    for (const [w, h] of [[390, 664], [360, 640], [320, 568], [430, 932], [768, 1024], [844, 390], [740, 320], [568, 320], [1024, 768]]) {
        test(`the well, panels and buttons keep clear of each other at ${w} by ${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(400);
            await page.locator('#btn-start').tap();
            await page.evaluate(() => { cancelAnimationFrame(animId); holdPiece(); level = 20; score = 1234567; updateHud(); fitBoard(); });
            const m = await page.evaluate(() => {
                const rect = (el) => el.getBoundingClientRect();
                const boxes = [...document.querySelectorAll('.board-wrap, .stat, .course-line, .box')].map(rect);
                const buttons = [...document.querySelectorAll('#tc-bar .tc-btn')].map(rect);
                const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
                const all = [...boxes, ...buttons];
                return {
                    outside: all.filter((b) => b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1).length,
                    hits: all.flatMap((a, i) => all.slice(i + 1).filter((b) => hit(a, b))).length,
                    smallest: Math.min(...buttons.map((b) => Math.min(b.width, b.height))),
                    cell: CELL,
                };
            });
            expect(m.outside).toBe(0);
            expect(m.hits).toBe(0);
            expect(m.smallest).toBeGreaterThanOrEqual(44);
            expect(m.cell).toBeGreaterThanOrEqual(13);
        });
    }

    test('sign a top five score by touch and find it from the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 900; endGame(); });
        await expect(page.locator('#name-input')).not.toBeFocused(); // no keyboard over the score
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Miriam');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores')).toContainText('Miriam');
    });

    test('every menu button is big enough for a finger and on the screen', async ({ page }) => {
        await page.evaluate(() => { startGame(); score = 900; endGame(); });
        for (const [w, h] of [[390, 664], [320, 568], [568, 320]]) {
            await page.setViewportSize({ width: w, height: h });
            for (const b of await page.locator('#overlay button:visible').all()) {
                await b.scrollIntoViewIfNeeded();
                const box = await b.boundingBox();
                expect(box.height).toBeGreaterThanOrEqual(44);
                expect(box.x).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width).toBeLessThanOrEqual(w);
                await expect(b).toBeInViewport({ ratio: 1 });
            }
        }
    });
});
