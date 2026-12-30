const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { wayThrough, hole } = require('./helpers');

test.describe("Gideon's Few on a phone", () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'PegSolitaire'); });

    const begin = (page) => page.getByRole('button', { name: 'Begin the journey' }).tap();

    test('fits the screen, with no keyboard help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await begin(page);
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/click/i);
        expect((await hole(page, 3, 3).boundingBox()).width).toBeGreaterThanOrEqual(44);
    });

    test('a board by tapping, then on to the next', async ({ page }) => {
        await begin(page);
        const cells = await page.evaluate(() => HOLES);
        for (const [from, to] of await wayThrough(page, 0)) {
            await hole(page, ...cells[from]).tap();
            await hole(page, ...cells[to]).tap();
        }
        await expect(page.locator('#overlay-title')).toHaveText('One jar left!');
        await page.getByRole('button', { name: 'Next board' }).tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('a jump by dragging, then taken back', async ({ page }) => {
        await begin(page);
        const cells = await page.evaluate(() => HOLES);
        const [[from, to]] = await wayThrough(page, 0);
        const box = async (i) => {
            const b = await hole(page, ...cells[i]).boundingBox();
            const s = await page.locator('#stage').boundingBox();
            return [(b.x + b.width / 2 - s.x) / s.width, (b.y + b.height / 2 - s.y) / s.height];
        };
        await T.drag(page, page.locator('#stage'), await box(from), await box(to));
        await expect(page.locator('#jars')).toHaveText('5');
        await expect(page.locator('.picked')).toHaveCount(0);
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#jars')).toHaveText('6');
    });

    test('a score is signed by touch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('peg-solitaire-run',
            JSON.stringify({ level: 1, points: 200, ms: 5000, over: true, board: null })));
        await page.reload();
        await page.getByRole('button', { name: 'Sign your score' }).tap();
        await page.getByLabel('Your name').fill('Ruth');
        await page.getByRole('button', { name: 'Save' }).tap();
        await expect(page.locator('#scores tr.mine')).toContainText('Ruth');
    });
});
