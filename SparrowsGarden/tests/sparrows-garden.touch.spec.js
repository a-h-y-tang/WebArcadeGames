// Sparrow's Garden on a phone. Runs in the "iphone" Playwright project — an
// iPhone 13 with a touch screen and no keyboard — so everything here is done
// with the on-screen d-pad, swipes and taps.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

test.describe("Sparrow's Garden on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            try { localStorage.removeItem('sparrows-garden-best'); } catch (e) {}
        });
        await T.openGame(page, 'SparrowsGarden');
    });

    test('the whole garden fits the screen with no errors', async ({ page }) => {
        await T.expectPhoneReady(page);
    });

    test('there is a d-pad and a pause button', async ({ page }) => {
        for (const key of ARROWS) await expect(T.control(page, key)).toBeVisible();
        await expect(T.control(page, 'p')).toBeVisible();
    });

    test('the on-screen wording talks about tapping, not about a keyboard', async ({ page }) => {
        const rules = await page.locator('#rules').innerText();
        expect(rules).not.toMatch(/W A S D|WASD/i);
        expect(rules.toLowerCase()).toMatch(/tap|swipe/);
        // The overlay invites a touch rather than a key press.
        const sub = await page.locator('#overlay-sub').innerText();
        expect(sub).not.toMatch(/\bpress\b/i);
    });

    test('tapping the overlay starts the game', async ({ page }) => {
        await T.tapAt(page, page.locator('#overlay'), 0.5, 0.2);
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
    });

    test('the Start button starts the game', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('each d-pad arrow asks the sparrow to hop that way', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await page.evaluate(() => stopLoop());

        const want = async (key) => {
            await T.tapControl(page, key);
            return page.evaluate(() => [player.want.dr, player.want.dc]);
        };
        expect(await want('ArrowLeft')).toEqual([0, -1]);
        expect(await want('ArrowRight')).toEqual([0, 1]);
        expect(await want('ArrowUp')).toEqual([-1, 0]);
        expect(await want('ArrowDown')).toEqual([1, 0]);
    });

    test('the d-pad actually moves the sparrow along the path', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        const before = await page.evaluate(() => ({ r: player.r, c: player.c }));
        await T.tapControl(page, 'ArrowLeft');
        await expect
            .poll(() => page.evaluate(() => player.c), { timeout: 4000 })
            .toBeLessThan(before.c);
        expect(await page.evaluate(() => player.r)).toBe(before.r);
    });

    test('a swipe across the garden steers the sparrow', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await page.evaluate(() => stopLoop());
        await T.swipe(page, page.locator('#canvas'), 'left');
        expect(await page.evaluate(() => [player.want.dr, player.want.dc])).toEqual([0, -1]);
        await T.swipe(page, page.locator('#canvas'), 'up');
        expect(await page.evaluate(() => [player.want.dr, player.want.dc])).toEqual([-1, 0]);
    });

    test('the pause button pauses and resumes', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('the Pause button under the garden works too', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await page.locator('#btn-pause').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
    });

    test('pecking a seed by touch scores', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await T.tapControl(page, 'ArrowLeft');
        await expect.poll(() => page.evaluate(() => score), { timeout: 4000 }).toBeGreaterThan(0);
    });

    test('the HUD and the garden name stay on screen', async ({ page }) => {
        for (const id of ['#score', '#best', '#lives', '#level', '#seeds', '#garden-name']) {
            await expect(page.locator(id)).toBeVisible();
        }
        const width = await page.evaluate(() => window.innerWidth);
        for (const id of ['#hud', '#garden-name', '#canvas-wrapper', '#controls']) {
            const box = await page.locator(id).boundingBox();
            expect(box.x, id + ' starts on screen').toBeGreaterThanOrEqual(-1);
            expect(box.x + box.width, id + ' ends on screen').toBeLessThanOrEqual(width + 1);
        }
    });

    test('the restart button lays out a fresh first garden', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await page.evaluate(() => { stopLoop(); level = 4; buildGarden(); });
        await page.locator('#btn-restart').tap();
        const res = await page.evaluate(() => ({ level, name: gardenName, want: GARDENS[0].name }));
        expect(res.level).toBe(1);
        expect(res.name).toBe(res.want);
    });

    test('the garden is still playable turned on its side', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(700);
        await T.expectFitsScreen(page);
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('the whole garden is above the fold on its side', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(700);
        const m = await page.evaluate(() => {
            const r = document.querySelector('canvas').getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, height: window.innerHeight };
        });
        expect(m.top).toBeGreaterThanOrEqual(0);
        expect(m.bottom, 'the bottom of the garden is on screen').toBeLessThanOrEqual(m.height);
    });
});
