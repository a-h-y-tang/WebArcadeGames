const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Doves to Their Windows on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'AirTrafficControl');
        await page.evaluate(() => { autoStep = false; });
    });

    test('fits the screen, with words for fingers', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('lead a bird home with a finger', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const [from, to] = await page.evaluate(() => {
            const h = evening().homes.find((x) => x.kind === 'dove');
            addBird({ kind: 'dove', x: 100, y: 420 });
            const px = (x, y) => { const p = toPage(x, y); const r = canvas.getBoundingClientRect(); return [(p.x - r.left) / r.width, (p.y - r.top) / r.height]; };
            return [px(100, 420), px(h.x, h.y)];
        });
        await T.drag(page, page.locator('#canvas'), from, to, 12);
        expect(await page.evaluate(() => goingHome(birds[0]))).toBe(true);
        await page.evaluate(() => { arrivals = false; coming = []; for (let i = 0; i < 900; i++) step(1 / 60); });
        expect(await page.evaluate(() => homed)).toBe(1);
    });

    test('a bird is easy to touch: a fingertip away is near enough', async ({ page }) => {
        const css = await page.evaluate(() => grabRadius * (canvas.getBoundingClientRect().height / (upright ? W : H)));
        expect(css).toBeGreaterThanOrEqual(24);
    });

    test('pause and go on by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-pause').tap();
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('the board and the figures fit, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.75);
            for (const id of ['#score', '#homed', '#level', '#lives', '#btn-pause']) {
                const stat = await page.locator(id).boundingBox();
                expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(stat.x + stat.width, `${id} at ${where}`).toBeLessThanOrEqual(size.width);
                expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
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
        const sizes = async (css) => {
            for (const b of await page.locator(css).all()) {
                const box = await b.boundingBox();
                expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
            }
        };
        await sizes('#overlay button:visible');
        await page.locator('#btn-start').tap();
        await sizes('#btn-pause');
    });
});
