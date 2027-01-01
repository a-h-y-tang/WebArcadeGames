// The journey, the high scores, and what is saved.
const { test, expect } = require('@playwright/test');
const { open, start, solve } = require('./helpers');

/** As when the player goes to another tab or app, and comes back. */
const setHidden = (page, hidden) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { value: h, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

const top = (n, score = 100) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, score: score * (n - i), board: 1 }));

test.describe('the journey', () => {
    test('is saved after every move and goes on after a reload', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await solve(page);
        await page.locator('#btn-start').click();
        const before = await page.evaluate(() => {
            giveHint();
            const [free, next] = map.squares.filter((i) => !numbers[i]);
            writeNumber(free, answer[free]);
            toggleNote(next, 9);
            tick(65);
            saveJourney();
            return { numbers, notes, written, hints, score, minutes: Math.floor(elapsed / 60), fixed: [...fixed] };
        });
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => ({ numbers, notes, written, hints, score, minutes: Math.floor(elapsed / 60), fixed: [...fixed] }))).toEqual(before);
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('a finished board is not paid for twice by a reload', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [board, score, written])).toEqual([2, 1000, 0]);
    });

    test('boards reached can be chosen, and the best of each is shown', async ({ page }) => {
        await open(page, { 'kakuro-reached': 4, 'kakuro-points': [1000, 1500], 'kakuro-best': { 0: 75 } });
        await expect(page.locator('#pick-name')).toHaveText('1. Warm-up');
        await expect(page.locator('#pick-best')).toHaveText('best 1000, fastest 1:15');
        for (let i = 0; i < 3; i++) await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // there is no fifth yet
        await expect(page.locator('#pick-name')).toHaveText('4. Line upon Line');
        await expect(page.locator('#pick-best')).toHaveText('not finished yet');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('4/12');
    });

    test('the three boards that were never locked still are not', async ({ page }) => {
        for (const saved of [{}, { 'kakuro-reached': 1 }, { 'kakuro-reached': 'x' }]) {
            await open(page, saved);
            expect(await page.evaluate(() => reached)).toBe(3);
        }
    });

    test('finishing a board opens the next and keeps its best', async ({ page }) => {
        await open(page);
        await start(page, 3);
        await solve(page);
        await start(page, 3);
        await page.evaluate(() => giveHint());
        await solve(page);
        expect(await page.evaluate(() => [loadReached(), loadRecords(POINTS_KEY)[2]])).toEqual([4, 2800]);
    });

    test('a save that could not have happened is refused or mended', async ({ page }) => {
        const journey = (extra) => ({ 'kakuro-journey': { board: 1, score: 0, written: 0, hints: 0, numbers: [], notes: [], fixed: [], ...extra } });
        for (const bad of [{ 'kakuro-journey': 'not json' }, { 'kakuro-journey': '[1]' }, journey({ board: 13 }), journey({ board: 0 }), journey({ score: 5 }), journey({ score: -1 }), journey({ board: 2, score: 1001 })]) {
            await open(page, bad);
            expect(await page.evaluate(() => [underway, board, score]), JSON.stringify(bad)).toEqual([false, 1, 0]);
        }
        await open(page, journey({ numbers: [7, 4, 9, 'x', null, 1, 4, 9.5, 3, 0, 1, 10], notes: [2, 2, 65535, -1, 'y', 0, 2, -4, 6, 0, 0, 6, 2048], fixed: [0, 6, 7, 99], written: -3, elapsed: 'soon' }));
        const got = await page.evaluate(() => ({ underway, numbers, notes, fixed: [...fixed], written, hints, seconds: Math.floor(elapsed) }));
        expect(got).toEqual({
            underway: true,
            numbers: [0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            notes: [...Array(11).fill(0), 6, ...Array(13).fill(0)],
            fixed: [6],
            written: 0,
            hints: 1,
            seconds: 0,
        });
    });

    test('a full answer in a save is not paid for', async ({ page }) => {
        await open(page);
        const numbers = await page.evaluate(() => answer);
        await open(page, { 'kakuro-journey': { board: 1, score: 0, written: 10, hints: 0, numbers, notes: [], fixed: [] } });
        expect(await page.evaluate(() => [underway, numbers.filter(Boolean).length])).toEqual([true, 0]);
    });
});

test.describe('giving up a board', () => {
    test('a board with numbers on it is given up only at the second press', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page, 2);
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-new')).toHaveText('New journey here');
        await page.locator('#btn-new').dblclick();
        expect(await page.evaluate(() => [state, emptyIn(map.squares)])).toEqual(['menu', 2]);
        await expect(page.locator('#btn-new')).toHaveText('Press again to drop this board');
        await page.waitForTimeout(600); // no longer a double click
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => [state, emptyIn(map.squares)])).toEqual(['playing', 10]);
    });

    test('so it is with ending the journey, and an empty board needs one press', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 50; writeNumber(6, 1); goHome(); });
        await page.locator('#btn-end').click();
        expect(await page.evaluate(() => state)).toBe('menu');
        await page.evaluate(() => { resumeJourney(); erase(6); goHome(); });
        await expect(page.locator('#btn-end')).toHaveText('End and keep score');
        await page.locator('#btn-end').click();
        expect(await page.evaluate(() => state)).toBe('over');
    });
});

test.describe('the clock', () => {
    test('goes while a board is played, and not behind a menu', async ({ page }) => {
        await page.clock.install();
        await open(page);
        await start(page);
        await page.clock.runFor(5000);
        await expect(page.locator('#time')).toHaveText('0:05');
        await page.locator('#btn-menu').click();
        await page.clock.runFor(90000);
        await expect(page.locator('#time')).toHaveText('0:05');
        await page.reload();
        await page.locator('#btn-start').click();
        await page.clock.runFor(60000);
        await expect(page.locator('#time')).toHaveText('1:05');
    });

    test('stops while the page is hidden, and is saved then', async ({ page }) => {
        await page.clock.install();
        await open(page);
        await start(page);
        await page.clock.runFor(4000);
        await setHidden(page, true);
        expect(await page.evaluate(() => Math.round(loadJourney().elapsed))).toBe(4);
        await page.clock.runFor(60000);
        await expect(page.locator('#time')).toHaveText('0:04');
        await setHidden(page, false);
        await page.clock.runFor(2000);
        await expect(page.locator('#time')).toHaveText('0:06');
    });

    test('time since the last move is not lost by a reload', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => tick(40));
        await page.reload();
        expect(await page.evaluate(() => Math.floor(elapsed))).toBeGreaterThanOrEqual(40);
    });

    const finishIn = (page, seconds, hinted = false) => page.evaluate(([s, h]) => {
        startJourney(1);
        tick(s);
        if (h) giveHint();
        for (const i of map.squares) writeNumber(i, answer[i]);
        return [document.getElementById('overlay-detail').textContent, loadRecords(TIMES_KEY)[0]];
    }, [seconds, hinted]);

    test('the fastest time of a board is kept, and told, unless a hint was used', async ({ page }) => {
        await open(page);
        expect(await finishIn(page, 100)).toEqual(['500 for the squares, 500 for care. Time 1:40, your fastest yet.', 100]);
        expect(await finishIn(page, 120)).toEqual(['500 for the squares, 500 for care. Time 2:00.', 100]);
        expect(await finishIn(page, 9, true)).toEqual(['500 for the squares, 500 for care, less 100 for hints. Time 0:09.', 100]);
        expect(await finishIn(page, 99)).toEqual(['500 for the squares, 500 for care. Time 1:39, your fastest yet.', 99]);
    });

    test('times saved by the older game are kept', async ({ page }) => {
        await open(page, { 'kakuro-best': { 0: 61, 2: 400 } });
        await expect(page.locator('#pick-best')).toHaveText('fastest 1:01');
        await finishIn(page, 30);
        expect(await page.evaluate(() => loadRecords(TIMES_KEY).slice(0, 4))).toEqual([30, null, 400, null]);
    });
});

test.describe('giving up, asked about', () => {
    test('only one button asks at a time, and notes count as work', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 50; toggleNote(6, 1); goHome(); });
        await page.locator('#btn-new').click();
        await expect(page.locator('#btn-new')).toHaveText('Press again to drop this board');
        await page.locator('#btn-end').click();
        await expect(page.locator('#btn-end')).toHaveText('Press again to drop this board');
        await expect(page.locator('#btn-new')).toHaveText('New journey here');
        expect(await page.evaluate(() => state)).toBe('menu');
    });
});

test('a page brought back by the Back button takes up what was saved since', async ({ page }) => {
    await open(page);
    await start(page);
    await page.evaluate(() => {
        localStorage.setItem('kakuro-journey', JSON.stringify({ ...loadJourney(), board: 2, score: 900, numbers: [] }));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await expect(page.locator('#overlay-score')).toHaveText('Crossroads, 900 points so far');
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
        await page.evaluate(() => { nextBoard(); writeNumber(8, 3); });
        await expect(other.locator('#overlay-score')).toContainText('Crossroads, 1000 points');
        await other.locator('#btn-start').click();
        expect(await other.evaluate(() => [board, score, numbers[8], reached])).toEqual([2, 1000, 3, 3]);
        await other.evaluate(() => writeNumber(9, 2));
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

    test('New Journey after a score does not drop a board begun in the other tab', async ({ page }) => {
        await open(page);
        const other = await second(page);
        await page.evaluate(() => { startJourney(1); score = 70; endJourney(); });
        await start(other, 2);
        await other.evaluate(() => writeNumber(8, 2));
        await expect.poll(() => page.evaluate(() => (loadJourney() || {}).written)).toBe(1); // the tabs share it a moment later
        await page.locator('#btn-start').click();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        expect(await page.evaluate(() => [state, board, numbers[8]])).toEqual(['menu', 2, 2]);
    });

    test('a score being signed is not disturbed, and the other journey is found after it', async ({ page }) => {
        await open(page);
        const other = await second(page);
        await page.evaluate(() => { startJourney(1); score = 70; endJourney(); });
        await start(other);
        await other.evaluate(() => writeNumber(6, 2));
        await expect.poll(() => page.evaluate(() => (loadJourney() || {}).written)).toBe(1);
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        expect(await page.evaluate(() => [numbers[6], loadScores()[0].score])).toEqual([2, 70]);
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
        await expect(page.locator('#overlay-title')).toHaveText('Kakuro');
    });

    test('only five are kept, and equals go behind', async ({ page }) => {
        await open(page, { 'kakuro-scores': top(5) });
        await finish(page, 300);
        await page.locator('#name-input').fill('New');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td:nth-child(2)')).toHaveText(['P1', 'P2', 'P3', 'New', 'P4']);
    });

    test('a score below the five, or of nothing, is not asked for a name', async ({ page }) => {
        await open(page, { 'kakuro-scores': top(5) });
        await finish(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await open(page, { 'kakuro-scores': '' });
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
        await open(page, { 'kakuro-name': 'Naomi' });
        await finish(page, 900);
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Naomi', score: 900, board: 1 }]);
        await finish(page, 800);
        await page.reload();
        expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([900, 800]);
    });

    test('a score is safe if the browser drops the page, and can still be signed if not', async ({ page }) => {
        await open(page, { 'kakuro-name': 'Naomi', 'kakuro-scores': top(5) });
        await finish(page, 900);
        const names = () => page.evaluate(() => JSON.parse(localStorage.getItem('kakuro-scores')).map((s) => s.name));
        await setHidden(page, true);
        expect(await names()).toEqual(['Naomi', 'P1', 'P2', 'P3', 'P4']);
        await setHidden(page, false);
        await setHidden(page, true);
        expect(await names()).toEqual(['Naomi', 'P1', 'P2', 'P3', 'P4']);
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        expect(await names()).toEqual(['Ruth', 'P1', 'P2', 'P3', 'P4']);
        await finish(page, 950);
        await expect(page.locator('#name-input')).toHaveValue('Ruth');
    });

    test('a journey can be ended from the menu, and one left behind is kept', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.locator('#btn-start').click();
        await page.locator('#btn-menu').click();
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => [score, board, loadScores()])).toEqual([0, 1, [{ name: 'Friend', score: 1000, board: 2 }]]);
        await page.evaluate(() => { score = 2000; });
        await page.locator('#btn-menu').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('damaged lists are read as far as they make sense', async ({ page }) => {
        await open(page, { 'kakuro-scores': [null, { name: 'A', score: '9' }, { name: 'B', score: 5, board: 99 }, { name: 'C', score: 7, board: 2 }], 'kakuro-points': { a: 1 }, 'kakuro-best': [-5, '9'], 'kakuro-reached': 40 });
        expect(await page.evaluate(() => [loadScores(), reached, loadRecords(POINTS_KEY), loadRecords(TIMES_KEY)])).toEqual([[{ name: 'C', score: 7, board: 2 }], 3, Array(12).fill(null), Array(12).fill(null)]);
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
