const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe("Jacob's Ladder on a phone", () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'JacobsLadder'); });

    test('fits the screen without keyboard wording', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/Space/);
    });

    test('the Roll button rolls', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => phase)).toBe('playing');
        await page.locator('#btn-roll').tap();
        await expect.poll(() => page.evaluate(() => lastRoll)).toBeGreaterThan(0);
    });

    async function layout(page) {
        return page.evaluate(() => {
            const c = canvas.getBoundingClientRect(), b = btnRoll.getBoundingClientRect();
            return {
                iw: innerWidth, ih: innerHeight, w: c.width, top: c.top, bottom: c.bottom,
                sh: document.documentElement.scrollHeight, backing: canvas.width,
                rollH: b.height, rollBottom: b.bottom,
                overlap: b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top,
            };
        });
    }

    test('portrait: the board fills the width and stays sharp', async ({ page }) => {
        const r = await layout(page);
        expect(r.iw).toBe(390);                             // not zoomed out
        expect(r.w).toBeGreaterThan(r.iw * 0.9);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.backing).toBeGreaterThan(r.w * 1.9);
        expect(r.rollH).toBeGreaterThanOrEqual(44);
    });

    test('landscape: the Roll button sits beside the board', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(400);
        await T.expectFitsScreen(page);
        const r = await layout(page);
        expect(r.overlap).toBe(false);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.rollBottom).toBeLessThanOrEqual(r.ih);
        expect(r.w).toBeGreaterThan(280);
    });

    for (const [w, h] of [[390, 664], [750, 342]]) {
        test(`the menu and result fit on the board at ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(300);
            const spill = () => page.evaluate(() => {
                const o = overlay.getBoundingClientRect();
                return [...overlay.children].map((c) => c.getBoundingClientRect())
                    .filter((r) => r.height && (r.top < o.top || r.bottom > o.bottom || r.left < o.left || r.right > o.right)).length;
            });
            expect(await spill()).toBe(0);
            await page.evaluate(() => { startGame(); positions[0] = 97; forcedRolls = [3]; takeTurn(); settle(); });
            expect(await spill()).toBe(0);
        });
    }

    test('choosing a board by touch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('jacobs-ladder-unlocked', '4'));
        await page.reload();
        await page.waitForTimeout(300);
        await page.locator('#btn-prev').tap();
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => [phase, stage])).toEqual(['playing', 3]);
    });

    test('no message mentions a key', async ({ page }) => {
        const seen = [];
        const look = async () => { await page.waitForTimeout(50); seen.push(await page.locator('body').innerText()); };
        await look();
        await page.evaluate(() => startGame()); await look();
        await page.evaluate(() => { forcedRolls = [2]; takeTurn(); settle(); }); await look();
        await page.evaluate(() => { startGame(); positions[0] = 97; forcedRolls = [3]; takeTurn(); settle(); }); await look();
        expect(seen.join('\n')).not.toMatch(/press|space\b|enter\b|arrow/i);
    });
});
