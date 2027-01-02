// The game on a phone, played by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const stateNow = (page) => page.evaluate(() => state);
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.beforeEach(({ page }) => T.openGame(page, 'RoadRacer'));
test.afterEach(({ page }) => { expect(page.__gameErrors).toEqual([]); });

/** Starts a run on a road that stays empty. */
async function ride(page) {
    await page.locator('#btn-start').tap();
    await expect.poll(() => stateNow(page)).toBe('running');
    await page.evaluate(() => { spawnGap = Infinity; carts = []; });
}

test('fits the screen and does not talk of keys', async ({ page }) => {
    await T.expectPhoneReady(page);
    await expect(page.locator('#overlay')).not.toContainText(/press|click/i);
    await ride(page);
    await expect(page.locator('#controls-hint')).toBeHidden();
    await page.locator('#btn-pause').tap();
    await expect(page.locator('#overlay')).not.toContainText(/press|click/i);
});

test('the buttons steer, and the run can be paused and gone on with', async ({ page }) => {
    await ride(page);
    for (const [key, way] of [['ArrowLeft', -1], ['ArrowRight', 1]]) {
        await page.evaluate(() => { player.x = 177; });
        await T.hold(page, T.control(page, key), 200);
        await expect.poll(() => page.evaluate(() => keys.left || keys.right)).toBe(false);
        expect(Math.sign(await page.evaluate(() => player.x - 177))).toBe(way);
    }
    await page.locator('#btn-pause').tap();
    await expect.poll(() => stateNow(page)).toBe('paused');
    await page.locator('#btn-start').tap();
    await expect.poll(() => stateNow(page)).toBe('running');
});

test('the run can be paused while another finger steers', async ({ page }) => {
    await ride(page);
    await T.touchDown(page, T.control(page, 'ArrowLeft'), 1);
    await T.touchDown(page, page.locator('#btn-pause'), 2);
    await expect.poll(() => stateNow(page)).toBe('paused');
    await T.touchUp(page, 2);
    await T.touchUp(page, 1);
    await expect.poll(() => page.evaluate(() => keys.left)).toBe(false);
});

test('a finger on the road draws the runner to it', async ({ page }) => {
    await ride(page);
    await T.drag(page, page.locator('#canvas'), [0.5, 0.7], [0.75, 0.7], 30);
    expect(await page.evaluate(() => player.x + player.w / 2)).toBeGreaterThan(250);
    await expect.poll(() => page.evaluate(() => steer)).toBe(null);
});

test('board, figures and buttons keep clear of each other, upright or sideways', async ({ page }) => {
    await ride(page);
    for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320], [480, 470], [820, 1180], [1180, 820]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(120);
        await T.expectPhoneReady(page);
        const where = `${width}x${height}`;
        const board = await page.locator('#canvas').boundingBox();
        expect(board.width / board.height, where).toBeCloseTo(2 / 3, 1);
        expect(board.y, where).toBeGreaterThanOrEqual(0);
        expect(board.y + board.height, where).toBeLessThanOrEqual(height);
        expect(board.height, where).toBeGreaterThan(height * 0.5);
        const pads = [];
        for (const k of ['ArrowLeft', 'ArrowRight']) pads.push(await T.control(page, k).boundingBox());
        for (const pad of pads) expect(apart(pad, board), `buttons and board at ${where}`).toBe(true);
        for (const id of ['#score', '#place', '#btn-pause']) {
            const b = await page.locator(id).boundingBox();
            expect(b.x + b.width, `${id} at ${where}`).toBeLessThanOrEqual(width);
            for (const other of [...pads, board]) expect(apart(b, other), `${id} at ${where}`).toBe(true);
        }
    }
});

test('a top five score can be signed by touch and found on the menu, sideways too', async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await ride(page);
    await page.evaluate(() => { score = 1234; endGame(); });
    await page.waitForTimeout(600);
    await page.locator('#name-input').tap();
    await page.locator('#name-input').fill('Naomi');
    await page.locator('#name-form button').tap();
    await page.locator('#btn-home').tap();
    await page.locator('#btn-scores').tap();
    await expect(page.locator('#scores tbody tr')).toContainText(['Naomi']);
});

test('every button of the menu is big enough for a finger', async ({ page }) => {
    await page.evaluate(() => { localStorage.setItem('abundanceofrain-reached', '12'); });
    await page.reload();
    await expect(page.locator('#picker')).toBeVisible();
    for (const b of await page.locator('#overlay button:visible').all()) {
        const box = await b.boundingBox();
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
    }
});
