const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowLeft', 'ArrowRight', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('On His Way Rejoicing on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'TurboRacer');
        await page.evaluate(() => { autoStep = false; });
    });

    const ride = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await page.evaluate(() => { spawnTimer = Infinity; });
    };
    const advance = (page, ms) => page.evaluate((n) => { for (let t = 0; t < n; t += 10) step(10); }, ms);

    test('fits the screen with steering and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.locator('#btn-pause')).toBeHidden();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('steer, pause and go on with the buttons', async ({ page }) => {
        await ride(page);
        for (const [key, way] of [['ArrowLeft', -1], ['ArrowRight', 1]]) {
            await page.evaluate(() => { player.x = 176; });
            await T.touchDown(page, T.control(page, key));
            await expect.poll(() => page.evaluate(() => keys.left || keys.right)).toBe(true);
            await advance(page, 100);
            await T.touchUp(page);
            await expect.poll(() => page.evaluate(() => keys.left || keys.right)).toBe(false);
            expect(await page.evaluate(() => player.x - 176)).toBeCloseTo(34 * way, 5);
        }
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('a finger on the road draws the chariot to it', async ({ page }) => {
        await ride(page);
        const box = await page.locator('#canvas').boundingBox();
        const s = await page.context().newCDPSession(page);
        const touch = (type, x) => s.send('Input.dispatchTouchEvent', {
            type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * x, y: box.y + box.height * 0.7, id: 5 }],
        });
        await touch('touchStart', 0.5);
        for (let i = 1; i <= 8; i++) await touch('touchMove', 0.5 + i * 0.03);
        await expect.poll(() => page.evaluate(() => steer)).toBeGreaterThan(290);
        await advance(page, 600);
        expect(await page.evaluate(() => player.x + player.w / 2)).toBeCloseTo(296, -1);
        await touch('touchEnd');
        await expect.poll(() => page.evaluate(() => steer)).toBe(null);
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await ride(page);
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 480, height: 470 }, { width: 460, height: 440 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.width / board.height, where).toBeCloseTo(2 / 3, 2);
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.5);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#level', '#lives']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    for (const size of [{ width: 480, height: 470 }, { width: 500, height: 480 }]) {
        test(`the board keeps its shape when opened at ${size.width}×${size.height}`, async ({ page }) => {
            await page.setViewportSize(size);
            await page.reload();
            await page.waitForTimeout(400);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.width / board.height).toBeCloseTo(2 / 3, 2);
        });
    }

    test('the best score can be seen on the menu, sideways too', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('turboRacerBest', '4820'));
        await page.setViewportSize({ width: 750, height: 342 });
        await page.reload();
        await expect(page.locator('#overlay-score')).toHaveText('Best: 4820 pts');
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await ride(page);
        await page.evaluate(() => { score = 1234; endGame(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Philip');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Philip']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
