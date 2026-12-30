const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowUp', 'ArrowDown', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
const batY = (page) => page.evaluate(() => you.y);

test.describe('Streets of the City on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Pong'); });

    test('fits the screen with up, down and pause, and speaks of touch', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('hold a button to move, pause, and go on', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const y = await batY(page);
        await T.hold(page, T.control(page, 'ArrowDown'), 200);
        expect(await batY(page)).toBeGreaterThan(y);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('the bat moves as far as a finger does, from wherever it is put down', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        const canvas = page.locator('#canvas');
        const y = await batY(page);
        await T.drag(page, canvas, [0.6, 0.9], [0.6, 0.7]);
        expect(await batY(page)).toBeCloseTo(y - 0.2 * 532, -1);
        await T.drag(page, canvas, [0.2, 0.1], [0.2, 0.2]);
        expect(await batY(page)).toBeCloseTo(y - 0.1 * 532, -1);
        // Below the board too, where a thumb does not hide the ball.
        const box = await canvas.boundingBox();
        await T.dragCanvas(page, canvas, [100, 0], [100, 0]); // a tap moves nothing
        expect(await batY(page)).toBeCloseTo(y - 0.1 * 532, -1);
        const cdp = await page.context().newCDPSession(page);
        const send = (type, py) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y: py, id: 1 }] });
        const below = box.y + box.height + 25;
        const before = await batY(page);
        await send('touchStart', below);
        await send('touchMove', below + 15);
        await send('touchMove', below + 30);
        await send('touchEnd');
        expect(await batY(page)).toBeGreaterThan(before + 20);
    });

    test('a finger the browser never said was lifted does not stop the next one', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        const moved = await page.evaluate(() => {
            const send = (type, pointerId, clientY) => canvas.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId, clientY, bubbles: true }));
            send('pointerdown', 71, 300);
            const y = you.y;
            send('pointerdown', 72, 300);
            send('pointermove', 72, 320);
            return you.y - y;
        });
        expect(moved).toBeGreaterThan(20);
    });

    test('a second finger does not stop the first', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        const moved = await page.evaluate(() => {
            const send = (type, pointerId, clientY) => canvas.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId, clientY, bubbles: true }));
            send('pointerdown', 71, 300);
            send('pointerdown', 72, 200);
            send('pointerup', 72, 200);
            const y = you.y;
            send('pointermove', 71, 320);
            return you.y - y;
        });
        expect(moved).toBeGreaterThan(20);
    });

    test('the street, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; startGame(12); score = 12500; updateHud(); }); // the longest figures
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 640, height: 360 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.width, where).toBeGreaterThan(size.width * (size.width > size.height ? 0.5 : 0.9));
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#yours', '#theirs', '#level']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(stat.y, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; endGame(false); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
