// The twelve scrolls, the word bank, and the rules that make a grid a crossword.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.describe("Scribe's Crossword scrolls", () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each with a name and verse of its own, and they never get easier', async ({ page }) => {
        const scrolls = await page.evaluate(() => SCROLLS);
        expect(scrolls).toHaveLength(12);
        for (const key of ['name', 'ref', 'verse']) expect(new Set(scrolls.map((s) => s[key])).size, key).toBe(12);
        for (const s of scrolls) expect(s.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
        for (let i = 1; i < 12; i++) {
            expect(scrolls[i].size).toBeGreaterThanOrEqual(scrolls[i - 1].size);
            expect(scrolls[i].words).toBeGreaterThan(scrolls[i - 1].words);
        }
        // The three sizes the game has always had.
        expect([...new Set(scrolls.map((s) => s.size))]).toEqual([9, 11, 13]);
    });

    test('every scroll built obeys the crossword rules', async ({ page }) => {
        test.setTimeout(60_000);
        const problems = await page.evaluate(() => {
            const bad = [];
            const clues = new Map(WORD_BANK);
            for (let n = 1; n <= SCROLLS.length; n++) {
                for (let seed = 1; seed <= 12; seed++) {
                    const { size, rows, cols, grid, entries } = { size: SCROLLS[n - 1].size, ...buildPuzzle(n, seed) };
                    const say = (what) => bad.push(`scroll ${n} seed ${seed}: ${what}`);
                    const filled = (r, c) => Boolean(grid[r] && grid[r][c]);
                    if (rows !== size || cols !== size || grid.length !== size) say('wrong size');
                    if (entries.length !== SCROLLS[n - 1].words) say(`${entries.length} words`);
                    if (new Set(entries.map((e) => e.answer)).size !== entries.length) say('a word comes twice');

                    const inWords = new Set();
                    for (const e of entries) {
                        if (clues.get(e.answer) !== e.clue) say(`${e.answer} has the wrong clue`);
                        if (e.cells.map(({ r, c }) => grid[r][c]).join('') !== e.answer) say(`${e.answer} is not on the grid`);
                        for (const { r, c } of e.cells) inWords.add(`${r},${c}`);
                    }
                    // Every run of two or more letters must be a word with a clue, and the other way about.
                    const runs = [];
                    for (let r = 0; r < size; r++) {
                        for (let c = 0; c < size; c++) {
                            if (!filled(r, c)) continue;
                            if (!inWords.has(`${r},${c}`)) say(`a stray letter at ${r},${c}`);
                            for (const [dir, dr, dc] of [['across', 0, 1], ['down', 1, 0]]) {
                                if (filled(r - dr, c - dc) || !filled(r + dr, c + dc)) continue;
                                let len = 0;
                                while (filled(r + dr * len, c + dc * len)) len++;
                                runs.push(`${dir} ${r},${c} ${len}`);
                            }
                        }
                    }
                    const words = entries.map((e) => `${e.dir} ${e.r},${e.c} ${e.len}`);
                    if (runs.sort().join() !== words.sort().join()) say('runs and words differ');

                    // All in one piece.
                    const todo = [[entries[0].r, entries[0].c]];
                    const seen = new Set([todo[0].join()]);
                    while (todo.length) {
                        const [r, c] = todo.pop();
                        for (const next of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
                            if (!filled(...next) || seen.has(next.join())) continue;
                            seen.add(next.join());
                            todo.push(next);
                        }
                    }
                    if (seen.size !== inWords.size) say('in pieces');

                    // Numbered in reading order, one number to a cell.
                    const starts = [...new Set(entries.map((e) => e.r * size + e.c))].sort((a, b) => a - b);
                    for (const e of entries) if (starts.indexOf(e.r * size + e.c) + 1 !== e.num) say(`${e.answer} is number ${e.num}`);
                }
            }
            return bad;
        });
        expect(problems).toEqual([]);
    });

    test('the same seed always builds the same scroll, and another seed another', async ({ page }) => {
        const [a, b, c] = await page.evaluate(() => [[7, 42], [7, 42], [7, 43]].map(([n, seed]) => JSON.stringify(buildPuzzle(n, seed).entries)));
        expect(a).toBe(b);
        expect(a).not.toBe(c);
    });

    test('words to be avoided are left for last', async ({ page }) => {
        const shared = await page.evaluate(() => {
            let count = 0;
            for (let seed = 1; seed <= 10; seed++) {
                const first = buildPuzzle(3, seed).entries.map((e) => e.answer);
                count += buildPuzzle(3, seed, first).entries.filter((e) => first.includes(e.answer)).length;
            }
            return count;
        });
        expect(shared).toBe(0);
    });

    test('no scroll takes long to build, whatever came before it', async ({ page }) => {
        const slowest = await page.evaluate(() => {
            let worst = 0;
            const avoid = WORD_BANK.slice(0, 120).map(([answer]) => answer);
            for (let seed = 1; seed <= 20; seed++) {
                const from = performance.now();
                buildPuzzle(12, seed, avoid);
                worst = Math.max(worst, performance.now() - from);
            }
            return worst;
        });
        expect(slowest).toBeLessThan(400);
    });

    test('the word bank is sound: letters only, no word twice, and no clue that gives its answer away', async ({ page }) => {
        const bank = await page.evaluate(() => WORD_BANK);
        expect(bank.length).toBeGreaterThanOrEqual(220);
        expect(new Set(bank.map(([a]) => a)).size).toBe(bank.length);
        expect(new Set(bank.map(([, c]) => c)).size).toBe(bank.length);
        for (const [answer, text] of bank) {
            expect(answer).toMatch(/^[A-Z]{3,9}$/);
            expect(text.length, answer).toBeGreaterThan(7);
            expect(text.length, `${answer} must fit the line above the keys`).toBeLessThanOrEqual(56);
            expect(text.toUpperCase().match(/[A-Z]+/g), answer).not.toContain(answer);
        }
    });
});
