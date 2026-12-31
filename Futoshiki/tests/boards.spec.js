// The twelve boards, the hints, the journey, and what is saved.
const { test, expect } = require('@playwright/test');
const { open, start, solve, useBoard, countAnswers } = require('./helpers');

const top = (n, score = 100) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, score: score * (n - i), board: 1 }));

test.describe('the boards', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each well formed, growing, with a name and a verse', async ({ page }) => {
        const boards = await page.evaluate(() => BOARDS);
        expect(boards).toHaveLength(12);
        expect(new Set(boards.map((b) => b.name)).size).toBe(12);
        let size = 5;
        for (const { name, verse, ref, rows } of boards) {
            const n = (rows.length + 1) / 2;
            expect(n, name).toBeGreaterThanOrEqual(size);
            size = n;
            rows.forEach((row, y) => expect(row, name).toMatch(y % 2 ? new RegExp(`^[ ^v]( [ ^v]){${n - 1}}$`) : new RegExp(`^[.1-${n}]([ <>][.1-${n}]){${n - 1}}$`)));
            expect(verse.length, name).toBeGreaterThan(20);
            expect(ref, name).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
        }
    });

    test('each has exactly one answer, counted another way', async ({ page }) => {
        for (const { name, rows } of await page.evaluate(() => BOARDS)) expect(countAnswers(rows), name).toBe(1);
    });

    test('hints alone finish every board without a wrong number', async ({ page }) => {
        const results = await page.evaluate(() => BOARDS.map((_, n) => {
            startJourney(n + 1);
            const right = answer;
            while (state === 'playing') {
                const found = giveHint();
                if (!found || found.kind === 'wrong' || right[found.square] !== found.value) return [n + 1, found];
            }
            return state;
        }));
        expect(results).toEqual([...Array(11).fill('cleared'), 'over']);
    });

    test('a board loads quickly', async ({ page }) => {
        expect(await page.evaluate(() => {
            const from = performance.now();
            loadBoard(12);
            return performance.now() - from;
        })).toBeLessThan(500);
    });
});

test.describe('hints', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('names the numbers its lines and the signs rule out', async ({ page }) => {
        await useBoard(page, '. .<.', '  v  ', '. . .', '     ', '. . 1');
        await page.locator('#btn-hint').click();
        // Above one square and below another, the middle one of the top row can only be 2.
        expect(await page.evaluate(() => [selected, numbers[1], fixed.has(1)])).toEqual([1, 2, true]);
        await expect(page.locator('#status')).toHaveText('Row 1, column 2 is 2: the signs rule out 1 and 3.');
    });

    test('names the line that has one place left', async ({ page }) => {
        await start(page);
        const say = (line) => page.evaluate((l) => hintText({ square: 16, value: 4, line: l }), line);
        expect(await say(3)).toBe('Row 4, column 2 is 4: it is the only place left for 4 in row 4.');
        expect(await say(6)).toContain('for 4 in column 2.');
    });

    test('gives each kind of reason in words', async ({ page }) => {
        await start(page);
        const say = (seen, signs, other) => page.evaluate((f) => hintText({ square: 0, value: 4, ...f }), { seen, signs, other });
        expect(await say([1, 2], [5], [3])).toBe('Row 1, column 1 is 4: 1 and 2 are in its row or column, the signs rule out 5, and 3 could not come right further on.');
        expect(await say([1], [2, 3, 5], [])).toBe('Row 1, column 1 is 4: 1 is in its row or column, and the signs rule out 2, 3 and 5.');
    });

    test('takes away what is wrong first, and only that', async ({ page }) => {
        await start(page);
        const found = await page.evaluate(() => {
            const [a, b, c] = numbers.flatMap((v, i) => (v ? [] : [i]));
            writeNumber(a, answer[a]);
            writeNumber(b, (answer[b] % 5) + 1);
            writeNumber(c, (answer[c] % 5) + 1);
            document.getElementById('btn-hint').click();
            return [numbers[a] === answer[a], numbers[b], numbers[c], hints, undos.length];
        });
        expect(found).toEqual([true, 0, 0, 1, 0]);
        await expect(page.locator('#status')).toHaveText('2 numbers were not right, and have been rubbed out.');
    });

    test('a hinted number cannot be changed', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => { const { square } = giveHint(); return [writeNumber(square, 1), erase(square), undo()]; })).toEqual([false, false, false]);
    });

    test('the reason goes at the next move', async ({ page }) => {
        await start(page);
        await page.locator('#btn-hint').click();
        await page.evaluate(() => select(numbers.indexOf(0)));
        await expect(page.locator('#status')).toContainText(' is ');
        await page.keyboard.press('n');
        await page.keyboard.press('1');
        await expect(page.locator('#status')).not.toContainText(' is ');
    });
});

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
        expect(await page.evaluate(() => [board, score, written])).toEqual([2, 1800, 0]);
    });

    test('boards reached can be chosen, and the best of each is shown', async ({ page }) => {
        await open(page, { 'futoshiki-reached': 3, 'futoshiki-bests': [1800, 1500] });
        await expect(page.locator('#pick-name')).toHaveText('1. The Two Lights');
        await expect(page.locator('#pick-best')).toHaveText('best 1800');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // there is no fourth yet
        await expect(page.locator('#pick-name')).toHaveText('3. Gideon’s House');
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
        expect(await page.evaluate(() => [loadReached(), loadBests()[0]])).toEqual([2, 1800]);
    });

    test('a save that could not have happened is refused or mended', async ({ page }) => {
        const journey = (extra) => ({ 'futoshiki-journey': { board: 1, score: 0, written: 0, hints: 0, numbers: [], notes: [], fixed: [], ...extra } });
        for (const bad of [{ 'futoshiki-journey': 'not json' }, { 'futoshiki-journey': '[1]' }, journey({ board: 13 }), journey({ board: 0 }), journey({ score: 5 }), journey({ score: -1 }), journey({ board: 2, score: 1801 })]) {
            await open(page, bad);
            expect(await page.evaluate(() => [underway, board, score]), JSON.stringify(bad)).toEqual([false, 1, 0]);
        }
        await open(page, journey({ numbers: [5, 5, 9, 'x', null, 1, 2, 2.5], notes: [2, 2, 65535, -1, 'y'], fixed: [0, 2, 99], written: -3 }));
        const got = await page.evaluate(() => ({ underway, numbers: numbers.slice(0, 7), n: numbers.length, notes: notes.slice(0, 5), fixed: [...fixed], written }));
        expect(got).toEqual({ underway: true, numbers: [1, 2, 0, 0, 5, 5, 2], n: 25, notes: [0, 0, 0, 0, 0], fixed: [], written: 1 });
    });

    test('a full answer in a save is not paid for', async ({ page }) => {
        await open(page);
        const numbers = await page.evaluate(() => answer);
        await open(page, { 'futoshiki-journey': { board: 1, score: 0, written: 18, hints: 0, numbers, notes: [], fixed: [] } });
        expect(await page.evaluate(() => [underway, numbers.filter(Boolean).length])).toEqual([true, 7]);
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
        await expect(page.locator('#overlay-title')).toHaveText('Futoshiki');
    });

    test('only five are kept, and equals go behind', async ({ page }) => {
        await open(page, { 'futoshiki-scores': top(5) });
        await finish(page, 300);
        await page.locator('#name-input').fill('New');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td:nth-child(2)')).toHaveText(['P1', 'P2', 'P3', 'New', 'P4']);
    });

    test('a score below the five, or of nothing, is not asked for a name', async ({ page }) => {
        await open(page, { 'futoshiki-scores': top(5) });
        await finish(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await open(page, { 'futoshiki-scores': '' });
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
        await open(page, { 'futoshiki-name': 'Naomi' });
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
        expect(await page.evaluate(() => [score, board, loadScores()])).toEqual([0, 1, [{ name: 'Friend', score: 1800, board: 2 }]]);
        await page.evaluate(() => { score = 2000; });
        await page.locator('#btn-menu').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('damaged lists are read as far as they make sense', async ({ page }) => {
        await open(page, { 'futoshiki-scores': [null, { name: 'A', score: '9' }, { name: 'B', score: 5, board: 99 }, { name: 'C', score: 7, board: 2 }], 'futoshiki-bests': { a: 1 }, 'futoshiki-reached': 40 });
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
