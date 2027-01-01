// The twelve boards, and the hints.
const { test, expect } = require('@playwright/test');
const { open, start, useBoard, countAnswers } = require('./helpers');

test.describe('the boards', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each with a name, a verse and a black edge', async ({ page }) => {
        const boards = await page.evaluate(() => BOARDS);
        expect(boards).toHaveLength(12);
        expect(new Set(boards.map((b) => b.name)).size).toBe(12);
        for (const { name, verse, ref, rows } of boards) {
            expect(rows.length, name).toBeGreaterThanOrEqual(5);
            expect(rows.length, name).toBeLessThanOrEqual(8); // or the squares are too small for a finger
            expect(rows[0], name).toMatch(/^#+$/);
            for (const row of rows) expect(row, name).toMatch(new RegExp(`^#[#1-9]{${rows.length - 1}}$`));
            expect(verse.length, name).toBeGreaterThan(20);
            expect(ref, name).toMatch(/^[1-3]? ?[A-Z][A-Za-z ]+ \d+:\d+$/);
        }
    });

    test('the first three are the puzzles the game has always had', async ({ page }) => {
        expect(await page.evaluate(() => BOARDS.slice(0, 3).map((b) => [b.name, b.rows.join(' ')]))).toEqual([
            ['Warm-up', '##### #49## #132# #289# ##57#'],
            ['Crossroads', '###### ##735# #73125 #98#41 ##9173 ###89#'],
            ['Lattice', '####### #93#35# #653241 ##68#65 #91#82# #628314 ##76#32'],
        ]);
    });

    test('every run has two squares or more, and no number twice', async ({ page }) => {
        for (const { name, rows } of await page.evaluate(() => BOARDS)) {
            const columns = rows.map((_, c) => rows.map((row) => row[c]).join(''));
            for (const run of [...rows, ...columns].join('#').split('#').filter(Boolean)) {
                expect(run.length, `${name} ${run}`).toBeGreaterThan(1);
                expect(new Set(run).size, `${name} ${run}`).toBe(run.length);
            }
        }
    });

    test('each has exactly one answer, counted another way', async ({ page }) => {
        for (const { name, rows } of await page.evaluate(() => BOARDS)) expect(countAnswers(rows), name).toBe(1);
        expect(countAnswers(['###', '#12', '#21'])).toBe(2); // and the counter can tell
    });

    test('the sums printed are those of the squares after them', async ({ page }) => {
        const runs = await page.evaluate(() => readBoard(BOARDS[0]).map.runs.map(({ at, down, squares, sum }) => [at, down, squares, sum]));
        expect(runs).toEqual([
            [1, true, [6, 11, 16], 7], [2, true, [7, 12, 17, 22], 25], [3, true, [13, 18, 23], 18],
            [5, false, [6, 7], 13], [10, false, [11, 12, 13], 6], [15, false, [16, 17, 18], 19], [21, false, [22, 23], 12],
        ]);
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

    test('a hint comes quickly', async ({ page }) => {
        expect(await page.evaluate(() => {
            startJourney(12);
            const from = performance.now();
            giveHint();
            return performance.now() - from;
        })).toBeLessThan(500);
    });
});

test.describe('hints', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    /** Every way of filling a run, tried one by one: what each square can hold. */
    const tryAll = (can, sum) => {
        const held = can.map(() => new Set());
        const fill = (values) => {
            if (values.length === can.length) {
                if (values.reduce((a, b) => a + b) === sum) values.forEach((v, k) => held[k].add(v));
                return;
            }
            for (const v of can[values.length]) if (!values.includes(v)) fill([...values, v]);
        };
        fill([]);
        return held.map((set) => [...set].sort());
    };

    test('what a run leaves is what trying every way leaves', async ({ page }) => {
        const all = [1, 2, 3, 4, 5, 6, 7, 8, 9];
        const cases = [
            [[all, all], 3], [[all, all], 17], [[all, all], 10], [[all, all], 18], [[all, all, all], 24], [[all, all, all, all], 12],
            [[[9], all, all], 23], [[[1, 2], [1, 2], all], 8], [[[5], [5], all], 12], [[all, [2, 4, 6], [6, 8], [1, 9]], 21], [[all, all, all, all, all], 34],
        ];
        for (const [can, sum] of cases) {
            const got = await page.evaluate(([c, s]) => waysIn({ squares: c.map((_, i) => i), sum: s }, c.map((list) => list.reduce((bits, v) => bits | bit(v), 0))).map(listBits), [can, sum]);
            expect(got, `${JSON.stringify(can)} make ${sum}`).toEqual(tryAll(can, sum));
        }
    });

    test('says what the two runs leave', async ({ page }) => {
        await useBoard(page, ['###', '#12', '#31']);
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => [selected, numbers[4], fixed.has(4)])).toEqual([4, 1, true]);
        await expect(page.locator('#status')).toHaveText('Row 2, column 2 is 1: 3 across leaves 1 or 2; 4 down leaves 1 or 3.');
        await page.keyboard.press('h');
        await expect(page.locator('#status')).toHaveText('Row 2, column 3 is 2: 3 across leaves nothing else.');
    });

    test('says when it had to look further', async ({ page }) => {
        await start(page);
        const say = (found) => page.evaluate((f) => {
            const bits = (list) => list.reduce((b, v) => b | bit(v), 0);
            return hintText({ square: 7, value: 9, across: bits(f[0]), down: bits(f[1]), other: bits(f[2]) });
        }, found);
        expect(await say([[4, 5, 6, 7, 8, 9], [1, 8, 9], [8]])).toBe('Row 2, column 3 is 9: 13 across leaves 4 to 9; 25 down leaves 1, 8 or 9; 8 would go wrong further on.');
        // A run that leaves everything is not worth a word.
        expect(await say([[1, 2, 3, 4, 5, 6, 7, 8, 9], [8, 9], [8]])).toBe('Row 2, column 3 is 9: 25 down leaves 8 or 9; 8 would go wrong further on.');
    });

    test('what a hint says is true, all the way through every board', async ({ page }) => {
        const untrue = await page.evaluate(() => {
            const bad = [];
            for (let n = 1; n <= 12; n++) {
                startJourney(n);
                for (;;) {
                    const { square, value, across, down, other } = findNumber(map, numbers);
                    const rest = across & down & ~bit(value);
                    if (rest !== other || !(across & down & bit(value))) bad.push([n, square]);
                    giveHint();
                    if (state !== 'playing') break;
                }
            }
            return bad;
        });
        expect(untrue).toEqual([]);
    });

    test('takes away what is wrong first, and only that', async ({ page }) => {
        await start(page);
        const found = await page.evaluate(() => {
            writeNumber(6, 4);
            writeNumber(7, 8);
            writeNumber(11, 2);
            document.getElementById('btn-hint').click();
            return [numbers[6], numbers[7], numbers[11], hints, undos.length, selected];
        });
        expect(found).toEqual([4, 0, 0, 1, 0, 7]);
        await expect(page.locator('#status')).toHaveText('2 numbers were not right, and have been rubbed out.');
    });

    test('says which number was wrong when there is one', async ({ page }) => {
        await start(page);
        await page.evaluate(() => writeNumber(12, 1));
        await page.keyboard.press('h');
        await expect(page.locator('#status')).toHaveText('Row 3, column 3 was not right, and has been rubbed out.');
        await expect(page.locator('#live')).toContainText('Row 3, column 3: empty');
    });

    test('a hinted number cannot be changed', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => { const { square } = giveHint(); return [writeNumber(square, 1), erase(square), undo()]; })).toEqual([false, false, false]);
    });

    test('the reason goes when another square is chosen, or the board changes', async ({ page }) => {
        await start(page);
        const status = page.locator('#status');
        await page.locator('#btn-hint').click();
        await expect(status).toContainText(/^Row/);
        await page.evaluate(() => select(selected));
        await expect(status).toContainText(/^Row/);
        await page.evaluate(() => select(map.squares.find((i) => !numbers[i])));
        await expect(status).toContainText('across in');
        await page.evaluate(() => { const i = selected; writeNumber(i, (answer[i] % 9) + 1); });
        await page.locator('#btn-hint').click();
        await expect(status).toContainText(/^Row/);
        await page.keyboard.press('n');
        await page.keyboard.press('1');
        await expect(status).not.toContainText(/^Row/);
    });

    test('the board keeps its size however long the reason is', async ({ page }) => {
        for (const [width, height] of [[320, 500], [375, 560], [390, 664], [430, 600], [568, 320], [600, 480], [640, 360], [1100, 760]]) {
            await page.setViewportSize({ width, height });
            const sizes = await page.evaluate(() => {
                const seen = new Set();
                for (const n of [3, 9, 11, 12]) {
                    startJourney(n);
                    while (emptyIn(map.squares) > 1) {
                        hint();
                        const { scrollHeight, clientHeight } = document.documentElement;
                        seen.add(`${canvas.clientWidth}${scrollHeight > clientHeight ? ', scrolls' : ''}`);
                    }
                }
                return [...seen];
            });
            expect(sizes, `${width}×${height}`).toEqual([expect.stringMatching(/^\d+$/)]);
        }
    });
});
