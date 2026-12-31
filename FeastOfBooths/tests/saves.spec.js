// High scores, names, and what the browser remembers between visits.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, start, solve } = require('./helpers');

const FIVE = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i + 1}`, score, camp: i + 1 }));
const rows = (page) => page.locator('#scores tbody tr').allInnerTexts().then((all) => all.map((t) => t.split(/\s+/).join(' ')));
const finish = (page, points) => page.evaluate((n) => { startJourney(1); score = n; endJourney(); }, points);
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

test.describe('Feast of Booths high scores', () => {
    test('are on the menu, and say so when there are none', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Feast of Booths');
    });

    test('a top five score is signed, marked in the list, kept, and its name remembered', async ({ page }) => {
        await open(page, { 'feastofbooths-scores': FIVE });
        await finish(page, 350);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        await page.locator('#btn-scores').click();
        expect(await rows(page)).toEqual(['1 P1 500 1', '2 P2 400 2', '3 Miriam 350 1', '4 P3 300 3', '5 P4 200 4']);
        await finish(page, 360);
        await expect(page.locator('#name-input')).toHaveValue('Miriam');
    });

    test('a score under the fifth, or equal to it, is not asked for a name', async ({ page }) => {
        await open(page, { 'feastofbooths-scores': FIVE });
        for (const points of [0, 50, 100]) {
            await finish(page, points);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        }
    });

    test('a name is trimmed and cut to twelve, and none at all is Friend', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => ['  Mary   Ann ', 'Nebuchadnezzar', '   ', '😀'.repeat(20)].map(cleanName)))
            .toEqual(['Mary Ann', 'Nebuchadnezz', 'Friend', '😀'.repeat(12)]);
    });

    test('a name is shown as text, never as HTML', async ({ page }) => {
        await open(page, { 'feastofbooths-scores': [{ name: '<b>x</b>', score: 9, camp: 1 }] });
        await page.locator('#btn-scores').click();
        expect(await rows(page)).toEqual(['1 <b>x</b> 9 1']);
    });

    test('a score nobody signs is kept under the last name', async ({ page }) => {
        await open(page, { 'feastofbooths-name': 'Ezra' });
        await finish(page, 700);
        await page.locator('#btn-home').click();
        expect(await saved(page, 'feastofbooths-scores')).toEqual([{ name: 'Ezra', score: 700, camp: 1 }]);
        await finish(page, 800);
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        expect((await saved(page, 'feastofbooths-scores')).map((s) => s.score)).toEqual([800, 700]);
    });

    test('a journey can be ended early from the menu, and one left for a new one still counts', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-end')).toBeHidden(); // nothing to keep yet
        await page.locator('#btn-start').click();
        await solve(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-form button').click();
        await start(page);
        await solve(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => [loadScores().length, score, underway])).toEqual([2, 0, true]);
    });
});

test.describe('Feast of Booths saves', () => {
    test('the journey goes on after a reload, booths, sand, hints and all', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.evaluate(() => { nextCamp(); giveHint(); });
        await solve(page, 2);
        const now = () => page.evaluate(() => [camp, score, hints, placed, JSON.stringify(marks), [...fixed]]);
        const was = await now();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        const is = await now();
        expect(is).toEqual([...was.slice(0, 3), was[3] + 1, ...was.slice(4)]); // the last booth is counted by then
    });

    test('a camp that is finished is not paid for twice', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        const paid = await page.evaluate(() => score);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [camp, score, cellsWith(marks, BOOTH).length])).toEqual([2, paid, 0]);
    });

    test('camps reached can be chosen on the menu, with the best each has paid', async ({ page }) => {
        await open(page, { 'feastofbooths-reached': 3, 'feastofbooths-bests': [600, 450] });
        await expect(page.locator('#pick-name')).toHaveText('1. Succoth');
        await expect(page.locator('#pick-best')).toHaveText('best 600');
        for (let i = 0; i < 5; i++) await page.locator('#btn-next').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('3. Marah');
        await expect(page.locator('#pick-best')).toHaveText('not yet kept');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('3/12');
    });

    test('damaged saves are passed over', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const good = { camp: 2, score: 100, placed: 0, hints: 0, marks: '', fixed: [] };
        const bad = [
            '{', '[]', '7', 'null',
            { ...good, camp: 99 }, { ...good, camp: 1.5 }, { ...good, score: -5 }, { ...good, score: 1e9 }, { ...good, score: 'x' },
        ];
        for (const journey of bad) {
            await open(page, {
                'feastofbooths-journey': journey, 'feastofbooths-scores': '{"a":1}', 'feastofbooths-bests': '"x"', 'feastofbooths-reached': '-4',
            });
            await expect(page.locator('#btn-start')).toHaveText('Start Journey');
        }
        for (const part of [{ marks: 5 }, { marks: 'zz' }, { marks: 'b'.repeat(500) }, { fixed: 'q' }, { fixed: [-1, 1e6, null] }, { placed: 'a', hints: -3 }]) {
            await open(page, { 'feastofbooths-journey': { ...good, ...part } });
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [camp, score, cellsWith(marks, BOOTH).length, fixed.size, placed, hints]), JSON.stringify(part)).toEqual([2, 100, 0, 0, 0, 0]);
        }
        expect(errors).toEqual([]);
    });

    test('works when the browser refuses to save', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await finish(page, 900);
        await page.locator('#name-form button').click();
        expect(await rows(page)).toEqual(['1 Friend 900 1']);
        await start(page);
        await page.locator('#btn-menu').click();
        await page.locator('#fresh button').first().click(); // the journey waits in memory
        await page.locator('#btn-menu').click();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
    });
});
