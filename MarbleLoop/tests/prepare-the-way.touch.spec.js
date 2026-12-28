const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const canvas = (page) => page.locator('#canvas');

/** Puts a finger on the road, away from the launcher, and returns how to lift it. */
const press = async (page) => {
    const box = await canvas(page).boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const at = { x: box.x + box.width * 0.2, y: box.y + box.height * 0.2, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

const begin = async (page) => {
    await page.locator('#btn-start').tap();
    await expect.poll(() => page.evaluate(() => state)).toBe('running');
    await page.evaluate(() => { autoStep = false; });
};

test.describe('Prepare the Way on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'MarbleLoop'); });

    test('fits the screen with swap and pause buttons', async ({ page }) => {
        await begin(page);
        await T.expectPhoneReady(page);
        for (const k of ['s', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.locator('.help')).toBeHidden();
    });

    test('held upright, the board turns to fill the width', async ({ page }) => {
        await begin(page);
        const box = await canvas(page).boundingBox();
        expect(box.height).toBeGreaterThan(box.width * 1.3);
        expect(box.width).toBeGreaterThan(page.viewportSize().width * 0.9);
        const bar = await T.control(page, 's').boundingBox();
        expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    });

    test('held sideways, the buttons sit beside the board', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await begin(page);
        await expect.poll(async () => (await canvas(page).boundingBox()).height).toBeGreaterThan(240);
        const box = await canvas(page).boundingBox();
        expect(box.width).toBeGreaterThan(box.height);
        expect(box.y + box.height).toBeLessThanOrEqual(342);
        for (const k of ['s', 'p']) {
            const b = await T.control(page, k).boundingBox();
            expect(b.x >= box.x + box.width || b.x + b.width <= box.x, `${k} is beside the board`).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('nothing is cut off on the smallest phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await begin(page);
        await expect.poll(async () => {
            const boxes = await Promise.all(['.stats', '#canvas', '#tip'].map((s) => page.locator(s).boundingBox()));
            return Math.max(...boxes.map((b) => b.x + b.width));
        }).toBeLessThanOrEqual(320);
        const box = await canvas(page).boundingBox();
        expect(box.y + box.height).toBeLessThanOrEqual(568);
    });

    test('drag to aim, lift to throw: the stone goes where the finger was', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { fireTimer = 0; });
        await T.drag(page, canvas(page), [0.5, 0.3], [0.2, 0.9]);
        const r = await page.evaluate(() => {
            const box = canvas.getBoundingClientRect();
            const p = boardPoint(box.left + box.width * 0.2, box.top + box.height * 0.9);
            return { shotsFired, got: launcher.angle, want: Math.atan2(p.y - launcher.y, p.x - launcher.x) };
        });
        expect(r.shotsFired).toBe(1);
        expect(r.got).toBeCloseTo(r.want, 1);
    });

    test('nothing is thrown until the finger lifts', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { fireTimer = 0; });
        const lift = await press(page);
        expect(await page.evaluate(() => shotsFired)).toBe(0);
        await lift();
        await expect.poll(() => page.evaluate(() => shotsFired)).toBe(1);
    });

    test('a finger still down when the game is paused throws nothing', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { fireTimer = 0; });
        const lift = await press(page);
        await page.evaluate(() => { togglePause(); togglePause(); });
        await lift();
        expect(await page.evaluate(() => shotsFired)).toBe(0);
    });

    test('swap and pause work by touch', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { launcher.current = 0; launcher.next = 1; });
        await T.tapControl(page, 's');
        expect(await page.evaluate(() => [launcher.current, launcher.next])).toEqual([1, 0]);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay')).toBeVisible();
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('tapping the launcher swaps the two stones', async ({ page }) => {
        await begin(page);
        const at = await page.evaluate(() => {
            launcher.current = 0; launcher.next = 1; fireTimer = 0;
            return screenPoint(launcher.x, launcher.y);
        });
        await page.touchscreen.tap(at.x, at.y);
        await expect.poll(() => page.evaluate(() => [launcher.current, launcher.next, shotsFired])).toEqual([1, 0, 0]);
    });

    test('the wording is for fingers', async ({ page }) => {
        await expect(page.locator('#overlay')).not.toContainText(/press|click|space/i);
        await begin(page);
        await expect(page.locator('#tip')).toContainText(/finger|lift/i);
        await expect(page.locator('#tip')).not.toContainText(/click|mouse/i);
    });

    test('a high score can be signed by touch', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 900; lives = 1; loseLife(); });
        await page.waitForTimeout(700);
        await page.locator('#name-input').fill('Priscilla');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Priscilla');
        await T.expectPhoneReady(page);
    });
});
