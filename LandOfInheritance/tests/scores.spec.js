// The high scores, the saved journey, and what the browser remembers.
const { test, expect } = require('@playwright/test');
const { open, start, solve, GAME_URL } = require('./helpers');

const K = (name) => `land-of-inheritance-${name}`;
const FIVE = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i + 1}`, score, land: i + 1 }));
const end = (page, points) => page.evaluate((p) => { startJourney(2); score = p; endJourney(); }, points);
const rows = (page) => page.locator('#scores tbody tr');
const list = (page) => page.evaluate(() => loadScores().map((s) => `${s.name} ${s.score}`));

test.describe('high scores', () => {
    test('there are none at first, and the menu says so', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Land of Inheritance');
    });

    test('a top five score is signed, shown, and there after a reload', async ({ page }) => {
        await open(page, { [K('scores')]: FIVE });
        await end(page, 350);
        await page.locator('#name-input').fill('  Ruth   M ');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).nth(2)).toHaveClass('mine');
        await expect(rows(page).nth(2)).toContainText('Ruth M');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).nth(2)).toContainText('Ruth M');
        expect(await list(page)).toEqual(['P1 500', 'P2 400', 'Ruth M 350', 'P3 300', 'P4 200']);
    });

    test('a score below the top five, or of nothing, is not asked for a name', async ({ page }) => {
        await open(page, { [K('scores')]: FIVE });
        for (const points of [100, 99, 0]) {
            await end(page, points);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(rows(page)).toHaveCount(5);
        }
    });

    test('a name is plain text, cut at twelve letters', async ({ page }) => {
        await open(page);
        await end(page, 50);
        await page.evaluate(() => { nameInput.value = '<b>Bartholomew</b>'; });
        await page.locator('#name-form button').click();
        await expect(rows(page).first()).toContainText('<b>Bartholom');
        expect(await page.locator('#scores b').count()).toBe(0);
    });

    test('an unsigned score is kept under the last name used', async ({ page }) => {
        await open(page, { [K('name')]: 'Caleb' });
        await end(page, 50);
        await page.locator('#btn-home').click();
        expect(await list(page)).toEqual(['Caleb 50']);
        await end(page, 70);
        await page.reload();
        expect(await list(page)).toEqual(['Caleb 70', 'Caleb 50']);
    });

    test('a journey can be ended from the menu, and one left for another is kept', async ({ page }) => {
        await open(page, { [K('name')]: 'Caleb' });
        await start(page);
        await solve(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-new').click();
        expect(await list(page)).toEqual(['Caleb 980']);
        await solve(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#overlay-title')).toHaveText('Journey’s end');
        await expect(page.locator('#name-input')).toHaveValue('Caleb');
    });

    test('a damaged list is mended', async ({ page }) => {
        for (const bad of ['{', '7', [null, { name: 5, score: 5, land: 1 }, { name: 'A', score: 'x', land: 1 }, { name: 'B', score: 5, land: 99 }, { name: 'Good', score: 5, land: 2 }]]) {
            await open(page, { [K('scores')]: bad });
            expect(await list(page)).toEqual(Array.isArray(bad) ? ['Good 5'] : []);
        }
    });
});

test.describe('the journey', () => {
    const snap = (page) => page.evaluate(() => ({ land, score, stones, fields, marked, corrections }));

    test('goes on after a reload just as it was', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.evaluate(() => { nextLand(); giveHint(); });
        await solve(page, 2);
        const before = await snap(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        expect(await snap(page)).toEqual(before);
        await page.locator('#btn-start').click();
        await solve(page);
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('a finished land is not paid for twice', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [land, score, fields.length])).toEqual([2, 980, 0]);
    });

    test('the next land is the same whether or not the page is loaded again', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.reload();
        const after = await page.evaluate(() => stones);
        await page.reload();
        expect(await page.evaluate(() => stones)).toEqual(after);
    });

    test('a damaged save is mended or dropped', async ({ page }) => {
        const save = { land: 1, seed: 7, score: 0, marked: 1, corrections: 0, fields: [] };
        const load = async (change) => {
            await open(page, { [K('journey')]: { ...save, ...change } });
            return page.evaluate(() => [underway, fields.length]);
        };
        for (const change of [{ land: 0 }, { land: 13 }, { score: -1 }, { score: 20 }, { seed: 'x' }, { seed: -4 }, { seed: 2 ** 32 }, { land: 2, score: 981 }]) {
            expect(await load(change), JSON.stringify(change)).toEqual([false, 0]);
        }
        const good = await page.evaluate(() => makeLand(7, 6, 7).answer);
        const bad = [null, 4, { r: 0 }, { r: -1, c: 0, w: 2, h: 2 }, { r: 0, c: 0, w: 99, h: 1 }, { r: 0.5, c: 0, w: 1, h: 2 }, good[0], good[0]];
        expect(await load({ fields: bad })).toEqual([true, 1]);
        expect(await load({ fields: good }), 'already finished').toEqual([true, 0]);
        expect(await load({ fields: 'no' })).toEqual([true, 0]);
        // A wrong field cannot have come from a hint.
        await load({ fields: [{ ...good.find((a) => a.w > 2), w: 2, fixed: true }, { ...good[0], fixed: true }] });
        expect(await page.evaluate(() => fields.every((f) => !f.fixed || isRight(f)))).toBe(true);
    });

    test('any land reached can be the start, and only those', async ({ page }) => {
        await open(page, { [K('reached')]: 4, [K('bests')]: [980, null, 700] });
        await expect(page.locator('#pick-name')).toHaveText('1. Reuben');
        await expect(page.locator('#pick-best')).toHaveText('best 980');
        for (let i = 0; i < 6; i++) await page.locator('#btn-next').dispatchEvent('click');
        await expect(page.locator('#pick-name')).toHaveText('4. Ephraim');
        await expect(page.locator('#pick-best')).toHaveText('not finished yet');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('4/12');
    });
});

test('the game can be played where the browser blocks storage', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
    await page.goto(GAME_URL);
    await end(page, 90);
    await page.locator('#name-input').fill('Deborah');
    await page.keyboard.press('Enter');
    await expect(rows(page)).toContainText(['Deborah']);
    expect(errors).toEqual([]);
});
