// The twelve boards, and the hints.
const { test, expect } = require('@playwright/test');
const { open, start, useBoard, countAnswers } = require('./helpers');

test.describe('the boards', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each growing, with a name and a verse', async ({ page }) => {
        const boards = await page.evaluate(() => BOARDS);
        expect(boards).toHaveLength(12);
        expect(new Set(boards.map((b) => b.name)).size).toBe(12);
        let size = 4;
        for (const { name, verse, ref, rows } of boards) {
            expect(rows.length, name).toBeGreaterThanOrEqual(size);
            size = rows.length;
            for (const row of rows) expect(row, name).toMatch(new RegExp(`^[a-z]{${size}}$`));
            expect(verse.length, name).toBeGreaterThan(20);
            expect(ref, name).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
        }
        expect(size).toBe(6);
    });

    test('every cage is in one piece, with one clue that suits it', async ({ page }) => {
        for (const { name, rows, clues } of await page.evaluate(() => BOARDS)) {
            const n = rows.length;
            const letters = rows.join('');
            const marked = clues.split(' ').map((clue) => clue[0]);
            expect(marked.slice().sort(), name).toEqual([...new Set(letters)].sort());
            for (const clue of clues.split(' ')) {
                expect(clue, name).toMatch(/^[a-z][1-9]\d{0,2}[-+x/]?$/);
                const squares = [...letters].flatMap((ch, i) => (ch === clue[0] ? [i] : []));
                const many = { '-': [2, 2], '/': [2, 2], '+': [2, 4], x: [2, 4] }[clue.at(-1)] || [1, 1];
                expect(squares.length, `${name} ${clue}`).toBeGreaterThanOrEqual(many[0]);
                expect(squares.length, `${name} ${clue}`).toBeLessThanOrEqual(many[1]);
                const joined = [squares[0]];
                for (const i of joined) {
                    for (const j of squares) {
                        const near = Math.abs(i % n - j % n) + Math.abs(Math.floor(i / n) - Math.floor(j / n)) === 1;
                        if (near && !joined.includes(j)) joined.push(j);
                    }
                }
                expect(joined.length, `${name} ${clue} is joined up`).toBe(squares.length);
            }
        }
    });

    test('each has exactly one answer, counted another way', async ({ page }) => {
        for (const b of await page.evaluate(() => BOARDS)) expect(countAnswers(b), b.name).toBe(1);
    });

    test('the first is the puzzle the game has always had', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => answer.join(''))).toBe('2413134242313124');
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

    test('names the numbers a cage rules out', async ({ page }) => {
        await useBoard(page, { rows: ['aab', 'cbb', 'cdd'], clues: 'a3+ b9x c1- d2/' });
        await page.locator('#btn-hint').click();
        // 9× over these three squares can only be 3, 3 and 1, with the 1 in the corner.
        expect(await page.evaluate(() => [selected, numbers[2], fixed.has(2)])).toEqual([2, 3, true]);
        await expect(page.locator('#status')).toHaveText('Row 1, column 3 is 3: its cage, 9×, rules out 1 and 2.');
    });

    test('names the line that has one place left', async ({ page }) => {
        await start(page);
        const say = (line) => page.evaluate((l) => hintText({ square: 13, value: 4, line: l, cage: [], other: [] }), line);
        expect(await say(3)).toBe('Row 4, column 2 is 4: it is the only place left for 4 in row 4.');
        expect(await say(5)).toContain('for 4 in column 2.');
        const longer = (f) => page.evaluate((more) => hintText({ square: 13, value: 4, ...more }), f);
        expect(await longer({ line: 5, cage: [1, 5], other: [9] })).toBe('Row 4, column 2 is 4, as no other square of column 2 can be: cages rule out rows 1 and 2, and row 3 would go wrong later.');
        expect(await longer({ line: 3, cage: [], other: [12] })).toBe('Row 4, column 2 is 4, as no other square of row 4 can be: column 1 would go wrong later.');
    });

    test('gives each kind of reason in words', async ({ page }) => {
        await start(page);
        const say = (seen, cage, other) => page.evaluate((f) => hintText({ square: 0, value: 4, ...f }), { seen, cage, other });
        expect(await say([1, 2], [5], [3])).toBe('Row 1, column 1 is 4: 1 and 2 are in its row or column, its cage, 2÷, rules out 5, and 3 would go wrong later.');
        expect(await say([1], [2, 3], [])).toBe('Row 1, column 1 is 4: 1 is in its row or column, and its cage, 2÷, rules out 2 and 3.');
    });

    test('a square with its number printed on it says so', async ({ page }) => {
        await useBoard(page, { rows: ['ab', 'cc'], clues: 'a1 b2 c3+' });
        await page.locator('#btn-hint').click();
        await expect(page.locator('#status')).toHaveText('Row 1, column 1 is 1: its clue says so.');
    });

    test('takes away what is wrong first, and only that', async ({ page }) => {
        await start(page);
        const found = await page.evaluate(() => {
            writeNumber(0, answer[0]);
            writeNumber(1, (answer[1] % 4) + 1);
            writeNumber(2, (answer[2] % 4) + 1);
            document.getElementById('btn-hint').click();
            return [numbers[0] === answer[0], numbers[1], numbers[2], hints, undos.length];
        });
        expect(found).toEqual([true, 0, 0, 1, 0]);
        await expect(page.locator('#status')).toHaveText('2 numbers were not right, and have been rubbed out.');
        expect(await page.evaluate(() => selected)).toBe(1);
    });

    test('says which number was wrong when there is one', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { writeNumber(6, (answer[6] % 4) + 1); });
        await page.keyboard.press('h');
        await expect(page.locator('#status')).toHaveText('Row 2, column 3 was not right, and has been rubbed out.');
        expect(await page.evaluate(() => selected)).toBe(6);
        await expect(page.locator('#live')).toContainText('Row 2, column 3: empty');
    });

    test('a hinted number cannot be changed', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => { const { square } = giveHint(); return [writeNumber(square, 1), erase(square), undo()]; })).toEqual([false, false, false]);
    });

    test('the reason goes when another square is chosen, or the board changes', async ({ page }) => {
        await start(page);
        await page.locator('#btn-hint').click();
        await expect(page.locator('#status')).toContainText(/^Row/);
        await page.evaluate(() => select(selected));
        await expect(page.locator('#status')).toContainText(/^Row/);
        await page.evaluate(() => select(numbers.indexOf(0)));
        await expect(page.locator('#status')).toContainText('means that');
        // A hint that rubs a number out leaves its square chosen and free to write on.
        await page.evaluate(() => { const i = numbers.indexOf(0); writeNumber(i, (answer[i] % 4) + 1); });
        await page.locator('#btn-hint').click();
        await expect(page.locator('#status')).toContainText(/^Row/);
        await page.keyboard.press('n');
        await page.keyboard.press('1');
        await expect(page.locator('#status')).not.toContainText(/^Row/);
    });

    test('"the only place left" is said only when it can be seen', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const untrue = [];
            for (let n = 1; n <= 12; n++) {
                startJourney(n);
                for (;;) {
                    const before = numbers.slice();
                    const found = giveHint();
                    if (state !== 'playing') break;
                    if (found.line === undefined) continue;
                    const open = map.lines[found.line].filter((i) => i !== found.square && !before[i]
                        && !map.peers[i].some((j) => before[j] === found.value));
                    const told = [...found.cage, ...found.other];
                    if (open.sort().join() !== told.sort().join()) untrue.push([n, found, open]);
                    if (open.length > 0 === hintText(found).includes('only place left')) untrue.push(hintText(found));
                }
            }
            return untrue;
        });
        expect(bad).toEqual([]);
    });

    test('the board keeps its size however long the reason is', async ({ page }) => {
        for (const [width, height] of [[320, 500], [375, 560], [390, 664], [430, 600], [568, 320], [600, 480], [640, 360], [1100, 760]]) {
            await page.setViewportSize({ width, height });
            const sizes = await page.evaluate(() => {
                const seen = new Set();
                for (const n of [7, 12]) { // the longest hints for each layout of the number pad
                    startJourney(n);
                    while (leftCount() > 1) {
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
