const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { wayOut, ship, square } = require('./helpers');

test.describe('Little Ships on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'RushHour'); });

    const begin = (page) => page.getByRole('button', { name: 'Begin the journey' }).tap();

    /** Drags a ship by whole squares, with a finger. */
    async function drag(page, id, by) {
        const water = await page.locator('#water').boundingBox();
        const cell = water.width / 6;
        const at = await page.evaluate((i) => board.ships.find((s) => s.id === i), id);
        const from = [at.c + 0.5, at.r + 0.5];
        const to = at.across ? [from[0] + by, from[1]] : [from[0], from[1] + by];
        const part = ([x, y]) => [x * cell / water.width, y * cell / water.height];
        await T.drag(page, page.locator('#water'), part(from), part(to));
    }

    test('fits the screen, with no keyboard help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await begin(page);
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/click/i);
        expect((await square(page, 0, 0).boundingBox()).width).toBeGreaterThanOrEqual(44);
    });

    test('a harbour by dragging, then on to the next', async ({ page }) => {
        await begin(page);
        for (const [id, by] of await wayOut(page, 0)) await drag(page, id, by);
        await expect(page.locator('#overlay-title')).toHaveText('Out to sea!');
        await page.getByRole('button', { name: 'Next harbour' }).tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('tap a ship, then a marked square; and a tap right after a drag counts', async ({ page }) => {
        await begin(page);
        await drag(page, 'B', -1);
        await expect(page.locator('#moves')).toHaveText('0');       // nowhere to go: D is above it
        await ship(page, 'E').tap();
        await expect(square(page, 0, 0)).toHaveClass(/reach/);
        await square(page, 0, 0).tap();
        await expect(page.locator('#moves')).toHaveText('1');
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('a score is signed by touch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('rushhour-run',
            JSON.stringify({ level: 1, points: 60, ms: 5000, over: true, board: null })));
        await page.reload();
        await page.getByRole('button', { name: 'Sign your score' }).tap();
        await page.getByLabel('Your name').fill('Ruth');
        await page.getByRole('button', { name: 'Save' }).tap();
        await expect(page.locator('#scores tr.mine')).toContainText('Ruth');
    });
});
