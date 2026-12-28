const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

// Tap a point given in world units (8 to a cell).
async function tapWorld(page, x, y) {
    await T.tapAt(page, page.locator('#canvas'), x / 640, y / 480);
}

async function onScreen(page, sel) {
    const v = page.viewportSize();
    const b = await page.locator(sel).boundingBox();
    expect(b.x, sel).toBeGreaterThanOrEqual(0);
    expect(b.y, sel).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, sel).toBeLessThanOrEqual(v.width + 1);
    expect(b.y + b.height, sel).toBeLessThanOrEqual(v.height + 1);
    return b;
}

const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.describe('Flock to the Fold on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'FlockToTheFold'); });

    test('fits the screen with its own buttons and no keyboard wording', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['p', 'r', 'f', ' ']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.locator('body')).not.toContainText(/click|Press /i);
        expect(await page.evaluate(() => window.visualViewport.scale)).toBeCloseTo(1, 1);
    });

    for (const [name, size] of [['upright', null], ['sideways', { width: 750, height: 342 }]]) {
        test(`held ${name}, nothing is off screen or under the buttons`, async ({ page }) => {
            if (size) {
                await page.setViewportSize(size);
                await page.waitForTimeout(500);
            }
            const board = await onScreen(page, '#canvas');
            expect(size ? board.height / size.height : board.width / 390).toBeGreaterThan(0.85);
            const parts = [board];
            for (const s of ['.stats', '.abilities', '#tip']) parts.push(await onScreen(page, s));
            for (const k of ['p', 'r', 'f', ' ']) {
                const b = await T.control(page, k).boundingBox();
                for (const p of parts) expect(overlap(b, p), k).toBe(false);
            }
        });
    }

    test('the hillside picker is big enough to tap and fits on the card', async ({ page }) => {
        const card = await page.locator('#overlay').boundingBox();
        for (const b of await page.locator('#picker button').all()) {
            const r = await b.boundingBox();
            expect(r.width).toBeGreaterThanOrEqual(40);
            expect(r.height).toBeGreaterThanOrEqual(32);
            expect(r.y).toBeGreaterThanOrEqual(card.y);
            expect(r.y + r.height).toBeLessThanOrEqual(card.y + card.height + 1);
        }
    });

    test('hold the hillside still, pick an ability and tap near a sheep', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.waitForFunction(() => critters.length > 0);
        await T.tapControl(page, ' ');
        expect(await page.evaluate(() => still)).toBe(true);
        await page.locator('.ability[data-ability="blocker"]').tap();
        const c = await page.evaluate(() => ({ x: critters[0].x * CELL + 4, y: critters[0].y * CELL }));
        // a fingertip lands about 18 px off
        await tapWorld(page, c.x + 18 * (640 / 374), c.y);
        expect(await page.evaluate(() => critters[0].ability)).toBe('blocker');
        await T.tapControl(page, ' ');
        expect(await page.evaluate(() => still)).toBe(false);
    });

    test('pause, resume, run fast and restart', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.tapControl(page, 'p');
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
        await T.tapControl(page, 'f');
        expect(await page.evaluate(() => speed)).toBe(3);
        await page.waitForFunction(() => spawned > 1);
        await T.tapControl(page, 'r');
        expect(await page.evaluate(() => spawned)).toBeLessThan(2);
    });

    test('a lost hillside can be retried from the card', async ({ page }) => {
        await page.evaluate(() => {
            startLevel(2);
            critters.length = 0;
            spawned = totalCritters;
            simStep();
        });
        await expect(page.locator('#overlay')).not.toContainText(/Press|click/i);
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });
});
