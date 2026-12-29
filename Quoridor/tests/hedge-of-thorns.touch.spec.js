const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Hedge of Thorns on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Quoridor');
        await page.evaluate(() => { pace.reply = 1e9; });
    });

    async function begin(page) {
        await page.evaluate(() => newJourney(CLASSIC_FIELD));
    }
    async function tapAt(page, name, r, c, dx = 0, dy = 0) {
        const box = await page.locator('#canvas').boundingBox();
        const p = await page.evaluate(([n, a, b]) => (n === 'square' ? squareCentre : slotCentre)(a, b), [name, r, c]);
        await page.touchscreen.tap(box.x + p.x + dx, box.y + p.y + dy);
    }
    const hedges = (page) => page.evaluate(() => game.pos.hedges.map((h) => h.o + h.r + h.c));
    const held = (page) => page.evaluate(() => ghost && aim + ghost.r + ghost.c);

    async function wholeGameInView(page) {
        const size = page.viewportSize();
        for (const sel of ['#canvas', '.hud', '#tip', '.tools']) {
            const box = await page.locator(sel).boundingBox();
            expect(box.x, sel).toBeGreaterThanOrEqual(0);
            expect(box.y, sel).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width, sel).toBeLessThanOrEqual(size.width);
            expect(box.y + box.height, sel).toBeLessThanOrEqual(size.height);
        }
    }

    test('fits the screen and names no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-help').tap();
        await expect(page.locator('#overlay-text')).not.toContainText(/click|press|key/i);
        await page.locator('#btn-home').tap();
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('#tip')).not.toContainText(/click|press/i);
        await wholeGameInView(page);
    });

    test('tapping a lit square walks there', async ({ page }) => {
        await begin(page);
        await tapAt(page, 'square', 7, 4);
        expect(await page.evaluate(() => cellPlace(game.pos, game.pos.at[YOU]))).toEqual([7, 4]);
    });

    test('a tap shows the hedge, Turn turns it, and Plant plants it', async ({ page }) => {
        await begin(page);
        await expect(page.locator('#btn-plant')).toBeDisabled();
        await tapAt(page, 'slot', 4, 4, 6, 6); // near enough is good enough
        expect(await held(page)).toBe('h44');
        expect(await hedges(page)).toEqual([]);
        await page.locator('#btn-turn').tap();
        expect(await held(page)).toBe('v44');
        await page.locator('#btn-plant').tap();
        expect(await hedges(page)).toEqual(['v44']);
    });

    test('a second tap in the same place plants it, one elsewhere moves it', async ({ page }) => {
        await begin(page);
        await tapAt(page, 'slot', 4, 4);
        await tapAt(page, 'slot', 2, 6);
        expect(await held(page)).toBe('h26');
        expect(await hedges(page)).toEqual([]);
        await tapAt(page, 'slot', 2, 6);
        expect(await hedges(page)).toEqual(['h26']);
    });

    for (const [name, r, c] of [['into place', 3, 5], ['over a square you could walk to', 7, 4]]) {
        test(`a hedge can be dragged ${name}, and letting go does not plant it`, async ({ page }) => {
            await begin(page);
            const box = await page.locator('#canvas').boundingBox();
            const [a, b] = await page.evaluate(([row, col]) => {
                const end = slotCentre(row, col);
                // Well inside the square, which may be walked to.
                return [slotCentre(5, 1), { x: end.x - pitch() * 0.3, y: end.y - pitch() * 0.3 }];
            }, [r, c]);
            const cdp = await page.context().newCDPSession(page);
            const at = (p) => [{ x: box.x + p.x, y: box.y + p.y }];
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(a) });
            for (const t of [0.3, 0.6, 1]) {
                await cdp.send('Input.dispatchTouchEvent', {
                    type: 'touchMove', touchPoints: at({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }),
                });
            }
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await expect.poll(() => held(page)).toBe(`h${r}${c}`);
            expect(await hedges(page)).toEqual([]);
        });
    }

    test('Undo, Hint and Menu all work by touch', async ({ page }) => {
        await begin(page);
        await page.locator('#btn-hint').tap();
        expect(await page.evaluate(() => game.hint)).not.toBeNull();
        await tapAt(page, 'square', 7, 4);
        await page.locator('#btn-undo').tap();
        expect(await page.evaluate(() => cellPlace(game.pos, game.pos.at[YOU]))).toEqual([8, 4]);
        await page.locator('#btn-menu').tap();
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('fits sideways and on a small phone, menus included', async ({ page }) => {
        for (const size of [{ width: 750, height: 342 }, { width: 320, height: 568 }]) {
            await page.setViewportSize(size);
            await page.evaluate(() => showScreen('menu'));
            await page.locator('#btn-scores').scrollIntoViewIfNeeded();
            await expect(page.locator('#btn-scores')).toBeInViewport({ ratio: 1 });
            for (let field = 1; field <= 12; field++) { // each has its own tip, some of them long
                await page.evaluate((f) => newJourney(f), field);
                await page.waitForTimeout(250);
                await wholeGameInView(page);
            }
        }
    });

    test('a name can be typed and saved by touch', async ({ page }) => {
        await page.evaluate(() => { newJourney(1); journey.score = 640; endJourney(); });
        const input = page.locator('#name-input');
        expect(await input.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
        await input.tap();
        await input.fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tbody tr').first()).toContainText('Ruth');
    });
});
