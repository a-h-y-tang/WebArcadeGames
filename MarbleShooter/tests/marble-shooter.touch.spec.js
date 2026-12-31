// The game on a phone, by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Marble Shooter on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'MarbleShooter'); });

    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => screen)).toBe('playing');
        await page.evaluate(() => { autoRun = false; run.loaded = 0; run.next = 1; });
    };
    const now = (page) => page.evaluate(() => ({ aim: run.aim, shots: run.shots.length, loaded: run.loaded }));

    test('fits the screen and speaks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#overlay-sub')).toContainText('lift');
        await expect(page.getByText(/\b(press|space|key|click)\b/i).locator('visible=true')).toHaveCount(0);
    });

    test('drag to aim, lift to fire', async ({ page }) => {
        await start(page);
        const before = await now(page);
        await T.drag(page, page.locator('#canvas'), [0.5, 0.2], [0.2, 0.7]);
        const after = await now(page);
        expect(after.aim).not.toBe(before.aim);
        expect(after.shots).toBe(1);
    });

    test('a tap fires toward the finger', async ({ page }) => {
        await start(page);
        await T.tapAt(page, page.locator('#canvas'), 0.2, 0.3);
        expect((await now(page)).shots).toBe(1);
        const off = await page.evaluate(() => {
            const box = canvas.getBoundingClientRect();
            const p = toBoard(box.left + box.width * 0.2, box.top + box.height * 0.3);
            return Math.atan2(p.y - H / 2, p.x - W / 2) - run.aim;
        });
        expect(Math.abs(off)).toBeLessThan(0.02);
    });

    test('a tap on the shooter swaps, and a drag back to it fires nothing', async ({ page }) => {
        await start(page);
        const at = await page.evaluate(() => {
            const box = canvas.getBoundingClientRect();
            const p = toPage(W / 2, H / 2);
            return [(p.x - box.left) / box.width, (p.y - box.top) / box.height];
        });
        await T.tapAt(page, page.locator('#canvas'), ...at);
        expect(await now(page)).toMatchObject({ shots: 0, loaded: 1 });
        await T.drag(page, page.locator('#canvas'), [0.2, 0.2], at);
        expect(await now(page)).toMatchObject({ shots: 0, loaded: 1 });
    });

    test('the Swap and pause buttons do not fire', async ({ page }) => {
        await start(page);
        await page.locator('#btn-swap').tap();
        expect(await now(page)).toMatchObject({ shots: 0, loaded: 1 });
        await page.locator('#btn-pause').tap();
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#overlay')).toBeHidden();
        expect((await now(page)).shots).toBe(0);
    });

    test('a second finger neither aims nor fires, and a touch taken back does not fire', async ({ page }) => {
        await start(page);
        const s = await page.context().newCDPSession(page);
        const touch = (type, touchPoints) => s.send('Input.dispatchTouchEvent', { type, touchPoints });
        const one = { x: 100, y: 200, id: 1 };
        const two = { x: 300, y: 500, id: 2 };
        await touch('touchStart', [one]);
        const { aim } = await now(page);
        await touch('touchStart', [one, two]);
        await touch('touchEnd', [two]); // the one lifted
        expect(await now(page)).toMatchObject({ aim, shots: 0 });
        await touch('touchCancel', []);
        expect((await now(page)).shots).toBe(0);
        await T.tapAt(page, page.locator('#canvas'), 0.2, 0.2);
        expect((await now(page)).shots).toBe(1);
    });

    test('board and header fit upright and sideways', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { startRun(11); run.score = 148650; updateHud(); }); // the widest figures
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 667, height: 331 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const at = `${size.width}×${size.height}`;
            const board = await page.evaluate(() => {
                const a = toPage(0, 0), b = toPage(W, H);
                return [Math.abs(a.x - b.x) / innerWidth, Math.abs(a.y - b.y) / innerHeight];
            });
            expect(Math.max(...board), at).toBeGreaterThan(0.85);
            const hud = await page.locator('.hud').evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
            expect(Math.max(...hud), at).toBeLessThanOrEqual(0);
            for (const id of ['#btn-pause', '#btn-swap']) {
                const b = await page.locator(id).boundingBox();
                expect(b.x + b.width, at).toBeLessThanOrEqual(size.width);
                expect(b.y + b.height, at).toBeLessThanOrEqual(size.height);
            }
        }
    });

    test('sign a top five score by touch and find it from the menu', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            run.score = 1234;
            run.head = trackOf(run).length - 0.01;
            run.line = [{ color: 0, d: run.head, link: 0 }];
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

    test('every button is big enough for a finger', async ({ page }) => {
        const check = async () => {
            for (const b of await page.locator('button:visible').all()) {
                const box = await b.boundingBox();
                expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
            }
        };
        await check();
        await start(page);
        await check();
    });
});
