// The twelve puzzles, the hints, the clock and the score, and what is saved.
const { test, expect } = require('@playwright/test');
const { open, start, solve, countAnswers } = require('./helpers');

const top = (n, score = 100) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, score: score * (n - i), level: 1, time: 60 }));

test.describe('the puzzles', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve different ones, well formed, each with a verse', async ({ page }) => {
        const puzzles = await page.evaluate(() => PUZZLES);
        expect(puzzles).toHaveLength(12);
        expect(new Set(puzzles.map((p) => p.squares)).size).toBe(12);
        for (const { squares, verse, ref } of puzzles) {
            expect(squares).toMatch(/^[0-9]{81}$/);
            expect(verse.length).toBeGreaterThan(20);
            expect(ref).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
        }
    });

    test('each has exactly one answer, counted another way', async ({ page }) => {
        for (const { squares, ref } of await page.evaluate(() => PUZZLES)) expect(countAnswers(squares), ref).toBe(1);
    });

    test('the grades are what they say', async ({ page }) => {
        const needs = await page.evaluate(() => PUZZLES.map(({ squares }) => {
            const board = readSquares(squares);
            const kinds = new Set();
            while (board.includes(0)) {
                const { square, value, steps } = findNumber(board);
                board[square] = value;
                for (const { kind } of steps) kinds.add(kind);
            }
            return [...kinds].sort().join();
        }));
        expect(needs.slice(0, 4)).toEqual(['', '', '', '']);
        expect(needs.slice(4, 8)).toEqual(Array(4).fill('locked'));
        for (const need of needs.slice(8)) expect(need).toContain('set');
    });

    test('hints alone finish every puzzle without a wrong number, and pay nothing', async ({ page }) => {
        const results = await page.evaluate(() => PUZZLES.map((_, n) => {
            startLevel(n + 1);
            while (state === 'playing') {
                const found = giveHint();
                if (!found || found.kind === 'wrong' || answer[found.square] !== found.value) return found;
            }
            return [state, earned.total];
        }));
        expect(results).toEqual(Array(12).fill(['solved', 0]));
    });

    test('every new game is laid out afresh, with still one answer', async ({ page }) => {
        const layouts = await page.evaluate(() => Array.from({ length: 6 }, () => { startLevel(12); return givens.join(''); }));
        expect(new Set(layouts).size).toBe(6);
        for (const squares of layouts) {
            expect([...squares].filter((v) => v !== '0')).toHaveLength(25);
            expect(countAnswers(squares)).toBe(1);
        }
    });

    test('a puzzle that needs a guess, or has two answers, is not solved by reasoning', async ({ page }) => {
        expect(await page.evaluate(() => [
            solveBoard(Array(81).fill(0)),
            solveBoard([5, 5, ...Array(79).fill(0)]),
        ])).toEqual([null, null]);
    });
});

test.describe('hints', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });
    const say = (page, found) => page.evaluate((f) => hintText({ square: 40, value: 6, steps: [], ...f }), found);

    test('set a number for good and say why', async ({ page }) => {
        await page.locator('#btn-hint').click();
        await expect(page.locator('#status')).toHaveText(/^Row \d, column \d is \d: it is the only place left for \d in /);
        expect(await page.evaluate(() => [numbers[selected] === answer[selected], writeNumber(selected, 1), erase(selected), undo()])).toEqual([true, false, false, false]);
    });

    test('name the group that has one place left', async ({ page }) => {
        expect(await say(page, { group: 4 })).toBe('Row 5, column 5 is 6: it is the only place left for 6 in row 5.');
        expect(await say(page, { group: 13 })).toContain('for 6 in column 5.');
        expect(await say(page, { group: 18 })).toContain('for 6 in the top left box.');
        expect(await say(page, { group: 22 })).toContain('for 6 in the centre box.');
    });

    test('name what the reason rests on', async ({ page }) => {
        expect(await say(page, {})).toBe('Row 5, column 5 is 6: every other number is in its row, column or box.');
        const locked = { kind: 'locked', value: 3, from: 18, to: 1 };
        const set = { kind: 'set', group: 9, values: [2, 7], squares: [0, 9] };
        expect(await say(page, { steps: [locked] })).toBe('In the top left box, 3 can only go in row 2. So row 5, column 5 is 6: no other number is left for it.');
        expect(await say(page, { group: 4, steps: [set] })).toBe('In column 1, two squares share 2 and 7. So row 5, column 5 is 6: it is the only place left for 6 in row 5.');
        const three = { kind: 'set', group: 9, values: [2, 7, 8], squares: [0, 9, 18] };
        expect(await say(page, { steps: [locked, set, three] })).toMatch(/^In the top left box, 3 .* 2 and 7\. So/);
    });

    test('take away what is wrong first, and only that', async ({ page }) => {
        const found = await page.evaluate(() => {
            const [a, b, c] = numbers.flatMap((v, i) => (v ? [] : [i]));
            writeNumber(a, answer[a]);
            writeNumber(b, (answer[b] % 9) + 1);
            writeNumber(c, (answer[c] % 9) + 1);
            document.getElementById('btn-hint').click();
            return [numbers[a] === answer[a], numbers[b], numbers[c], hints, undos.length];
        });
        expect(found).toEqual([true, 0, 0, 1, 0]);
        await expect(page.locator('#status')).toHaveText('2 numbers were not right, and have been rubbed out.');
    });

    test('the reason goes at the next move', async ({ page }) => {
        await page.locator('#btn-hint').click();
        await page.evaluate(() => select(numbers.indexOf(0)));
        await expect(page.locator('#status')).toContainText('only place left');
        await page.keyboard.press('Shift+Digit1');
        await expect(page.locator('#status')).not.toContainText('only place left');
    });
});

test.describe('the clock', () => {
    test('runs while a puzzle is played, and stops on the menu and when the page is hidden', async ({ page }) => {
        await page.clock.install();
        await open(page);
        await page.clock.runFor(3000);
        await start(page);
        await expect(page.locator('#time')).toHaveText('0:00');
        await page.clock.runFor(65000);
        await expect(page.locator('#time')).toHaveText('1:05');
        await page.keyboard.press('Escape');
        await page.clock.runFor(5000);
        await page.locator('#btn-start').click();
        await expect(page.locator('#time')).toHaveText('1:05');
        await page.evaluate(() => Object.defineProperty(document, 'hidden', { value: true, configurable: true }));
        await page.clock.runFor(5000);
        await expect(page.locator('#time')).toHaveText('1:05');
    });

    test('is kept when the page is closed without a move', async ({ page }) => {
        await page.clock.install();
        await open(page);
        await start(page);
        await page.clock.runFor(7000);
        await page.reload();
        await page.locator('#btn-start').click();
        await expect(page.locator('#time')).toHaveText('0:07');
    });
});

test.describe('scoring', () => {
    const finish = (page, n, setup) => page.evaluate(([l, s]) => {
        startLevel(l);
        ({ elapsed, hints } = { elapsed, hints, ...s });
        for (let k = 0; k < (s.vain || 0); k++) { const i = numbers.indexOf(0); writeNumber(i, 1); erase(i); }
        for (const [i, v] of answer.entries()) writeNumber(i, v);
        return earned.total;
    }, [n, setup]);

    test('pays by grade, and half as much again for speed', async ({ page }) => {
        await open(page);
        expect(await finish(page, 1, { elapsed: 0 })).toBe(1500);
        expect(await finish(page, 1, { elapsed: 600 })).toBe(1250);
        expect(await finish(page, 1, { elapsed: 1200 })).toBe(1000);
        expect(await finish(page, 5, { elapsed: 90000 })).toBe(2000);
        expect(await finish(page, 12, { elapsed: 1800 })).toBe(3750);
    });

    test('takes 10 for a number too many and a tenth of the grade for a hint', async ({ page }) => {
        await open(page);
        expect(await finish(page, 1, { elapsed: 1200, vain: 3 })).toBe(970);
        expect(await finish(page, 9, { elapsed: 3600, hints: 2 })).toBe(2400);
        expect(await finish(page, 1, { elapsed: 1200, hints: 50 })).toBe(0);
    });

    test('the card gives the time, the score, the verse and the next puzzle', async ({ page }) => {
        await open(page);
        await start(page, 4);
        await page.evaluate(() => { elapsed = 1200; });
        await solve(page);
        await expect(page.locator('#overlay-title')).toHaveText('Solved!');
        await expect(page.locator('#overlay-score')).toHaveText('1000 points in 20:00');
        await expect(page.locator('#overlay-sub')).toContainText('Proverbs 24:3');
        await expect(page.locator('#btn-start')).toHaveText('On to Medium 1');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('Medium 1');
    });

    test('after the last puzzle comes a new one of the same', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await solve(page);
        await expect(page.locator('#btn-start')).toHaveText('Hard 4 again');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('Hard 4');
        await expect(page.locator('#left')).toHaveText('56');
    });

    test('the finished board is seen before the card can be pressed', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        const look = (what) => page.evaluate((p) => getComputedStyle(overlay)[p], what);
        expect([await look('opacity'), await look('pointerEvents')]).toEqual(['0', 'none']);
        await expect.poll(() => look('opacity')).toBe('1');
        expect(await look('pointerEvents')).toBe('auto');
    });
});

test.describe('saving', () => {
    const snapshot = (page) => page.evaluate(() => ({ level, givens, numbers, notes, written, hints, fixed: [...fixed] }));

    test('a puzzle is saved after every move and goes on after a reload', async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            startLevel(6);
            giveHint();
            const free = numbers.indexOf(0);
            writeNumber(free, answer[free]);
            toggleNote(numbers.indexOf(0), 3);
        });
        const before = await snapshot(page);
        await page.reload();
        await expect(page.locator('#pick')).toContainText('Medium 2');
        await page.locator('#btn-start').click();
        expect(await snapshot(page)).toEqual(before);
    });

    test('each puzzle keeps its own place', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await solve(page, 5);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Easy 2' }).click();
        await expect(page.locator('#btn-start')).toHaveText('Start');
        await expect(page.locator('#btn-new')).toBeHidden();
        await page.locator('#btn-start').click();
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Easy 1, begun' }).click();
        await page.locator('#btn-start').click();
        await expect(page.locator('#left')).toHaveText('5');
    });

    test('New game asks again before it leaves the saved one for another', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page, 5);
        await page.keyboard.press('Escape');
        const again = page.locator('#btn-new');
        await again.click();
        await expect(again).toHaveText('Lose this one?');
        await page.getByRole('button', { name: 'Easy 1, begun' }).click(); // thinks better of it
        await expect(again).toHaveText('New game');
        expect(await page.evaluate(() => Object.keys(loadGames()))).toEqual(['1']);
        await again.click();
        await again.click();
        await expect(page.locator('#left')).toHaveText('39');
        expect(await page.evaluate(() => [written, hints, elapsed])).toEqual([0, 0, 0]);
    });

    test('a solved puzzle is marked, keeps its best, and is not paid for twice', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.reload();
        await expect(page.getByRole('button', { name: 'Easy 1, solved' })).toBeVisible();
        await page.getByRole('button', { name: 'Easy 1, solved' }).click();
        await expect(page.locator('#pick')).toContainText('best 1500');
        await expect(page.locator('#btn-start')).toHaveText('Start');
        await start(page);
        await page.evaluate(() => giveHint());
        await solve(page);
        expect(await page.evaluate(() => loadBests()[0])).toBe(1500);
    });

    test('a save that could not have happened is refused or mended', async ({ page }) => {
        await open(page);
        const givens = await page.evaluate(() => PUZZLES[0].squares);
        const save = (extra) => ({ 'sudoku-level': 1, 'sudoku-games': { 1: { givens, numbers: givens, notes: [], fixed: [], written: 0, hints: 0, elapsed: 5, ...extra } } });
        const go = async (saved) => {
            await open(page, saved);
            await page.locator('#btn-start').click();
            return page.evaluate(() => ({ state, elapsed, left: leftCount(), first: numbers.slice(0, 4), notes: notes[3], fixed: [...fixed], written, hints }));
        };
        const fresh = { state: 'playing', elapsed: 0, left: 39, written: 0 };
        for (const bad of [{ 'sudoku-games': 'not json' }, { 'sudoku-games': '[1]' }, save({ givens: '12' }), save({ givens: 7 }), save({ givens: '0'.repeat(81) }), save({ givens: `55${givens.slice(2)}` })]) {
            expect(await go(bad), JSON.stringify(bad)).toMatchObject(fresh);
        }
        // Square 0 says 9 for a given one, 3 is no number, and the notes and hints make no sense.
        expect(await go(save({ numbers: `61x${givens.slice(3)}`, notes: [2, 2, 2, 1], fixed: [0, 1, 99], written: -3, hints: 'x', elapsed: 1.5 })))
            .toEqual({ state: 'playing', elapsed: 0, left: 38, first: [6, 9, 5, 0], notes: 0, fixed: [0], written: 0, hints: 1 });
        const full = await page.evaluate(() => answer.join(''));
        expect(await go(save({ numbers: full }))).toMatchObject({ state: 'playing', left: 39 });
    });
});

test.describe('high scores', () => {
    // Finishes a puzzle and says that it paid this much.
    const finish = async (page, points) => {
        await start(page);
        await page.evaluate((s) => { earned = { total: s }; elapsed = 754; state = 'solved'; showScreen('solved'); }, points);
    };

    test('a top five score is signed, kept and shown from the menu', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { elapsed = 1200; });
        await solve(page);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await expect.poll(() => page.evaluate(() => getComputedStyle(overlay).pointerEvents)).toBe('auto');
        await page.keyboard.press('Enter');
        const cells = ['1', 'Ruth', '1000', 'Easy 1', '20:00'];
        await expect(page.locator('#scores tbody tr.mine td')).toHaveText(cells);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#scores tbody td')).toHaveText(cells);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Sudoku');
    });

    test('only five are kept, and equals go behind', async ({ page }) => {
        await open(page, { 'sudoku-scores': top(5) });
        await finish(page, 300);
        await page.locator('#name-input').fill('New');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td:nth-child(2)')).toHaveText(['P1', 'P2', 'P3', 'New', 'P4']);
    });

    test('a score below the five, or of nothing, is not asked for a name', async ({ page }) => {
        await open(page, { 'sudoku-scores': top(5) });
        await finish(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await open(page, { 'sudoku-scores': '' });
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
        await open(page, { 'sudoku-name': 'Naomi' });
        await finish(page, 900);
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Naomi', score: 900, level: 1, time: 754 }]);
        await finish(page, 800);
        await page.reload();
        expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([900, 800]);
    });

    test('damaged lists are read as far as they make sense', async ({ page }) => {
        const good = { name: 'C', score: 7, level: 2, time: 9 };
        await open(page, { 'sudoku-scores': [null, { ...good, score: '9' }, { ...good, level: 99 }, { ...good, time: -1 }, good], 'sudoku-bests': { a: 1 }, 'sudoku-level': 40 });
        expect(await page.evaluate(() => [loadScores(), pick, loadBests()])).toEqual([[good], 1, Array(12).fill(null)]);
    });

    test('the game works when the browser refuses storage', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } }));
        await open(page);
        await finish(page, 400);
        await page.evaluate(() => signScore('Boaz'));
        expect(await page.evaluate(() => loadScores().map((s) => s.name))).toEqual(['Boaz']);
        expect(errors).toEqual([]);
    });
});
