// The rules of the puzzle, the solver, the reasoning and the generator, on their own.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.describe('Feast of Booths rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('neighbour helpers', () => {
        test('neighbours4 gives four cells in the middle of the board', async ({ page }) => {
            expect(await page.evaluate(() => neighbours4(3, 3, 8).length)).toBe(4);
        });

        test('neighbours4 clips at a corner', async ({ page }) => {
            expect(await page.evaluate(() => neighbours4(0, 0, 8).length)).toBe(2);
        });

        test('neighbours8 gives eight cells in the middle of the board', async ({ page }) => {
            expect(await page.evaluate(() => neighbours8(3, 3, 8).length)).toBe(8);
        });

        test('neighbours8 clips at a corner', async ({ page }) => {
            expect(await page.evaluate(() => neighbours8(0, 0, 8).length)).toBe(3);
        });
    });

    // -----------------------------------------------------------------------
    // Pure rule functions
    // -----------------------------------------------------------------------
    test.describe('boothCounts', () => {
        test('counts booths per row and per column', async ({ page }) => {
            const counts = await page.evaluate(() => boothCounts([
                [1, 0, 0],
                [0, 0, 1],
                [1, 0, 1],
            ]));
            expect(counts.rows).toEqual([1, 1, 2]);
            expect(counts.cols).toEqual([2, 0, 2]);
        });

        test('sand marks are not counted as booths', async ({ page }) => {
            const counts = await page.evaluate(() => boothCounts([
                [SAND, SAND],
                [SAND, BOOTH],
            ]));
            expect(counts.rows).toEqual([0, 1]);
        });
    });

    test.describe('touchingBooths', () => {
        test('flags two booths side by side', async ({ page }) => {
            const bad = await page.evaluate(() => [...touchingBooths([[1, 1], [0, 0]])].sort());
            expect(bad).toEqual(['0,0', '0,1']);
        });

        test('flags two booths that touch only at a corner', async ({ page }) => {
            const bad = await page.evaluate(() => [...touchingBooths([[1, 0], [0, 1]])].sort());
            expect(bad).toEqual(['0,0', '1,1']);
        });

        test('a lone booth is never flagged', async ({ page }) => {
            const bad = await page.evaluate(() => touchingBooths([[1, 0], [0, 0]]).size);
            expect(bad).toBe(0);
        });

        test('booths a clear cell apart are not flagged', async ({ page }) => {
            const bad = await page.evaluate(() => touchingBooths([
                [1, 0, 1],
                [0, 0, 0],
                [1, 0, 1],
            ]).size);
            expect(bad).toBe(0);
        });
    });

    test.describe('maxMatching (one booth per palm)', () => {
        test('a booth beside a palm matches it', async ({ page }) => {
            const n = await page.evaluate(() => maxMatching([[0, 0]], [[0, 1]]));
            expect(n).toBe(1);
        });

        test('a booth away from every palm matches nothing', async ({ page }) => {
            const n = await page.evaluate(() => maxMatching([[0, 0]], [[2, 2]]));
            expect(n).toBe(0);
        });

        test('a diagonal palm does not count as beside a booth', async ({ page }) => {
            const n = await page.evaluate(() => maxMatching([[0, 0]], [[1, 1]]));
            expect(n).toBe(0);
        });

        test('two booths sharing one palm can only match once', async ({ page }) => {
            const n = await page.evaluate(() => maxMatching([[1, 1]], [[0, 1], [2, 1]]));
            expect(n).toBe(1);
        });

        test('two booths with a palm each match twice', async ({ page }) => {
            const n = await page.evaluate(() => maxMatching([[0, 0], [3, 3]], [[0, 1], [3, 2]]));
            expect(n).toBe(2);
        });

        test('re-assigns an earlier booth to free a palm when it can', async ({ page }) => {
            // Booth A sits between both palms; booth B touches only the second.
            const n = await page.evaluate(() => maxMatching([[0, 1], [0, 3]], [[0, 2], [1, 3]]));
            expect(n).toBe(2);
        });
    });

    // -----------------------------------------------------------------------
    // Win condition
    // -----------------------------------------------------------------------
    test.describe('isSolved', () => {
        test('the generated solution solves the puzzle', async ({ page }) => {
            const ok = await page.evaluate(() => isSolved(puzzle, puzzle.solution));
            expect(ok).toBe(true);
        });

        test('sand marks alongside the right booths still solve it', async ({ page }) => {
            const ok = await page.evaluate(() => {
                const m = puzzle.solution.map((row) => row.map((v) => (v ? BOOTH : SAND)));
                return isSolved(puzzle, m);
            });
            expect(ok).toBe(true);
        });

        test('an empty board is not solved', async ({ page }) => {
            const ok = await page.evaluate(() => isSolved(puzzle, marks));
            expect(ok).toBe(false);
        });

        test('one booth short is not solved', async ({ page }) => {
            const ok = await page.evaluate(() => {
                const m = puzzle.solution.map((row) => row.slice());
                outer: for (let r = 0; r < size; r++)
                    for (let c = 0; c < size; c++) if (m[r][c] === BOOTH) { m[r][c] = EMPTY; break outer; }
                return isSolved(puzzle, m);
            });
            expect(ok).toBe(false);
        });

        test('right counts but two booths touching is not solved', async ({ page }) => {
            const ok = await page.evaluate(() => {
                const p = {
                    size: 3,
                    trees: [[0, 0, 1], [0, 0, 0], [0, 0, 0]].map((r) => r.map(Boolean)),
                    rowClue: [1, 1, 0],
                    colClue: [0, 0, 2],
                    solution: null,
                };
                // Both booths in column 2, stacked — they touch.
                const m = [[0, 0, BOOTH], [0, 0, BOOTH], [0, 0, 0]];
                return isSolved(p, m);
            });
            expect(ok).toBe(false);
        });

        test('right counts and no touching but a palm left unused is not solved', async ({ page }) => {
            const ok = await page.evaluate(() => {
                // Two palms: one at (0,1), one at (3,0). Both booths sit beside the
                // first palm, so the palm at (3,0) is left without a booth.
                const p = {
                    size: 4,
                    trees: [
                        [false, true, false, false],
                        [false, false, false, false],
                        [false, false, false, false],
                        [true, false, false, false],
                    ],
                    rowClue: [2, 0, 0, 0],
                    colClue: [1, 0, 1, 0],
                    solution: null,
                };
                const m = [
                    [BOOTH, 0, BOOTH, 0],
                    [0, 0, 0, 0],
                    [0, 0, 0, 0],
                    [0, 0, 0, 0],
                ];
                return {
                    solved: isSolved(p, m),
                    touching: touchingBooths(m).size,
                    rows: boothCounts(m).rows.join(),
                };
            });
            expect(ok).toEqual({ solved: false, touching: 0, rows: '2,0,0,0' });
        });
    });

    test.describe('violations and clue trouble', () => {
        test('touching booths are reported as violations', async ({ page }) => {
            const n = await page.evaluate(() => {
                const m = marks.map((row) => row.slice());
                m[0][0] = BOOTH;
                m[0][1] = BOOTH;
                return violations(puzzle, m).size;
            });
            expect(n).toBe(2);
        });

        test('a booth on a palm tree is a violation', async ({ page }) => {
            const n = await page.evaluate(() => {
                const m = marks.map((row) => row.slice());
                let key = null;
                outer: for (let r = 0; r < size; r++)
                    for (let c = 0; c < size; c++) if (puzzle.trees[r][c]) { m[r][c] = BOOTH; key = r + ',' + c; break outer; }
                return violations(puzzle, m).has(key) ? 1 : 0;
            });
            expect(n).toBe(1);
        });

        test('too many booths in a row is flagged as clue trouble', async ({ page }) => {
            const flagged = await page.evaluate(() => {
                // Pick the row with the smallest clue and put one booth too many in it.
                let row = 0;
                for (let r = 1; r < size; r++) if (puzzle.rowClue[r] < puzzle.rowClue[row]) row = r;
                const m = marks.map((x) => x.slice());
                let want = puzzle.rowClue[row] + 1;
                for (let c = 0; c < size && want > 0; c += 2) { m[row][c] = BOOTH; want--; }
                return clueTrouble(puzzle, m).rows.has(row);
            });
            expect(flagged).toBe(true);
        });

        test('an empty board has no clue trouble', async ({ page }) => {
            const t = await page.evaluate(() => {
                const bad = clueTrouble(puzzle, marks);
                return bad.rows.size + bad.cols.size;
            });
            expect(t).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Puzzle generation
    // -----------------------------------------------------------------------
    test.describe('generatePuzzle', () => {
        test('is deterministic for a given level and seed', async ({ page }) => {
            const same = await page.evaluate(() => {
                const a = generatePuzzle(0, 7);
                const b = generatePuzzle(0, 7);
                return JSON.stringify(a) === JSON.stringify(b);
            });
            expect(same).toBe(true);
        });

        test('different seeds give different camps', async ({ page }) => {
            const same = await page.evaluate(() => {
                const a = generatePuzzle(0, 7);
                const b = generatePuzzle(0, 8);
                return JSON.stringify(a.trees) === JSON.stringify(b.trees);
            });
            expect(same).toBe(false);
        });

        test('no palm tree sits where a booth goes', async ({ page }) => {
            const clash = await page.evaluate(() => {
                for (let seed = 1; seed <= 6; seed++) {
                    const p = generatePuzzle(0, seed);
                    for (let r = 0; r < p.size; r++)
                        for (let c = 0; c < p.size; c++)
                            if (p.trees[r][c] && p.solution[r][c]) return true;
                }
                return false;
            });
            expect(clash).toBe(false);
        });

        test('generated puzzles have exactly one solution', async ({ page }) => {
            const counts = await page.evaluate(() => {
                const out = [];
                for (let seed = 1; seed <= 5; seed++) {
                    const p = generatePuzzle(0, seed);
                    out.push(countSolutions(p.trees, p.rowClue, p.colClue, 3));
                }
                return out;
            });
            expect(counts).toEqual([1, 1, 1, 1, 1]);
        });

        test('each level has its own size and booth count', async ({ page }) => {
            const shapes = await page.evaluate(() => LEVELS.map((lvl, i) => {
                const p = generatePuzzle(i, 3);
                return [p.size, lvl.size, p.solution.flat().filter(Boolean).length, lvl.booths];
            }));
            for (const [size, wantSize, booths, wantBooths] of shapes) {
                expect(size).toBe(wantSize);
                expect(booths).toBe(wantBooths);
            }
        });

        test('the clue totals add up to the booth count', async ({ page }) => {
            const ok = await page.evaluate(() => LEVELS.every((lvl, i) => {
                const p = generatePuzzle(i, 5);
                const sum = (xs) => xs.reduce((a, b) => a + b, 0);
                return sum(p.rowClue) === lvl.booths && sum(p.colClue) === lvl.booths;
            }));
            expect(ok).toBe(true);
        });

        test('the middle and large camps also have exactly one answer', async ({ page }) => {
            test.setTimeout(30_000);
            const counts = await page.evaluate(() => {
                const out = [];
                for (const level of [1, 2])
                    for (let seed = 1; seed <= 3; seed++) {
                        const p = generatePuzzle(level, seed);
                        out.push(countSolutions(p.trees, p.rowClue, p.colClue, 3));
                    }
                return out;
            });
            expect(counts).toEqual([1, 1, 1, 1, 1, 1]);
        });

        test('every camp it ships can be worked out by deduction alone', async ({ page }) => {
            test.setTimeout(45_000);
            const results = await page.evaluate(() => {
                const out = [];
                for (let level = 0; level < LEVELS.length; level++)
                    for (let seed = 1; seed <= 3; seed++)
                        out.push(deduceCamp(generatePuzzle(level, seed)).solved);
                return out;
            });
            expect(results).toEqual(new Array(9).fill(true));
        });

        test('deduction never contradicts the answer', async ({ page }) => {
            test.setTimeout(30_000);
            const wrong = await page.evaluate(() => {
                let bad = 0;
                for (let seed = 1; seed <= 4; seed++) {
                    const p = generatePuzzle(0, seed);
                    const { state } = deduceCamp(p);
                    for (let r = 0; r < p.size; r++)
                        for (let c = 0; c < p.size; c++) {
                            const isBooth = p.solution[r][c] === BOOTH;
                            if (state[r][c] === MUST && !isBooth) bad++;
                            if (state[r][c] === NEVER && isBooth) bad++;
                        }
                }
                return bad;
            });
            expect(wrong).toBe(0);
        });

        test('every level generates a solvable camp', async ({ page }) => {
            const ok = await page.evaluate(() => LEVELS.every((_, i) => {
                const p = generatePuzzle(i, 11);
                return isSolved(p, p.solution);
            }));
            expect(ok).toBe(true);
        });
    });

    test.describe('countSolutions', () => {
        test('finds the single answer to a tiny camp', async ({ page }) => {
            const n = await page.evaluate(() => {
                // One palm at (0,0); the only booth spot allowed by the clues is (0,1).
                const trees = [[true, false], [false, false]];
                return countSolutions(trees, [1, 0], [0, 1], 5);
            });
            expect(n).toBe(1);
        });

        test('reports no answer when the clues cannot be met', async ({ page }) => {
            const n = await page.evaluate(() => {
                const trees = [[true, false], [false, false]];
                return countSolutions(trees, [0, 0], [0, 0], 5);
            });
            expect(n).toBe(0);
        });

        test('counts both answers of an ambiguous camp', async ({ page }) => {
            const n = await page.evaluate(() => {
                // Palms at (0,1) and (2,1) on a 3x3 with one booth in the top row
                // and one in the bottom row, one in each outer column: the pair can
                // run either diagonal, so there are two answers.
                const trees = [
                    [false, true, false],
                    [false, false, false],
                    [false, true, false],
                ];
                return countSolutions(trees, [1, 0, 1], [1, 0, 1], 5);
            });
            expect(n).toBe(2);
        });
    });

    test.describe('generator', () => {
        test('large seeds that differ by one still give different camps', async ({ page }) => {
            expect(await page.evaluate(() => {
                const camps = [0, 1, 2, 3].map((i) => JSON.stringify(generatePuzzle(0, 2 ** 31 - 1 - i).trees));
                return new Set(camps).size;
            })).toBe(4);
        });
    });
});
