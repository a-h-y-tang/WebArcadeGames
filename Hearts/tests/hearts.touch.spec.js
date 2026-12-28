// Hearts on a phone. Runs in the "iphone" Playwright project (an iPhone 13
// with a touch screen and no keyboard), so nothing here presses a key: the
// whole game has to be reachable with a finger.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const DEAL = [
    ['2C', '3C', '4C', '5C', '2S', '3S', '4S', '2H', '3H', '4H', '2D', '3D', '4D'],
    ['6C', '7C', '8C', '5S', '6S', '7S', '5H', '6H', '7H', '5D', '6D', '7D', '8D'],
    ['9C', 'TC', 'JC', '8S', '9S', 'TS', '8H', '9H', 'TH', '9D', 'TD', 'JD', 'QD'],
    ['QC', 'KC', 'AC', 'JS', 'QS', 'KS', 'AS', 'JH', 'QH', 'KH', 'AH', 'KD', 'AD'],
];

// Deals an exact hand with the computer players stopped, as the desktop suite does.
async function setupHands(page, hands, options = {}) {
    await page.evaluate(
        ([hands, options]) => {
            startGame();
            aiEnabled = false;
            setupHands(hands, options);
        },
        [hands, options]
    );
}

// Taps one of your own cards by its code, wherever the fan has put it.
async function tapCard(page, code) {
    const spot = await page.evaluate((code) => handCardCentre(code), code);
    if (!spot) throw new Error(`card ${code} is not in your hand`);
    await T.tapCanvas(page, page.locator('#canvas'), spot.x, spot.y);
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

    test('the canvas is sized in whole CSS pixels, so a tap lands where it looks', async ({ page }) => {
        const m = await page.evaluate(() => {
            const c = document.getElementById('canvas');
            const r = c.getBoundingClientRect();
            return { pixels: c.width, css: r.width, height: c.height, cssHeight: r.height };
        });
        expect(m.css).toBeCloseTo(m.pixels, 0);
        expect(m.cssHeight).toBeCloseTo(m.height, 0);
    });

    test('every control is on the page, with no floating button bar', async ({ page }) => {
        // Start, Pass and New are page buttons within reach of a thumb, so the
        // shared bar would only cost the table height.
        await expect(page.locator('#btn-start')).toBeVisible();
        await expect(page.locator('#btn-new')).toBeVisible();
        await expect(page.locator('#tc-bar')).toHaveCount(0);
    });

    test('the keyboard-only hint is replaced by a touch one', async ({ page }) => {
        await expect(page.getByText(/R for a new game/)).toHaveCount(0);
        expect(await page.evaluate(() => TouchControls.options.hint)).toMatch(/tap/i);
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
        expect(slice).toBeGreaterThanOrEqual(30);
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
            if (trickBottom() + L.labelH > handTop) bad.push('your label');
            for (const spot of Object.values(trickSpots())) {
                if (spot.y + L.cardH > handTop) bad.push('a trick card');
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

    test('New game starts over without a keyboard', async ({ page }) => {
        await setupHands(page, DEAL);
        await page.evaluate(() => { scores = [40, 10, 10, 10]; updateHud(); });
        await page.locator('#btn-new').tap();
        expect(await page.evaluate(() => scores)).toEqual([0, 0, 0, 0]);
    });

    test('the level can be changed by touch and is remembered', async ({ page }) => {
        await page.locator('#difficulty').selectOption('sharp');
        expect(await page.evaluate(() => difficulty)).toBe('sharp');
        await page.reload();
        await page.waitForFunction(() => window.TouchControls && window.TouchControls.enabled);
        expect(await page.evaluate(() => difficulty)).toBe('sharp');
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

    test('sideways, the table still fits across and says a turn is better', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(300);
        await T.expectFitsScreen(page);
        await expect(page.locator('#rotate-hint')).toBeVisible();
    });
});
