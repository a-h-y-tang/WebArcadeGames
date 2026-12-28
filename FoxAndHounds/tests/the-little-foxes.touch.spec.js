const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Taps square (r, c) with a finger. */
async function tapCell(page, { r, c }) {
    const f = await page.evaluate(([r, c]) => {
        const p = cellCentre(r, c);
        return [p.x / viewSize, p.y / viewSize];
    }, [r, c]);
    await T.tapAt(page, page.locator('#canvas'), f[0], f[1]);
}

/** Plays the current night to the end by finger. */
async function playByTouch(page) {
    while (await page.evaluate(() => state === 'playing')) {
        await page.waitForFunction(() => state !== 'playing' || turn === you);
        const m = await page.evaluate(() => (state === 'playing' ? bestMove(position()) : null));
        if (!m) break;
        if (await page.evaluate(() => you === 'hounds')) await tapCell(page, m.from);
        await tapCell(page, m.to);
    }
}

test.describe('The Little Foxes on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'FoxAndHounds'); });

    test('fills the screen without the page being zoomed out', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.tcScale))).toBe(1);
        expect(await page.evaluate(() => canvas.getBoundingClientRect().width / innerWidth)).toBeGreaterThan(0.85);
    });

    test('every square and button is big enough for a finger', async ({ page }) => {
        const m = await page.evaluate(() => {
            startNight(1);
            return {
                cell: cellCentre(0, 1).x - cellCentre(0, 0).x,
                tools: [...document.querySelectorAll('.tools button')].map(b => b.getBoundingClientRect().height),
            };
        });
        expect(m.cell).toBeGreaterThanOrEqual(44);
        for (const h of m.tools) expect(h).toBeGreaterThanOrEqual(44);
    });

    test('both sides can be played and won by touch', async ({ page }) => {
        test.setTimeout(30_000);
        await page.evaluate(() => { replyDelay = 50; });
        await page.locator('#btn-start').tap();
        for (const side of ['hounds', 'fox']) {
            expect(await page.evaluate(() => you)).toBe(side);
            await playByTouch(page);
            await expect(page.locator('#overlay-stars')).toHaveText('★★★');
            await expect(page.locator('#overlay')).toBeVisible();
            await page.locator('#btn-start').tap();
        }
        expect(await page.evaluate(() => mode.night)).toBe(3);
    });

    test('undo, hint, restart and menu all work by touch', async ({ page }) => {
        await page.evaluate(() => { replyDelay = 5000; startNight(2); });
        await page.locator('#btn-hint').tap();
        await tapCell(page, await page.evaluate(() => hint.to));
        expect(await page.evaluate(() => past.length)).toBe(1);
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#helps')).toHaveText('2');
        await page.locator('#btn-restart').tap();
        await expect(page.locator('#helps')).toHaveText('0');
        await page.locator('#btn-menu').tap();
        await expect(page.locator('#nights')).toBeVisible();
    });

    test('no keyboard or mouse wording is shown', async ({ page }) => {
        expect(await page.locator('body').innerText()).not.toMatch(/\b(press|enter|arrow|click)/i);
    });
});

test.describe('turned sideways', () => {
    test.use({ viewport: { width: 750, height: 342 } });
    test('the board and the buttons sit side by side and both fit', async ({ page }) => {
        await T.openGame(page, 'FoxAndHounds');
        await T.expectPhoneReady(page);
        await page.evaluate(() => startNight(2));
        await page.waitForTimeout(300);
        const m = await page.evaluate(() => {
            const c = canvas.getBoundingClientRect(), t = document.querySelector('.tools').getBoundingClientRect();
            return { bottom: c.bottom, right: c.right, height: c.height, left: t.left, tb: t.bottom, h: innerHeight };
        });
        expect(m.bottom).toBeLessThanOrEqual(m.h);
        expect(m.tb).toBeLessThanOrEqual(m.h);
        expect(m.left).toBeGreaterThanOrEqual(m.right);
        expect(m.height).toBeGreaterThan(m.h * 0.8);
        await tapCell(page, await page.evaluate(() => bestMove(position()).to));
        expect(await page.evaluate(() => past.length)).toBeGreaterThan(0);
    });
});
