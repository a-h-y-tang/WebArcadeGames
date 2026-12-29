const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const KEYS = [...'qwertyuiopasdfghjklzxcvbnm', 'Escape', 'Backspace'];
const apart = (a, b) => a.x >= b.x + b.width - 0.5 || a.x + a.width <= b.x + 0.5 || a.y >= b.y + b.height - 0.5 || a.y + a.height <= b.y + 0.5;

test.describe('Words of Life on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'WordsOfLife'); });

    test('fits the screen with a keyboard, let go and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of KEYS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Type|Esc to|Press/).filter({ visible: true })).toHaveCount(0);
    });

    test('the letters are laid out like a phone keyboard', async ({ page }) => {
        for (const row of ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']) {
            let last = null;
            for (const k of row) {
                const box = await T.control(page, k).boundingBox();
                if (last) {
                    expect(Math.abs(box.y - last.y), k).toBeLessThan(1);
                    expect(box.x, k).toBeGreaterThan(last.x);
                }
                last = box;
            }
        }
    });

    test('tapping letters types into the falling word', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; step(50); });
        for (const ch of 'go') await T.tapControl(page, ch);
        expect(await page.evaluate(() => activeWord.typed)).toBe(2);
        await T.tapControl(page, 'Backspace');
        expect(await page.evaluate(() => activeWord)).toBe(null);
        for (const ch of 'god') await T.tapControl(page, ch);
        expect(await page.evaluate(() => score)).toBe(30);
        await T.tapControl(page, 'Escape');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('the field, the verse, the figures and the keys keep clear of each other, upright or sideways', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.evaluate(() => { startGame(12); }); // the longest verse
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.height, where).toBeGreaterThan(size.height * 0.3);
            const keys = await page.locator('#tc-bar .tc-btn').evaluateAll((all) => all.map((el) => [el.dataset.key, el.getBoundingClientRect().toJSON()]));
            expect(keys.map(([k]) => k).sort(), where).toEqual([...KEYS].sort());
            for (const [k, box] of keys) {
                expect(box.left >= 0 && box.right <= size.width && box.bottom <= size.height, `${k} is on the screen at ${where}`).toBe(true);
                expect(box.width, `${k} at ${where}`).toBeGreaterThanOrEqual(26);
            }
            const rest = [];
            for (const id of ['#verse', '#score', '#words', '#level', '#lives']) rest.push([id, await page.locator(id).boundingBox()]);
            for (const [id, box] of [['the field', board], ...rest]) {
                expect(box.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(box.y, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width, `${id} at ${where}`).toBeLessThanOrEqual(size.width + 1);
                if (id !== 'the field') expect(apart(board, box), `${id} and the field at ${where}`).toBe(true);
                for (const [k, key] of keys) expect(apart(key, box), `${k} and ${id} at ${where}`).toBe(true);
            }
            const verse = await page.locator('#verse').evaluate((el) => [el.scrollHeight, el.clientHeight]);
            expect(verse[0], `all of the verse shows at ${where}`).toBeLessThanOrEqual(verse[1] + 1);
            expect(await page.evaluate(() => 26 * (canvas.clientWidth / WIDTH)), `letters at ${where}`).toBeGreaterThanOrEqual(18);
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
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
        for (const b of await page.locator('#overlay button:visible, #paces label').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
