const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Peg Blast on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'PegBlast'); });

    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => screen)).toBe('playing');
        await page.evaluate(() => { autoRun = false; });
    };

    test('fits the screen and speaks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#overlay-sub')).toContainText('lift');
        await expect(page.getByText(/\b(press|space|key|click)\b/i).locator('visible=true')).toHaveCount(0);
    });

    test('drag to aim, lift to fire', async ({ page }) => {
        await start(page);
        await T.drag(page, page.locator('#canvas'), [0.5, 0.5], [0.2, 0.6]);
        const [aim, balls] = await page.evaluate(() => [run.aim, run.balls]);
        expect(aim).toBeLessThan(-0.2);
        expect(balls).toBe(9);
    });

    test('a tap aims and fires one ball', async ({ page }) => {
        await start(page);
        await T.tapAt(page, page.locator('#canvas'), 0.75, 0.6);
        const [aim, balls] = await page.evaluate(() => [run.aim, run.balls]);
        expect(aim).toBeGreaterThan(0.2);
        expect(balls).toBe(9);
    });

    test('the tap that starts the game does not fire', async ({ page }) => {
        await start(page);
        await page.waitForTimeout(400);
        await expect(page.locator('#balls')).toHaveText('10');
    });

    test('a second finger neither aims nor fires', async ({ page }) => {
        await start(page);
        const s = await page.context().newCDPSession(page);
        const one = { x: 100, y: 400, id: 1 };
        const two = { x: 300, y: 400, id: 2 };
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [one] });
        const aim = await page.evaluate(() => run.aim);
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [one, two] });
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [two] }); // the one lifted
        expect(await page.evaluate(() => [run.aim, run.balls])).toEqual([aim, 10]);
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        expect(await page.evaluate(() => run.balls)).toBe(9);
    });

    test('a touch the phone takes back does not fire', async ({ page }) => {
        await start(page);
        const s = await page.context().newCDPSession(page);
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: 400, id: 1 }] });
        await s.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
        await expect(page.locator('#balls')).toHaveText('10');
        await T.tapAt(page, page.locator('#canvas')); // and the next one does
        await expect(page.locator('#balls')).toHaveText('9');
    });

    test('the pause button pauses without firing', async ({ page }) => {
        await start(page);
        await page.locator('#btn-pause').tap();
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#balls')).toHaveText('10');
    });

    test('board and header fit upright and sideways', async ({ page }) => {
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
            const pause = await page.locator('#btn-pause').boundingBox();
            expect(pause.x + pause.width, at).toBeLessThanOrEqual(size.width);
            expect(pause.y + pause.height, at).toBeLessThanOrEqual(size.height);
        }
    });

    test('sign a top five score by touch and find it from the menu', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            run.score = 1234;
            run.balls = 0;
            run.bucket.x = BUCKET.w / 2;
            run.ball = { x: 500, y: H + 20, vx: 0, vy: 0, age: 1, rest: { x: 500, y: H, age: 1 } };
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
