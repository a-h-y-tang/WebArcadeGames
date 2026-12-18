const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

// Taps a point of the board (1-24) wherever it is drawn, asking the page itself
// for the spot so the test reads the same in either orientation.
async function tapPointN(page, n, slot = 0) {
    const p = await page.evaluate(({ n, slot }) => stackPos(n - 1, slot), { n, slot });
    await T.tapCanvas(page, page.locator('#canvas'), p.x, p.y);
}

// Lays out an exact position with the computer frozen, as the desktop suite does.
async function setup(page, place = {}, player = 'white') {
    await page.evaluate(({ place, player }) => {
        startGame();
        aiEnabled = false;
        pos.pts = new Array(24).fill(0);
        for (const [p, n] of Object.entries(place.w || {})) pos.pts[p - 1] = n;
        for (const [p, n] of Object.entries(place.b || {})) pos.pts[p - 1] = -n;
        pos.barW = place.barW || 0;
        pos.barB = place.barB || 0;
        pos.offW = place.offW || 0;
        pos.offB = place.offB || 0;
        currentPlayer = player;
        state = 'rolling';
        dice = [];
        moves = [];
        selected = null;
        message = '';
        sync();
    }, { place, player });
}

test.describe('Backgammon on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Backgammon'); });

    test('fits the screen, with every control on the page', async ({ page }) => {
        await T.expectPhoneReady(page);
        // Roll, Undo, New and the level are page buttons, not a floating bar,
        // so they cost the board no height and still sit under your thumb.
        for (const id of ['#btn-roll', '#btn-undo', '#btn-new', '#difficulty']) {
            await expect(page.locator(id)).toBeVisible();
        }
        await expect(page.locator('#tc-bar')).toHaveCount(0);
    });

    test('the page is not zoomed out to make itself fit', async ({ page }) => {
        const m = await page.evaluate(() => ({
            scale: window.visualViewport.scale,
            visual: window.visualViewport.width,
            layout: window.innerWidth,
        }));
        expect(m.scale).toBeCloseTo(1, 1);
        expect(m.visual).toBeCloseTo(m.layout, 0);
    });

    test('the keyboard-only hint is replaced by a touch one', async ({ page }) => {
        await expect(page.getByText(/Space rolls/)).toHaveCount(0);
        expect(await page.evaluate(() => TouchControls.options.hint)).toMatch(/tap/i);
    });

    test('a phone held upright gets the upright board', async ({ page }) => {
        expect(await page.evaluate(() => L.portrait)).toBe(true);
    });

    test('the board fills the screen it is given', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, height: r.height, innerH: window.innerHeight };
        });
        // The board is the main thing on the screen, not a thumbnail.
        expect(m.height).toBeGreaterThan(m.innerH * 0.55);
        expect(m.top).toBeGreaterThanOrEqual(0);
        expect(m.bottom).toBeLessThanOrEqual(m.innerH + 1);
    });

    test('the points are big enough to hit with a finger', async ({ page }) => {
        // The board is drawn at 1:1 with the CSS pixels it occupies, so these
        // are the sizes on the glass. A whole point is the hit area, not the
        // checker: a column as wide as colW and as long as the triangle.
        const m = await page.evaluate(() => ({ r: L.r, colW: L.colW, len: L.pointLen }));
        expect(m.r).toBeGreaterThanOrEqual(12);
        expect(m.colW).toBeGreaterThanOrEqual(30);
        expect(m.len).toBeGreaterThanOrEqual(100);
    });

    test('the Start and Roll buttons work by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('rolling');
        await page.locator('#btn-roll').tap();
        await expect.poll(() => page.evaluate(() => moves.length)).toBeGreaterThan(0);
        expect(await page.evaluate(() => state)).toBe('moving');
    });

    test('the New button starts the game over', async ({ page }) => {
        await setup(page, { w: { 1: 1 }, offW: 14 });
        await page.locator('#btn-new').tap();
        await expect.poll(() => page.evaluate(() => pos.offW)).toBe(0);
        await expect.poll(() => page.evaluate(() => pos.pts[5])).toBe(5);
    });

    test('tapping a checker and a point moves it', async ({ page }) => {
        await setup(page, { w: { 6: 5 } });
        await page.evaluate(() => { diceQueue = [1, 2]; rollDice(); });
        await tapPointN(page, 6);
        await expect.poll(() => page.evaluate(() => selected)).toBe(5);
        await tapPointN(page, 4);
        const s = await page.evaluate(() => ({ six: pos.pts[5], four: pos.pts[3] }));
        expect(s.six).toBe(4);
        expect(s.four).toBe(1);
    });

    test('tapping the tray bears a checker off', async ({ page }) => {
        await setup(page, { w: { 3: 2 } });
        await page.evaluate(() => { diceQueue = [3, 3]; rollDice(); });
        await tapPointN(page, 3);
        const t = await page.evaluate(() => traySpot());
        await T.tapCanvas(page, page.locator('#canvas'), t.x, t.y);
        await expect.poll(() => page.evaluate(() => pos.offW)).toBe(1);
    });

    test('the Undo button takes a move back', async ({ page }) => {
        await setup(page, { w: { 6: 5 } });
        await page.evaluate(() => { diceQueue = [1, 1]; rollDice(); });
        await tapPointN(page, 6);
        await tapPointN(page, 5);
        await expect.poll(() => page.evaluate(() => pos.pts[4])).toBe(1);
        await expect(page.locator('#btn-undo')).toBeEnabled();
        await page.locator('#btn-undo').tap();
        await expect.poll(() => page.evaluate(() => pos.pts[4])).toBe(0);
        await expect.poll(() => page.evaluate(() => pos.pts[5])).toBe(5);
    });

    test('the level can be chosen on a phone', async ({ page }) => {
        await page.selectOption('#difficulty', 'gentle');
        expect(await page.evaluate(() => difficulty)).toBe('gentle');
    });

    test('turning the phone sideways switches to the long board and still fits', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(600);
        await T.expectFitsScreen(page);
        expect(await page.evaluate(() => L.portrait)).toBe(false);
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            return { bottom: r.bottom, innerH: window.innerHeight };
        });
        expect(m.bottom).toBeLessThanOrEqual(m.innerH + 1);
    });

    test('sideways, the game says a bigger board is a turn away', async ({ page }) => {
        // Upright there is room for a proper board, so there is nothing to say.
        await expect(page.locator('#rotate-hint')).toBeHidden();
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(600);
        await expect(page.locator('#rotate-hint')).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(600);
        await expect(page.locator('#rotate-hint')).toBeHidden();
    });

    test('and back upright again', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(600);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(600);
        expect(await page.evaluate(() => L.portrait)).toBe(true);
        await T.expectFitsScreen(page);
    });
});
