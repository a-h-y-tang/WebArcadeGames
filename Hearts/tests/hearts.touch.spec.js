// Hearts on a phone. Runs in the "iphone" Playwright project (an iPhone 13
// with a touch screen and no keyboard), so nothing here presses a key: the
// whole game has to be reachable with a finger.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { setupHands, cardSpot } = require('./helpers');

const DEAL = [
    ['2C', '3C', '4C', '5C', '2S', '3S', '4S', '2H', '3H', '4H', '2D', '3D', '4D'],
    ['6C', '7C', '8C', '5S', '6S', '7S', '5H', '6H', '7H', '5D', '6D', '7D', '8D'],
    ['9C', 'TC', 'JC', '8S', '9S', 'TS', '8H', '9H', 'TH', '9D', 'TD', 'JD', 'QD'],
    ['QC', 'KC', 'AC', 'JS', 'QS', 'KS', 'AS', 'JH', 'QH', 'KH', 'AH', 'KD', 'AD'],
];

// Taps one of your own cards by its code, wherever the fan has put it.
async function tapCard(page, code) {
    const spot = await cardSpot(page, code);
    await page.touchscreen.tap(spot.x, spot.y);
}

test.describe('Hearts on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Hearts');
    });

    test('fits the screen with no errors', async ({ page }) => {
        await T.expectPhoneReady(page);
    });

    test('the page is not zoomed out to make itself fit', async ({ page }) => {
        // The table sizes itself, so the shared zoom-to-fit is off and the page
        // stays at its natural scale — text keeps its size.
        const m = await page.evaluate(() => ({
            scale: window.visualViewport.scale,
            visual: window.visualViewport.width,
            layout: window.innerWidth,
        }));
        expect(m.scale).toBeCloseTo(1, 1);
        expect(m.visual).toBeCloseTo(m.layout, 0);
    });

    test('the table is drawn in real device pixels, so it is sharp', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return { css: [r.width, r.height], view: [view.w, view.h], ratio: canvas.width / r.width, dpr: devicePixelRatio };
        });
        expect(m.css[0]).toBeCloseTo(m.view[0], 0);
        expect(m.css[1]).toBeCloseTo(m.view[1], 0);
        expect(m.ratio).toBeCloseTo(m.dpr, 1);
    });

    test('every control is on the page, with no floating button bar', async ({ page }) => {
        await expect(page.locator('#btn-start')).toBeVisible();
        await expect(page.locator('#tc-bar')).toHaveCount(0);
        await setupHands(page, DEAL, { phase: 'passing', handNumber: 0 });
        await expect(page.locator('#btn-pass')).toBeVisible();
        await expect(page.locator('#btn-menu')).toBeVisible();
        await expect(page.locator('.help')).toBeHidden();
    });

    test('tapping Start deals a hand', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.waitForFunction(() => state === 'passing' || state === 'playing');
        expect(await page.evaluate(() => hands[0].length)).toBe(13);
    });

    test('the fan gives every card its own tap target', async ({ page }) => {
        await setupHands(page, DEAL);
        // Each card's tap spot must come back as that same card, or a finger
        // aimed at one card would play another.
        const wrong = await page.evaluate(() =>
            hands[0]
                .map(cardName)
                .filter((code) => {
                    const spot = handCardCentre(code);
                    const hit = spot && cardAt(spot.x, spot.y);
                    return !hit || cardName(hit) !== code;
                })
        );
        expect(wrong).toEqual([]);
    });

    test('a tap target is big enough for a finger', async ({ page }) => {
        await setupHands(page, DEAL);
        const slice = await page.evaluate(() => L.spacing);
        expect(slice).toBeGreaterThanOrEqual(44);
    });

    test('nothing is drawn on top of your hand', async ({ page }) => {
        await setupHands(page, DEAL);
        const clash = await page.evaluate(() => {
            const handTop = Math.min(...handLayout().map((s) => s.y));
            const bad = [];
            for (const player of [1, 3]) {
                const stack = sideStack(player);
                if (stack.top + stack.height > handTop) bad.push(`stack ${player}`);
            }
            if (L.youLabelY + L.labelH / 2 > handTop) bad.push('your label');
            for (const spot of Object.values(trickSpots())) {
                if (spot.y + L.trickH > handTop) bad.push('a trick card');
            }
            return bad;
        });
        expect(clash).toEqual([]);
    });

    test('tapping a legal card plays it', async ({ page }) => {
        await setupHands(page, DEAL);
        await tapCard(page, '2C');
        expect(await page.evaluate(() => trick.map((t) => cardName(t.card)))).toEqual(['2C']);
    });

    test('tapping an illegal card does nothing', async ({ page }) => {
        await setupHands(page, DEAL);
        await tapCard(page, '2H');
        expect(await page.evaluate(() => trick.length)).toBe(0);
    });

    test('three taps and the Pass button pass a hand on', async ({ page }) => {
        await setupHands(page, DEAL, { phase: 'passing', handNumber: 0 });
        for (const code of ['2S', '3S', '4S']) await tapCard(page, code);
        expect(await page.evaluate(() => selectedCards)).toEqual(['2S', '3S', '4S']);
        await expect(page.locator('#btn-pass')).toBeEnabled();
        await page.locator('#btn-pass').tap();
        await page.waitForFunction(() => state === 'playing');
        expect(await page.evaluate(() => hands[0].map(cardName))).not.toContain('2S');
        expect(await page.evaluate(() => hands[1].map(cardName))).toContain('2S');
    });

    test('tapping a chosen card again takes it back', async ({ page }) => {
        await setupHands(page, DEAL, { phase: 'passing', handNumber: 0 });
        await tapCard(page, '2S');
        await tapCard(page, '2S');
        expect(await page.evaluate(() => selectedCards)).toEqual([]);
    });

    test('a game can be given up and a new one begun without a keyboard', async ({ page }) => {
        await setupHands(page, DEAL);
        await page.evaluate(() => { scores = [40, 10, 10, 10]; });
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await page.locator('#btn-start').tap(); // yes, give it up
        await page.locator('#btn-next').tap();
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => [table, scores])).toEqual([2, [0, 0, 0, 0]]);
    });

    test('a top five score is signed by touch', async ({ page }) => {
        await page.evaluate(() => {
            startGame(1);
            aiEnabled = false;
            scores = [10, 45, 20, 20];
            finishHand([0, 26, 0, 0]);
            settle();
        });
        await expect(page.locator('#name-form')).toBeVisible();
        // The keyboard must not jump up over the result.
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
        await T.expectFitsScreen(page);
    });

    test('a whole trick can be played with a finger', async ({ page }) => {
        test.setTimeout(30_000);
        await page.evaluate(() => {
            startGame();
            newHand({ skipPass: true });
        });
        await page.waitForFunction(() => state === 'playing' && turn === 0, null, { timeout: 15000 });
        const code = await page.evaluate(() => cardName(legalPlays(0)[0]));
        await tapCard(page, code);
        await page.waitForFunction(() => hands[0].length === 12, null, { timeout: 15000 });
        await page.waitForFunction(() => trick.length === 0 || trick.length === 4, null, { timeout: 15000 });
        await T.expectPhoneReady(page);
    });

    for (const [width, height] of [[844, 390], [667, 375], [568, 320]]) {
        test(`sideways at ${width}x${height} nothing scrolls and the cards are big enough`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await setupHands(page, DEAL, { phase: 'passing', handNumber: 0 });
            await page.waitForFunction((h) => view.h <= h, height);
            await T.expectFitsScreen(page);
            const m = await page.evaluate(() => ({ slice: L.spacing, over: document.documentElement.scrollHeight - innerHeight }));
            expect(m.slice).toBeGreaterThanOrEqual(28);
            expect(m.over).toBeLessThanOrEqual(0);
            await expect(page.locator('#btn-pass')).toBeInViewport({ ratio: 1 });
            await expect(page.locator('#btn-menu')).toBeInViewport({ ratio: 1 });
        });
    }

    test('on the smallest phones nothing scrolls and every menu can be reached', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await page.waitForFunction(() => view.w <= 320);
        for (const button of ['#btn-help', '#btn-home', '#btn-scores', '#btn-home', '#btn-start']) {
            await page.locator(button).tap();
        }
        await T.expectFitsScreen(page);
        const m = await page.evaluate(() => ({ slice: L.spacing, over: document.documentElement.scrollHeight - innerHeight }));
        expect(m.slice).toBeGreaterThanOrEqual(36);
        expect(m.over).toBeLessThanOrEqual(0);
    });
});
