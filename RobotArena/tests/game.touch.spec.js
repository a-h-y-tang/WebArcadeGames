const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const CONTROLS = ['#stick-move', '#stick-sling', '#btn-pause'];

test.describe('Dan’s Rearguard on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'RobotArena');
        await page.evaluate(() => { autoStep = false; });
    });

    /** Puts fingers down at offsets from the middles of the sticks: [stick, dx, dy], ... */
    async function fingers(page, type, ...points) {
        page.cdp ||= await page.context().newCDPSession(page);
        const touchPoints = [];
        for (const [id, dx, dy] of points) {
            const box = await page.locator(id).boundingBox();
            touchPoints.push({ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy, id: id.length });
        }
        await page.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    }
    const aims = (page) => page.evaluate(() => [move.x, move.y, sling.x, sling.y].map((v) => Math.round(v * 10) / 10));

    test('fits the screen with two sticks and a pause button', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const id of CONTROLS) await expect(page.locator(id)).toBeVisible();
        await expect(page.getByText(/Press Space/)).toHaveCount(0);
    });

    test('one thumb walks while the other slings, each any way at all', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await fingers(page, 'touchStart', ['#stick-move', 0, 0]);
        expect(await aims(page)).toEqual([0, 0, 0, 0]);
        await fingers(page, 'touchMove', ['#stick-move', 40, 0]);
        await fingers(page, 'touchStart', ['#stick-move', 40, 0], ['#stick-sling', 0, -40]);
        await expect.poll(() => aims(page)).toEqual([1, 0, 0, -1]);
        await fingers(page, 'touchMove', ['#stick-move', -30, 30], ['#stick-sling', 24, -32]);
        await expect.poll(() => aims(page)).toEqual([-0.7, 0.7, 0.6, -0.8]);
        expect(await page.evaluate(() => { const x = watchman.x; step(0.1); return [watchman.x < x, stones.length > 0]; })).toEqual([true, true]);
        await fingers(page, 'touchEnd');
        await expect.poll(() => aims(page)).toEqual([0, 0, 0, 0]);
    });

    test('a thumb that slides off its stick still steers', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await fingers(page, 'touchStart', ['#stick-move', 0, -30]);
        await fingers(page, 'touchMove', ['#stick-move', 0, -200]);
        await expect.poll(() => aims(page)).toEqual([0, -1, 0, 0]);
        await fingers(page, 'touchEnd');
    });

    test('pause and resume by touch, with thumbs let go', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await fingers(page, 'touchStart', ['#stick-sling', 40, 0]);
        await expect.poll(() => aims(page)).toEqual([0, 0, 1, 0]);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await aims(page)).toEqual([0, 0, 0, 0]);
        await fingers(page, 'touchEnd');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
        await page.locator('#btn-pause').tap();
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await expect(page.getByText(/Press P/)).toHaveCount(0);
    });

    test('pause works while a thumb is still on a stick', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await fingers(page, 'touchStart', ['#stick-move', 40, 0]);
        await fingers(page, 'touchStart', ['#stick-move', 40, 0], ['#btn-pause', 0, 0]);
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await fingers(page, 'touchEnd');
        expect(await aims(page)).toEqual([0, 0, 0, 0]);
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('the board, figures and sticks do not overlap, upright or sideways', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 768, height: 1024 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const name = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, name).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, name).toBeLessThanOrEqual(size.height + 1);
            expect(board.width, name).toBeGreaterThan(size.width * 0.5);
            const boxes = [];
            for (const id of [...CONTROLS, '#canvas', '#score', '#place', '#lives', '#best']) boxes.push([id, await page.locator(id).boundingBox()]);
            for (const [i, [a, b]] of boxes.entries()) {
                expect(b.x >= -1 && b.x + b.width <= size.width + 1, `${a} on screen at ${name}`).toBe(true);
                for (const [c, s] of boxes.slice(i + 1)) {
                    const apart = b.x >= s.x + s.width || b.x + b.width <= s.x || b.y >= s.y + s.height || b.y + b.height <= s.y;
                    expect(apart, `${a} and ${c} at ${name}`).toBe(true);
                }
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

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
