const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const canvas = (page) => page.locator('#canvas');
const pair = (page) => page.evaluate(() => (pair ? { ...pair } : null));
const poured = (page) => page.evaluate(() => grid.flat().filter((x) => x && x.kind === 'balm').length);

const begin = async (page) => {
    await page.locator('#btn-start').tap();
    await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    await page.evaluate(() => { autoStep = false; });
    await page.waitForTimeout(350); // a tap just after a menu closes is not for the board
};

test.describe('Balm in Gilead on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'PillDrop'); });

    test('held upright, the board has most of the screen, above the buttons', async ({ page }) => {
        await begin(page);
        await T.expectPhoneReady(page);
        const box = await canvas(page).boundingBox();
        expect(box.height).toBeGreaterThan(page.viewportSize().height * 0.68);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', ' ']) {
            const b = await T.control(page, k).boundingBox();
            expect(b.y).toBeGreaterThanOrEqual(box.y + box.height);
        }
        await expect(page.locator('#btn-pause')).toBeVisible();
        await expect(page.locator('.help')).toBeHidden();
    });

    test('held sideways, the buttons sit beside the board', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await begin(page);
        await expect.poll(async () => (await canvas(page).boundingBox()).height).toBeGreaterThan(300);
        const box = await canvas(page).boundingBox();
        for (const sel of ['.tc-left', '.tc-right', '#score', '#next', '#tip']) {
            const b = await page.locator(sel).boundingBox();
            expect(b.x >= box.x + box.width || b.x + b.width <= box.x, `${sel} is beside the board`).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    for (const [width, height] of [[320, 568], [568, 320], [280, 653], [320, 320]]) {
        test(`nothing is cut off or covered at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await begin(page);
            await page.waitForTimeout(200);
            const tops = [];
            for (const sel of ['#canvas', '.stats', '#next', '#btn-pause', '#tip', '.tc-left', '.tc-right']) {
                const b = await page.locator(sel).boundingBox();
                if (!b && sel === '#tip' && height < 360) continue; // gives way to the board
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height, sel).toBe(true);
                tops.push({ sel, ...b });
            }
            for (const a of tops) for (const b of tops) {
                if (a.sel >= b.sel) continue;
                const apart = a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1
                    || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1;
                expect(apart, `${a.sel} and ${b.sel}`).toBe(true);
            }
        });
    }

    test('the buttons move, turn and drop', async ({ page }) => {
        await begin(page);
        await T.tapControl(page, 'ArrowLeft');
        expect((await pair(page)).c).toBe(2);
        await T.tapControl(page, 'ArrowRight', 2);
        expect((await pair(page)).c).toBe(4);
        await T.tapControl(page, 'ArrowUp');
        expect((await pair(page)).orient).toBe(1);
        await T.tapControl(page, ' ');
        expect(await poured(page)).toBe(2);
    });

    test('a finger drags the pair across, and a tap turns it', async ({ page }) => {
        await begin(page);
        await T.drag(page, canvas(page), [0.5, 0.5], [0.5 - 2.1 / 8, 0.5]);
        expect(await pair(page)).toMatchObject({ c: 1, orient: 0, r: 0 });
        await T.tapAt(page, canvas(page));
        await expect.poll(async () => (await pair(page)).orient).toBe(1);
    });

    test('a finger drawn down lowers the pair without turning it', async ({ page }) => {
        await begin(page);
        await T.drag(page, canvas(page), [0.5, 0.3], [0.5, 0.3 + 3.1 / 16]);
        expect(await pair(page)).toMatchObject({ c: 3, orient: 0, r: 3 });
    });

    test('a drag that lands the pair does not carry on with the next', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { loadBoard(['B.......']); pair.r = 14; });
        await T.drag(page, canvas(page), [0.5, 0.2], [0.5, 0.9], 20);
        await page.evaluate(() => { for (let i = 0; i < 200 && phase !== 'falling'; i++) step(0.02); });
        expect(await poured(page)).toBe(2);
        expect((await pair(page)).r).toBe(0);
    });

    test('pause and resume by touch', async ({ page }) => {
        await begin(page);
        await page.locator('#btn-pause').tap();
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('the wording is for fingers', async ({ page }) => {
        await expect(page.locator('#overlay')).not.toContainText(/press|click|space/i);
        await begin(page);
        await expect(page.locator('#tip')).toContainText(/tap|drag/i);
    });

    test('a high score can be signed by touch', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 900; lives = 1; loseLife(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').fill('Priscilla');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Priscilla');
        await T.expectPhoneReady(page);
    });
});
