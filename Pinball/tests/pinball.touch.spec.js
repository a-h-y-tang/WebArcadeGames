const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Pinball on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Pinball'); });

    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => screen)).toBe('playing');
        await page.evaluate(() => { autoRun = false; });
    };
    const touches = async (page) => {
        const s = await page.context().newCDPSession(page);
        return (type, ...points) => s.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
    };
    const held = (page) => page.evaluate(() => [run.held.left, run.held.right]);

    test('fits the screen and speaks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#overlay-sub')).toContainText('Tap');
        await expect(page.getByText(/\b(press|space|key|click)\b/i).locator('visible=true')).toHaveCount(0);
    });

    test('the tap that starts the game does not launch; the next one does', async ({ page }) => {
        await start(page);
        await page.waitForTimeout(400);
        expect(await page.evaluate(() => run.ball.held)).toBe(true);
        await T.tapAt(page, page.locator('#canvas'), 0.3, 0.6);
        expect(await page.evaluate(() => run.ball.held)).toBe(false);
    });

    test('two thumbs work the two flippers at once', async ({ page }) => {
        await start(page);
        await page.evaluate(() => launch(run));
        const touch = await touches(page);
        const l = [60, 600, 1], r = [330, 600, 2];
        await touch('touchStart', l);
        expect(await held(page)).toEqual([true, false]);
        await touch('touchStart', l, r);
        expect(await held(page)).toEqual([true, true]);
        await touch('touchEnd', l); // the one lifted
        expect(await held(page)).toEqual([false, true]);
        await touch('touchEnd');
        expect(await held(page)).toEqual([false, false]);
    });

    test('a touch the phone takes back lets the flipper go', async ({ page }) => {
        await start(page);
        await page.evaluate(() => launch(run));
        const touch = await touches(page);
        await touch('touchStart', [60, 600, 1]);
        await touch('touchCancel');
        expect(await held(page)).toEqual([false, false]);
    });

    test('the pause button pauses without launching', async ({ page }) => {
        await start(page);
        await page.locator('#btn-pause').tap();
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => run.ball.held)).toBe(true);
    });

    test('table and header fit upright and sideways', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { startRun(11); run.score = 148650; updateHud(); }); // the widest figures
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 667, height: 331 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const at = `${size.width}×${size.height}`;
            const board = await page.evaluate(() => [W * view.scale / innerWidth, H * view.scale / innerHeight]);
            expect(Math.max(...board), at).toBeGreaterThan(0.85);
            const hud = await page.locator('.hud').evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
            expect(Math.max(...hud), at).toBeLessThanOrEqual(0);
            for (const id of ['#btn-pause', '#btn-sound']) {
                const box = await page.locator(id).boundingBox();
                expect(box.x + box.width, at).toBeLessThanOrEqual(size.width);
                expect(box.y + box.height, at).toBeLessThanOrEqual(size.height);
            }
        }
    });

    test('sideways, the thumbs can rest beside the table', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await start(page);
        await page.evaluate(() => launch(run));
        const touch = await touches(page);
        await touch('touchStart', [40, 300, 1]);
        expect(await held(page)).toEqual([true, false]);
        await touch('touchEnd');
        await touch('touchStart', [720, 300, 1]);
        expect(await held(page)).toEqual([false, true]);
        await touch('touchEnd');
    });

    test('sign a top five score by touch and find it from the menu', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            run.score = 1234;
            run.balls = 1;
            run.ball = { x: 179, y: 612, vx: 0, vy: 500, held: false, out: true };
            tick();
        });
        await page.waitForFunction(() => !settling());
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
