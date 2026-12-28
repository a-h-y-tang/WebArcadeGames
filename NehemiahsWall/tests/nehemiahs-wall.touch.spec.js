const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const canvas = (page) => page.locator('#canvas');

/** Where the middle of a cell is, as fractions of the board. */
const cellAt = (col, row) => [(col + 0.5) / 28, (row + 0.5) / 22];
const tapCell = (page, col, row) => T.tapAt(page, canvas(page), ...cellAt(col, row));

const begin = async (page) => {
    await page.locator('#btn-start').tap();
    await expect.poll(() => page.evaluate(() => state)).toBe('running');
    await page.evaluate(() => { autoStep = false; shipSpawnEnabled = false; });
};

test.describe("Nehemiah's Wall on a phone", () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'NehemiahsWall'); });

    test('fits the screen with rotate, ready and pause buttons', async ({ page }) => {
        await begin(page);
        await T.expectPhoneReady(page);
        for (const k of ['r', 'n', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText('move cursor')).toBeHidden();
    });

    test('the board uses the width of an upright phone', async ({ page }) => {
        await begin(page);
        const box = await canvas(page).boundingBox();
        expect(box.width).toBeGreaterThan(page.viewportSize().width * 0.93);
    });

    test('nothing is cut off on the smallest phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await begin(page);
        for (const wanted of ['place', 'battle', 'repair']) {
            expect(await page.evaluate(() => phase)).toBe(wanted);
            await expect.poll(async () => {
                const boxes = await Promise.all(['#timer', '#phase', '#canvas', '#tip'].map((s) => page.locator(s).boundingBox()));
                return Math.max(...boxes.map((b) => b.x + b.width));
            }).toBeLessThanOrEqual(320);
            await page.evaluate(() => endPhase());
        }
    });

    test('held sideways, the board, the score and the buttons share the screen', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await begin(page);
        await expect.poll(async () => (await canvas(page).boundingBox()).height).toBeGreaterThan(225);
        const box = await canvas(page).boundingBox();
        expect(box.y + box.height).toBeLessThanOrEqual(342);
        for (const k of ['r', 'n', 'p']) {
            const b = await T.control(page, k).boundingBox();
            expect(b.x >= box.x + box.width || b.x + b.width <= box.x, `${k} is beside the board`).toBe(true);
        }
        const hud = await page.locator('#score').boundingBox();
        expect(hud.y).toBeGreaterThanOrEqual(0);
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('tapping inside the walls places a catapult', async ({ page }) => {
        await begin(page);
        await tapCell(page, 11, 7);
        await expect.poll(() => page.evaluate(() => cannons.map((c) => [c.col, c.row]))).toEqual([[11, 7]]);
    });

    test('a tap in the corner of the courtyard still finds room for a catapult', async ({ page }) => {
        await begin(page);
        await tapCell(page, 17, 13); // its other three cells would be in the wall
        await expect.poll(() => page.evaluate(() => cannons.map((c) => [c.col, c.row]))).toEqual([[16, 12]]);
    });

    test('dragging shows the stones above the finger and sets them on release', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { endPhase(); endPhase(); currentPiece = makePiece('dot'); });
        const box = await canvas(page).boundingBox();
        const s = await page.context().newCDPSession(page);
        const at = ([fx, fy]) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy, id: 1 });
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(cellAt(22, 12))] });
        await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(cellAt(23, 14))] });
        const during = await page.evaluate(() => ({ ...cursor, next: currentPiece.name }));
        expect(during.col).toBe(23);
        expect(during.row).toBeLessThan(13); // clear of the finger
        expect(during.next).toBe('dot');     // nothing set down yet
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await expect.poll(() => page.evaluate(([c, r]) => structures[r][c], [during.col, during.row])).toBe(1);
    });

    test('turning a piece in mid-carry keeps it clear of the finger', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { endPhase(); endPhase(); currentPiece = makePiece('I'); });
        await T.touchDown(page, canvas(page));
        await page.waitForTimeout(300);
        await page.evaluate(() => TouchControls.pressKey('r'));
        // The finger is on row 11; the upright piece is four rows tall.
        expect(await page.evaluate(() => cursor.row + 3)).toBeLessThan(11);
        await T.touchUp(page);
    });

    test('a finger still down when the raiders come does not throw a stone', async ({ page }) => {
        await begin(page);
        await tapCell(page, 11, 7);
        await T.touchDown(page, canvas(page));
        await page.evaluate(() => endPhase());
        await T.touchUp(page);
        expect(await page.evaluate(() => [phase, shots.length])).toEqual(['battle', 0]);
    });

    test('rotate, ready and pause work by touch', async ({ page }) => {
        await begin(page);
        await T.tapControl(page, 'n');
        expect(await page.evaluate(() => phase)).toBe('battle');
        await page.evaluate(() => { endPhase(); currentPiece = makePiece('I'); });
        await T.tapControl(page, 'r');
        expect(await page.evaluate(() => Math.max(...currentPiece.cells.map((c) => c[1])))).toBe(3);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay')).toBeVisible();
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('the wording is for fingers, not for a mouse or keys', async ({ page }) => {
        await expect(page.locator('#overlay')).not.toContainText(/press|click|space/i);
        await begin(page);
        await page.evaluate(() => endPhase());
        await expect(page.locator('#tip')).toContainText(/tap/i);
        await expect(page.locator('#tip')).not.toContainText(/click/i);
    });

    test('a high score can be signed by touch', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 900; gameOver(); });
        await page.waitForTimeout(700);
        await page.locator('#name-input').fill('Hanun');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Hanun');
        await T.expectPhoneReady(page);
    });
});
