const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'z', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
const read = (page, fn) => page.evaluate(fn);

test.describe('Promised Land on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'PromisedLand'); });

    test('fits the screen with a d-pad, slow and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('holding an arrow moves the marker; Slow and an arrow draw a slow fence', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => read(page, () => state)).toBe('running');
        await read(page, () => { foxes.length = 0; setWhirlwind(535, 555, 575, 555); });
        const p0 = await read(page, () => player.px);
        await T.hold(page, T.control(page, 'ArrowLeft'), 400);
        expect(await read(page, () => player.px)).toBeLessThan(p0);
        await T.touchDown(page, T.control(page, 'z'), 1);
        await T.touchDown(page, T.control(page, 'ArrowDown'), 2);
        await expect.poll(() => read(page, () => fence.length)).toBeGreaterThan(2);
        expect(await read(page, () => drawMultiplier)).toBe(2);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
        await expect.poll(() => read(page, () => steer.slow)).toBe(false);
    });

    test('a finger dragged over the field steers until it lifts', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await read(page, () => { autoRun = false; foxes.length = 0; });
        const box = await page.locator('#canvas').boundingBox();
        const s = await page.context().newCDPSession(page);
        const touch = (type, x, y) => s.send('Input.dispatchTouchEvent', {
            type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width / 2 + x, y: box.y + box.height / 2 + y, id: 1 }],
        });
        const heading = () => read(page, () => steer.held.slice());
        await touch('touchStart', 0, 0);
        expect(await heading()).toEqual([]);
        await touch('touchMove', 40, 5);
        await expect.poll(heading).toEqual(['right']);
        await touch('touchMove', 42, 60);
        await expect.poll(heading).toEqual(['down']);
        await touch('touchEnd');
        await expect.poll(heading).toEqual([]);
    });

    test('pause and go on by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.tapControl(page, 'p');
        await expect.poll(() => read(page, () => state)).toBe('paused');
        await page.locator('#btn-start').tap();
        await expect.poll(() => read(page, () => state)).toBe('running');
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.4);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#level', '#lives', '#claimed']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await read(page, () => { autoRun = false; score = 1234; lives = 1; killPlayer('fox'); });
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
