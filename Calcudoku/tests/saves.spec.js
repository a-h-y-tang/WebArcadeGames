// The journey, the high scores, and what is saved.
const { test, expect } = require('@playwright/test');
const { open, start, solve } = require('./helpers');

const top = (n, score = 100) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, score: score * (n - i), board: 1 }));

test.describe('the journey', () => {
    test('is saved after every move and goes on after a reload', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await solve(page);
        await page.locator('#btn-start').click();
        const before = await page.evaluate(() => {
            giveHint();
            const free = numbers.indexOf(0);
            writeNumber(free, answer[free]);
            toggleNote(numbers.indexOf(0), 3);
            return { numbers, notes, written, hints, score, fixed: [...fixed] };
        });
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => ({ numbers, notes, written, hints, score, fixed: [...fixed] }))).toEqual(before);
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('a finished board is not paid for twice by a reload', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [board, score, written])).toEqual([2, 1600, 0]);
    });

    test('boards reached can be chosen, and the best of each is shown', async ({ page }) => {
        await open(page, { 'calcudoku-reached': 3, 'calcudoku-bests': [1600, 1500] });
        await expect(page.locator('#pick-name')).toHaveText('1. Abraham’s Stars');
        await expect(page.locator('#pick-best')).toHaveText('best 1600');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // there is no fourth yet
        await expect(page.locator('#pick-name')).toHaveText('3. An Omer for Every Man');
        await expect(page.locator('#pick-best')).toHaveText('not finished yet');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('3/12');
    });

    test('finishing a board opens the next and keeps its best', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await start(page);
        await page.evaluate(() => giveHint());
        await solve(page);
        expect(await page.evaluate(() => [loadReached(), loadBests()[0]])).toEqual([2, 1600]);
    });

    test('a save that could not have happened is refused or mended', async ({ page }) => {
        const journey = (extra) => ({ 'calcudoku-journey': { board: 1, score: 0, written: 0, hints: 0, numbers: [], notes: [], fixed: [], ...extra } });
        for (const bad of [{ 'calcudoku-journey': 'not json' }, { 'calcudoku-journey': '[1]' }, journey({ board: 13 }), journey({ board: 0 }), journey({ score: 5 }), journey({ score: -1 }), journey({ board: 2, score: 1601 })]) {
            await open(page, bad);
            expect(await page.evaluate(() => [underway, board, score]), JSON.stringify(bad)).toEqual([false, 1, 0]);
        }
        await open(page, journey({ numbers: [2, 4, 9, 'x', null, 1, 2, 2.5], notes: [2, 2, 65535, -1, 'y', 0, 0, 1, 6], fixed: [0, 5, 99], written: -3 }));
        const got = await page.evaluate(() => ({ underway, numbers, notes, fixed: [...fixed], written, hints }));
        expect(got).toEqual({
            underway: true,
            numbers: [2, 4, 0, 0, 0, 1, 2, ...Array(9).fill(0)],
            notes: [...Array(8).fill(0), 6, ...Array(7).fill(0)],
            fixed: [0],
            written: 3,
            hints: 1,
        });
    });

    test('a full answer in a save is not paid for', async ({ page }) => {
        await open(page);
        const numbers = await page.evaluate(() => answer);
        await open(page, { 'calcudoku-journey': { board: 1, score: 0, written: 16, hints: 0, numbers, notes: [], fixed: [] } });
        expect(await page.evaluate(() => [underway, numbers.filter(Boolean).length])).toEqual([true, 0]);
    });
});

test.describe('giving up a board', () => {
    test('a board with numbers on it is given up only at the second press', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page, 2);
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-new')).toHaveText('New journey');
        await page.locator('#btn-new').dblclick();
        expect(await page.evaluate(() => [state, leftCount()])).toEqual(['menu', 2]);
        await expect(page.locator('#btn-new')).toHaveText('Press again to drop this board');
        await page.waitForTimeout(600); // no longer a double click
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => [state, leftCount()])).toEqual(['playing', 16]);
    });

    test('so it is with ending the journey, and an empty board needs one press', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 50; writeNumber(0, 1); goHome(); });
        await page.locator('#btn-end').click();
        expect(await page.evaluate(() => state)).toBe('menu');
        await page.evaluate(() => { resumeJourney(); erase(0); goHome(); });
        await expect(page.locator('#btn-end')).toHaveText('End and keep score');
        await page.locator('#btn-end').click();
        expect(await page.evaluate(() => state)).toBe('over');
    });
});

test.describe('two tabs', () => {
    const second = async (page) => {
        const other = await page.context().newPage();
        await open(other);
        return other;
    };

    test('a tab left open goes on from where the other has come to', async ({ page }) => {
        await open(page);
        await start(page);
        const other = await second(page);
        await solve(page);
        await page.evaluate(() => { nextBoard(); writeNumber(0, 3); });
        await expect(other.locator('#overlay-score')).toContainText('Joseph’s Corn, 1600 points');
        await other.locator('#btn-start').click();
        expect(await other.evaluate(() => [board, score, numbers[0], reached])).toEqual([2, 1600, 3, 2]);
        await other.evaluate(() => writeNumber(1, 2));
        await expect(page.locator('#overlay-title')).toBeVisible(); // the first steps back to its menu
        expect(await page.evaluate(() => state)).toBe('menu');
    });

    test('a journey is scored once', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.evaluate(() => nextBoard());
        const other = await second(page);
        await page.evaluate(() => { endJourney(); signScore('Ruth'); });
        await expect(other.locator('#btn-start')).toHaveText('Start Journey');
        await expect(other.locator('#btn-end')).toBeHidden();
        expect(await other.evaluate(() => loadScores().length)).toBe(1);
    });

    test('a score being signed is not disturbed, and the other journey is found after it', async ({ page }) => {
        await open(page);
        const other = await second(page);
        await page.evaluate(() => { startJourney(1); score = 70; endJourney(); });
        await start(other);
        await other.evaluate(() => writeNumber(0, 2));
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        expect(await page.evaluate(() => [numbers[0], loadScores()[0].score])).toEqual([2, 70]);
    });
});

test.describe('high scores', () => {
    const finish = (page, points) => page.evaluate((s) => { startJourney(1); score = s; endJourney(); }, points);

    test('a top five score is signed, kept and shown from the menu', async ({ page }) => {
        await open(page);
        await finish(page, 700);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toHaveText('1Ruth7001');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveText(['1Ruth7001']);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Calcudoku');
    });

    test('only five are kept, and equals go behind', async ({ page }) => {
        await open(page, { 'calcudoku-scores': top(5) });
        await finish(page, 300);
        await page.locator('#name-input').fill('New');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td:nth-child(2)')).toHaveText(['P1', 'P2', 'P3', 'New', 'P4']);
    });

    test('a score below the five, or of nothing, is not asked for a name', async ({ page }) => {
        await open(page, { 'calcudoku-scores': top(5) });
        await finish(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await open(page, { 'calcudoku-scores': '' });
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('names are trimmed, shortened and shown as text', async ({ page }) => {
        await open(page);
        await finish(page, 50);
        await page.evaluate(() => signScore('  <b>Bo</b>  and   friends'));
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody td:nth-child(2)')).toHaveText('<b>Bo</b> an');
        expect(await page.evaluate(() => cleanName('   '))).toBe('Friend');
    });

    test('an unsigned score is kept under the last name, once', async ({ page }) => {
        await open(page, { 'calcudoku-name': 'Naomi' });
        await finish(page, 900);
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Naomi', score: 900, board: 1 }]);
        await finish(page, 800);
        await page.reload();
        expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([900, 800]);
    });

    test('a journey can be ended from the menu, and one left behind is kept', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.locator('#btn-start').click();
        await page.locator('#btn-menu').click();
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => [score, board, loadScores()])).toEqual([0, 1, [{ name: 'Friend', score: 1600, board: 2 }]]);
        await page.evaluate(() => { score = 2000; });
        await page.locator('#btn-menu').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('damaged lists are read as far as they make sense', async ({ page }) => {
        await open(page, { 'calcudoku-scores': [null, { name: 'A', score: '9' }, { name: 'B', score: 5, board: 99 }, { name: 'C', score: 7, board: 2 }], 'calcudoku-bests': { a: 1 }, 'calcudoku-reached': 40 });
        expect(await page.evaluate(() => [loadScores(), reached, loadBests()])).toEqual([[{ name: 'C', score: 7, board: 2 }], 1, Array(12).fill(null)]);
    });

    test('the game works when the browser refuses storage', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } }));
        await open(page);
        await finish(page, 400);
        await page.evaluate(() => signScore('Boaz'));
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Boaz', score: 400, board: 1 }]);
        expect(errors).toEqual([]);
    });
});
