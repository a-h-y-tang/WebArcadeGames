const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const tapCell = async (page, id, r, c) => {
    const f = await page.evaluate(([row, col]) => centreOf(row, col), [r, c]);
    await T.tapAt(page, page.locator(id), f.x, f.y);
};
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('A Draught of Fishes on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Battleship');
        await page.evaluate(() => { autoStep = false; });
    });

    test('fits the screen, with no talk of keys or clicks', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await expect(page.getByText(/press|click|\bkeys?\b/i).filter({ visible: true })).toHaveCount(0);
    });

    test('lay the shoals, turn one, and cast, all by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => mine.rock.forEach((row) => row.fill(false)));
        await page.locator('#btn-turn').tap();
        await tapCell(page, '#yours', 0, 0);
        expect(await page.evaluate(() => mine.grid[3][0])).toBe(0);
        await page.locator('#btn-shuffle').tap();
        await page.locator('#btn-ready').tap();
        await page.waitForTimeout(80);
        await tapCell(page, '#theirs', 2, 5);
        expect(await page.evaluate(() => [theirs.cast[2][5], theirs.cast.flat().filter(Boolean).length])).toEqual([true, 1]);
    });

    test('squares are big enough for a finger, and nothing overlaps, upright or sideways', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 820, height: 1180 }]) {
            await page.setViewportSize(size);
            for (const phase of ['placing', 'casting']) {
                await page.evaluate((p) => {
                    if (p === 'placing') startGame(12);
                    else { shuffleMine(); ready(); }
                    score = best = 28888;
                    lives = 5;
                    updateHud();
                }, phase);
                await page.waitForTimeout(150);
                await T.expectPhoneReady(page);
                const where = `${size.width}×${size.height} ${phase}`;
                const board = await page.locator(phase === 'placing' ? '#yours' : '#theirs').boundingBox();
                expect(board.width / 10.6, where).toBeGreaterThan(24);
                const parts = await page.locator('.stat, #say, #tools button:visible, canvas:visible, figcaption:visible').all();
                const boxes = await Promise.all(parts.map((p) => p.boundingBox()));
                boxes.forEach((a, i) => {
                    expect(a.x, where).toBeGreaterThanOrEqual(0);
                    expect(a.x + a.width, where).toBeLessThanOrEqual(size.width + 0.5);
                    expect(a.y + a.height, where).toBeLessThanOrEqual(size.height + 0.5);
                    boxes.slice(i + 1).forEach((b, j) => expect(apart(a, b), `parts ${i} and ${i + 1 + j} at ${where}`).toBe(true));
                });
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; endGame(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every button is big enough for a finger', async ({ page }) => {
        const check = async (css) => {
            for (const b of await page.locator(css).all()) {
                const box = await b.boundingBox();
                expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
            }
        };
        await check('#overlay button:visible');
        await page.locator('#btn-start').tap();
        await check('#tools button:visible');
    });
});
