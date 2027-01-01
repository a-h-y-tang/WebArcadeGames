const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['s', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
const canvas = (page) => page.locator('#canvas');

const begin = async (page) => {
    await page.locator('#btn-start').tap();
    await expect.poll(() => page.evaluate(() => state)).toBe('running');
    await page.evaluate(() => { autoStep = false; });
};

/** Puts a finger down at a fraction of the board, and returns ways to move and lift it. */
async function finger(page, fx, fy) {
    const box = await canvas(page).boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const at = (x, y) => [{ x: box.x + box.width * x, y: box.y + box.height * y, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(fx, fy) });
    return {
        to: (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x, y) }),
        lift: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
    };
}

test.describe('Threefold Cord on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'MarbleSpiral'); });

    test('fits the screen with swap and pause, in words for fingers', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)|click|mouse/i).filter({ visible: true })).toHaveCount(0);
        await expect(page.locator('#overlay-help')).toContainText(/lift/i);
    });

    test('held upright, the board turns to fill the width', async ({ page }) => {
        await begin(page);
        const box = await canvas(page).boundingBox();
        expect(box.height).toBeGreaterThan(box.width * 1.2);
        expect(box.width).toBeGreaterThan(page.viewportSize().width * 0.9);
    });

    test('a finger aims while it is down and throws where it lifts', async ({ page }) => {
        await begin(page);
        const f = await finger(page, 0.5, 0.2);
        await f.to(0.2, 0.6);
        await f.to(0.1, 0.85);
        expect(await page.evaluate(() => shots.length)).toBe(0);
        await f.lift();
        await expect.poll(() => page.evaluate(() => shots.length)).toBe(1);
        const [got, want] = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            const p = boardPoint(r.left + r.width * 0.1, r.top + r.height * 0.85);
            return [spindle.angle, Math.atan2(p.y - CENTER.y, p.x - CENTER.x)];
        });
        expect(got).toBeCloseTo(want, 2);
    });

    test('the throw goes across the glass the way the finger points', async ({ page }) => {
        await begin(page);
        const f = await finger(page, 0.95, 0.5); // to the right of the spindle, on the screen
        await f.lift();
        const [dx, dy] = await page.evaluate(() => {
            const a = screenPoint(CENTER.x, CENTER.y);
            const b = screenPoint(shots[0].x, shots[0].y);
            return [b.x - a.x, b.y - a.y];
        });
        expect(dx).toBeGreaterThan(5);
        expect(Math.abs(dy)).toBeLessThan(2);
    });

    test('a finger brought back to the spindle throws nothing', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spindle.now = 0; spindle.next = 1; });
        const f = await finger(page, 0.2, 0.2);
        await f.to(0.5, 0.5);
        await f.lift();
        expect(await page.evaluate(() => [shots.length, spindle.now])).toEqual([0, 0]);
    });

    test('a finger still down when the game is paused throws nothing', async ({ page }) => {
        await begin(page);
        const f = await finger(page, 0.2, 0.2);
        await page.evaluate(() => { pauseGame(); resumeGame(); });
        await f.lift();
        expect(await page.evaluate(() => shots.length)).toBe(0);
    });

    test('a tap on the spindle and the Swap button both swap; pause pauses', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spindle.now = 0; spindle.next = 1; });
        await T.tapAt(page, canvas(page));
        await expect.poll(() => page.evaluate(() => [spindle.now, shots.length])).toEqual([1, 0]);
        await T.tapControl(page, 's');
        expect(await page.evaluate(() => spindle.now)).toBe(0);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await begin(page);
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 480, height: 320 }, { width: 390, height: 360 }, { width: 390, height: 300 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await canvas(page).boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.4);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#left', '#level', '#lives']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 1234; endGame(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Lydia');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Lydia']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
