const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const read = (page, fn, arg) => page.evaluate(fn, arg);

/** Taps a cell of the map. */
async function aim(page, col, row) {
    const [x, y] = await read(page, ([c, r]) => {
        const p = cellCenter(c, r);
        return [p.x * VIEW.scale, p.y * VIEW.scale]; // the canvas's own pixels
    }, [col, row]);
    await T.tapCanvas(page, page.locator('#canvas'), x, y);
}

async function start(page) {
    await page.locator('#btn-start').tap();
    await expect.poll(() => read(page, () => state)).toBe('running');
}

test.describe('Tower Defense on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TowerDefense'); });

    test('speaks of touch, not of keys or a mouse', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.getByText(/click|Press /i)).toHaveCount(0);
        await start(page);
        await expect(page.locator('kbd:visible')).toHaveCount(0);
        await page.locator('#btn-pause').tap();
        await expect(page.getByText(/click|Press /i)).toHaveCount(0);
    });

    test('tap a cell to aim, tap again to build, then upgrade', async ({ page }) => {
        await start(page);
        await aim(page, 3, 1);
        await expect(page.locator('#build-info')).toContainText('Build Arrow');
        expect(await read(page, () => towers.length)).toBe(0);
        await aim(page, 3, 1);
        await expect.poll(() => read(page, () => towers.length)).toBe(1);
        await expect(page.locator('#build-info')).toContainText('Upgrade Arrow');
        await page.locator('#btn-build').tap();
        await expect.poll(() => read(page, () => towerAt(3, 1).level)).toBe(2);
    });

    test('the tower buttons, Send Wave, fast forward and pause all work by touch', async ({ page }) => {
        await start(page);
        await page.locator('#tower-cannon').tap();
        expect(await read(page, () => selectedType)).toBe('cannon');
        await page.locator('#btn-wave').tap();
        await expect.poll(() => read(page, () => waveActive)).toBe(true);
        await page.locator('#btn-speed').tap();
        expect(await read(page, () => speedMult)).toBe(2);
        await page.locator('#btn-pause').tap();
        await expect.poll(() => read(page, () => state)).toBe('paused');
        await page.locator('#btn-start').tap();
        await expect.poll(() => read(page, () => state)).toBe('running');
        await page.locator('#btn-pause').tap();
        await page.locator('#btn-restart').tap();
        await expect(page.locator('#overlay-title')).toHaveText('Start afresh?');
        await page.locator('#btn-start').tap();
        await expect.poll(() => read(page, () => [state, waveActive])).toEqual(['running', false]);
    });

    test('everything keeps on the screen and clear of the board, upright or sideways', async ({ page }) => {
        await start(page);
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 480 }, { width: 568, height: 320 }, { width: 768, height: 1024 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.width * board.height, `board area at ${where}`).toBeGreaterThan(size.width * size.height * 0.3);
            const parts = ['#canvas', '#btn-build', '#btn-wave', '#btn-speed', '#btn-pause', '#tower-arrow', '#tower-cannon', '#tower-frost', '#gold', '#lives', '#wave', '#score'];
            for (const id of parts) {
                const b = await page.locator(id).boundingBox();
                expect(b.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(b.y, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(b.x + b.width, `${id} at ${where}`).toBeLessThanOrEqual(size.width + 1);
                expect(b.y + b.height, `${id} at ${where}`).toBeLessThanOrEqual(size.height + 1);
                if (id === '#canvas') continue;
                const apart = b.x >= board.x + board.width - 1 || b.y >= board.y + board.height - 1 || b.y + b.height <= board.y + 1;
                expect(apart, `${id} and the board at ${where}`).toBe(true);
            }
        }
    });

    test('every button is big enough for a finger', async ({ page }) => {
        const check = async (where) => {
            for (const b of await page.locator(`${where} button:visible`).all()) {
                const box = await b.boundingBox();
                expect(Math.min(box.width, box.height), await b.textContent()).toBeGreaterThanOrEqual(43.5);
            }
        };
        await check('#overlay');
        await start(page);
        await check('.game');
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await start(page);
        await read(page, () => { autoRun = false; score = 1234; lives = 1; spawnCreep({ dist: pathLength - 1, speed: 50, hp: 9 }); step(0.1); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });
});
