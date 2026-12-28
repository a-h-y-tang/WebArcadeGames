const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Centre of cell (r, c), relative to the canvas, for click-based tests.
const cellAtCentre = (page, r, c) => page.evaluate(([r, c]) => cellCentre(r, c), [r, c]);

async function clickCell(page, r, c, options = {}) {
    await page.locator('#canvas').click({ position: await cellAtCentre(page, r, c), ...options });
}

/** Clicks every shaded cell of the current puzzle's answer. */
async function solveByClicks(page) {
    const cells = await page.evaluate(() => PUZZLES[puzzleIndex].solution
        .flatMap((row, r) => row.flatMap((v, c) => (v === BLACK ? [[r, c]] : []))));
    for (const [r, c] of cells) await clickCell(page, r, c);
}

test.describe('Hitori', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Hitori', async ({ page }) => {
            await expect(page).toHaveTitle('Hitori');
        });

        test('the first puzzle loads, 5x5, nothing shaded', async ({ page }) => {
            expect(await page.evaluate(() => [N, puzzleIndex])).toEqual([5, 0]);
            expect(await page.evaluate(() => shade.flat().every(v => v === WHITE))).toBe(true);
        });

        test('an unshaded board is not solved', async ({ page }) => {
            expect(await page.evaluate(() => solved)).toBe(false);
        });

        test('the puzzle label shows 1 of 12', async ({ page }) => {
            await expect(page.locator('#puzzle-label')).toHaveText('Puzzle 1 / 12');
            await expect(page.locator('#puzzle-note')).toContainText('5 × 5');
        });

        test('the solved overlay is hidden at start', async ({ page }) => {
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });
    });

    // -----------------------------------------------------------------------
    // Pure rule functions
    // -----------------------------------------------------------------------
    test.describe('rule: duplicate whites', () => {
        test('flags a repeated value in a row among white cells', async ({ page }) => {
            const size = await page.evaluate(() => {
                const g = [[1, 1], [2, 3]];
                const s = [[0, 0], [0, 0]];
                return duplicateWhites(g, s).size;
            });
            expect(size).toBe(2); // both 1s flagged
        });

        test('a shaded duplicate is not counted', async ({ page }) => {
            const size = await page.evaluate(() => {
                const g = [[1, 1], [2, 3]];
                const s = [[0, 1], [0, 0]]; // shade the second 1
                return duplicateWhites(g, s).size;
            });
            expect(size).toBe(0);
        });

        test('flags a repeated value down a column', async ({ page }) => {
            const size = await page.evaluate(() => {
                const g = [[5, 2], [5, 3]];
                const s = [[0, 0], [0, 0]];
                return duplicateWhites(g, s).size;
            });
            expect(size).toBe(2);
        });
    });

    test.describe('rule: adjacent blacks', () => {
        test('flags two horizontally adjacent blacks', async ({ page }) => {
            const size = await page.evaluate(() => {
                const s = [[1, 1], [0, 0]];
                return adjacentBlacks(s).size;
            });
            expect(size).toBe(2);
        });

        test('flags two vertically adjacent blacks', async ({ page }) => {
            const size = await page.evaluate(() => {
                const s = [[1, 0], [1, 0]];
                return adjacentBlacks(s).size;
            });
            expect(size).toBe(2);
        });

        test('diagonally adjacent blacks are allowed', async ({ page }) => {
            const size = await page.evaluate(() => {
                const s = [[1, 0], [0, 1]];
                return adjacentBlacks(s).size;
            });
            expect(size).toBe(0);
        });
    });

    test.describe('rule: whites connected', () => {
        test('a fully white board is connected', async ({ page }) => {
            const ok = await page.evaluate(() => whitesConnected([[0, 0], [0, 0]]));
            expect(ok).toBe(true);
        });

        test('a board split by shading is not connected', async ({ page }) => {
            // Column of blacks down the middle isolates left from right.
            const ok = await page.evaluate(() => whitesConnected([
                [0, 1, 0],
                [0, 1, 0],
                [0, 1, 0],
            ]));
            expect(ok).toBe(false);
        });

        test('an all-black board is not a valid (connected) solution', async ({ page }) => {
            const ok = await page.evaluate(() => whitesConnected([[1, 1], [1, 1]]));
            expect(ok).toBe(false);
        });
    });

    test.describe('rule: cut-off whites', () => {
        test('cutOff names the smaller group and leaves the main one alone', async ({ page }) => {
            const keys = await page.evaluate(() => [...cutOff([
                [0, 1, 0],
                [1, 0, 0],
                [0, 0, 0],
            ])]);
            expect(keys).toEqual(['0,0']);
        });

        test('a circled cell counts as white', async ({ page }) => {
            const r = await page.evaluate(() => [
                whitesConnected([[CIRCLE, 0], [0, CIRCLE]]),
                duplicateWhites([[1, 1], [2, 3]], [[CIRCLE, 0], [0, 0]]).size,
            ]);
            expect(r).toEqual([true, 2]);
        });
    });

    // -----------------------------------------------------------------------
    // The twelve puzzles
    // -----------------------------------------------------------------------
    test.describe('puzzles', () => {
        test('there are twelve, growing from 5x5 to 10x10, all square and in range', async ({ page }) => {
            const ps = await page.evaluate(() => PUZZLES.map(p => ({
                n: p.grid.length,
                ok: p.grid.every(row => row.length === p.grid.length &&
                    row.every(v => Number.isInteger(v) && v >= 1 && v <= p.grid.length)),
            })));
            expect(ps.map(p => p.n)).toEqual([5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10]);
            expect(ps.every(p => p.ok)).toBe(true);
        });

        test('every answer satisfies all three rules', async ({ page }) => {
            expect(await page.evaluate(() => PUZZLES.every(p => isSolved(p.grid, p.solution)))).toBe(true);
        });

        // An exhaustive search that shares nothing with the game's own solver.
        test('every puzzle has exactly one answer', async ({ page }) => {
            const counts = await page.evaluate(() => PUZZLES.map(({ grid }) => {
                const n = grid.length;
                const s = Array.from({ length: n }, () => new Array(n).fill(0));
                let found = 0;
                const clash = (r, c) => {
                    for (let i = 0; i < c; i++) if (!s[r][i] && grid[r][i] === grid[r][c]) return true;
                    for (let i = 0; i < r; i++) if (!s[i][c] && grid[i][c] === grid[r][c]) return true;
                    return false;
                };
                const joined = () => {
                    const seen = new Set();
                    const go = (r, c) => {
                        if (r < 0 || c < 0 || r >= n || c >= n || s[r][c] || seen.has(r * n + c)) return;
                        seen.add(r * n + c);
                        go(r + 1, c); go(r - 1, c); go(r, c + 1); go(r, c - 1);
                    };
                    go(0, s[0][0] ? 1 : 0);
                    return seen.size === s.flat().filter(v => !v).length;
                };
                const walk = (i) => {
                    if (found > 1) return;
                    if (i === n * n) { if (joined()) found++; return; }
                    const r = Math.floor(i / n), c = i % n;
                    if (!clash(r, c)) walk(i + 1);
                    if (!(r && s[r - 1][c]) && !(c && s[r][c - 1])) {
                        s[r][c] = 1;
                        walk(i + 1);
                        s[r][c] = 0;
                    }
                };
                walk(0);
                return found;
            }));
            expect(counts).toEqual(new Array(12).fill(1));
        });

        test('no two puzzles share an answer', async ({ page }) => {
            expect(await page.evaluate(() => new Set(PUZZLES.map(p => JSON.stringify(p.solution))).size)).toBe(12);
        });

        test('each can be finished by reasoning, with no guess', async ({ page }) => {
            const r = await page.evaluate(() => PUZZLES.map(p => {
                const steps = solve(p.grid);
                return steps && { same: JSON.stringify(steps.shade) === JSON.stringify(p.solution), ahead: steps.ahead };
            }));
            expect(r.every(x => x && x.same)).toBe(true);
            // The first four need only the plain rules; the last ones need looking ahead.
            expect(r.slice(0, 4).map(x => x.ahead)).toEqual([0, 0, 0, 0]);
            expect(r[11].ahead).toBeGreaterThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // Shading and circling
    // -----------------------------------------------------------------------
    test.describe('marking cells', () => {
        test('clicking a cell shades it, clicking again clears it', async ({ page }) => {
            await clickCell(page, 0, 2);
            expect(await page.evaluate(() => shade[0][2] === BLACK)).toBe(true);
            await clickCell(page, 0, 2);
            expect(await page.evaluate(() => shade[0][2] === WHITE)).toBe(true);
        });

        test('right-click circles a cell, and again clears it', async ({ page }) => {
            await clickCell(page, 1, 1, { button: 'right' });
            expect(await page.evaluate(() => shade[1][1] === CIRCLE)).toBe(true);
            await clickCell(page, 1, 1, { button: 'right' });
            expect(await page.evaluate(() => shade[1][1] === WHITE)).toBe(true);
        });

        test('the Circle button makes a plain click draw circles', async ({ page }) => {
            await page.locator('#btn-circle').click();
            await expect(page.locator('#btn-circle')).toHaveAttribute('aria-pressed', 'true');
            await clickCell(page, 2, 2);
            expect(await page.evaluate(() => shade[2][2] === CIRCLE)).toBe(true);
            await page.locator('#btn-circle').click();
            await clickCell(page, 2, 2);
            expect(await page.evaluate(() => shade[2][2] === BLACK)).toBe(true);
        });

        test('a click on the margin does nothing', async ({ page }) => {
            await page.locator('#canvas').click({ position: { x: 1, y: 1 } });
            expect(await page.evaluate(() => shade.flat().every(v => v === WHITE))).toBe(true);
        });

        test('Undo steps back through marks and brings back a Reset', async ({ page }) => {
            await expect(page.locator('#btn-undo')).toBeDisabled();
            await clickCell(page, 0, 0);
            await clickCell(page, 2, 2);
            await page.locator('#btn-reset').click();
            expect(await page.evaluate(() => shade.flat().every(v => v === WHITE))).toBe(true);
            await page.locator('#btn-undo').click();
            expect(await page.evaluate(() => [shade[0][0], shade[2][2]])).toEqual([1, 1]);
            await page.locator('#btn-undo').click();
            expect(await page.evaluate(() => [shade[0][0], shade[2][2]])).toEqual([1, 0]);
            await page.locator('#btn-undo').click();
            await expect(page.locator('#btn-undo')).toBeDisabled();
        });
    });

    // -----------------------------------------------------------------------
    // Status line
    // -----------------------------------------------------------------------
    test.describe('status line', () => {
        test('counts the repeated numbers', async ({ page }) => {
            const n = await page.evaluate(() => duplicateWhites(grid, shade).size);
            await expect(page.locator('#status')).toContainText(`${n} repeated`);
        });

        test('reports touching shaded cells', async ({ page }) => {
            await clickCell(page, 0, 0);
            await clickCell(page, 0, 1);
            await expect(page.locator('#status')).toContainText(/touch/i);
        });

        test('reports white cells that are cut off', async ({ page }) => {
            // Shading (0,1) and (1,0) walls in the corner.
            await clickCell(page, 0, 1);
            await clickCell(page, 1, 0);
            await expect(page.locator('#status')).toContainText(/cut off/i);
        });
    });

    // -----------------------------------------------------------------------
    // Hints
    // -----------------------------------------------------------------------
    test.describe('hints', () => {
        test('a hint marks one cell correctly and says why', async ({ page }) => {
            await page.locator('#btn-hint').click();
            const r = await page.evaluate(() => {
                const marks = [];
                shade.forEach((row, r) => row.forEach((v, c) => { if (v !== WHITE) marks.push([r, c, v]); }));
                const [y, x, v] = marks[0];
                return { count: marks.length, right: (v === BLACK) === (PUZZLES[0].solution[y][x] === BLACK) };
            });
            expect(r).toEqual({ count: 1, right: true });
            expect((await page.locator('#status').textContent()).length).toBeGreaterThan(20);
        });

        test('a wrong mark is pointed out and cleared before anything else', async ({ page }) => {
            const [r, c] = await page.evaluate(() => {
                for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
                    if (PUZZLES[0].solution[r][c] === WHITE) return [r, c];
                }
            });
            await clickCell(page, r, c);
            await page.locator('#btn-hint').click();
            expect(await page.evaluate(([r, c]) => shade[r][c], [r, c])).toBe(0);
            await expect(page.locator('#status')).toContainText(/mistake/i);
        });

        test('hints alone finish every puzzle', async ({ page }) => {
            const left = await page.evaluate(() => PUZZLES.map((p, i) => {
                loadPuzzle(i);
                for (let k = 0; k < 200 && !solved; k++) hint();
                return solved;
            }));
            expect(left).toEqual(new Array(12).fill(true));
        });
    });

    // -----------------------------------------------------------------------
    // Solving and moving between puzzles
    // -----------------------------------------------------------------------
    test.describe('solving', () => {
        test('solving via clicks shows the overlay and locks the board', async ({ page }) => {
            await solveByClicks(page);
            expect(await page.evaluate(() => solved)).toBe(true);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#status')).toHaveText(/solved/i);
            const same = await page.evaluate(() => {
                const before = JSON.stringify(shade);
                toggleCell(0, 0); toggleCircle(0, 0); hint(); undo();
                return before === JSON.stringify(shade);
            });
            expect(same).toBe(true);
        });

        test('Next puzzle on the overlay moves on with a clean board', async ({ page }) => {
            await solveByClicks(page);
            await page.locator('#btn-new').click();
            await expect(page.locator('#puzzle-label')).toHaveText('Puzzle 2 / 12');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => shade.flat().every(v => v === WHITE))).toBe(true);
        });

        test('Reset plays a solved puzzle again, and its tick stays', async ({ page }) => {
            await solveByClicks(page);
            await page.locator('#btn-reset').click();
            expect(await page.evaluate(() => solved)).toBe(false);
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            await expect(page.locator('#puzzle-note')).toContainText('✓');
        });

        test('solving the twelfth of twelve says so', async ({ page }) => {
            await page.evaluate(() => { for (let i = 0; i < 11; i++) done.add(i); loadPuzzle(11); });
            await solveByClicks(page);
            await expect(page.locator('#overlay-title')).toHaveText(/all twelve/i);
        });

        test('playing them again starts from a clean board', async ({ page }) => {
            await page.evaluate(() => {
                for (let i = 0; i < 11; i++) done.add(i);
                marks[0] = PUZZLES[0].solution.flat().join('');
                loadPuzzle(11);
            });
            await solveByClicks(page);
            await page.locator('#btn-new').click();
            expect(await page.evaluate(() => [puzzleIndex, solved, shade.flat().join('')])).toEqual([0, false, '0'.repeat(25)]);
        });

        test('after a solve, Next skips puzzles already done', async ({ page }) => {
            await page.evaluate(() => { done.add(1); done.add(2); });
            await solveByClicks(page);
            await page.locator('#btn-new').click();
            expect(await page.evaluate(() => puzzleIndex)).toBe(3);
        });

        test('the arrows walk the puzzles and wrap at both ends', async ({ page }) => {
            await page.locator('#btn-prev').click();
            await expect(page.locator('#puzzle-label')).toHaveText('Puzzle 12 / 12');
            await page.locator('#btn-next').click();
            await expect(page.locator('#puzzle-label')).toHaveText('Puzzle 1 / 12');
        });

        test('leaving a puzzle half done keeps the marks', async ({ page }) => {
            await clickCell(page, 0, 0);
            await page.locator('#btn-next').click();
            await page.locator('#btn-prev').click();
            expect(await page.evaluate(() => shade[0][0])).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Keyboard
    // -----------------------------------------------------------------------
    test.describe('keyboard', () => {
        test('arrows move the cursor; Space shades, X circles, U undoes', async ({ page }) => {
            await page.keyboard.press('ArrowRight');   // the first press only shows the cursor
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => shade[1][1])).toBe(1);
            await page.keyboard.press('x');
            expect(await page.evaluate(() => shade[1][1] === CIRCLE)).toBe(true);
            await page.keyboard.press('u');
            expect(await page.evaluate(() => shade[1][1])).toBe(1);
        });

        test('the cursor stops at the edges', async ({ page }) => {
            for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => cursor.r)).toBe(4);
        });

        test('browser shortcuts such as Ctrl+R are left alone', async ({ page }) => {
            await clickCell(page, 0, 0);
            const kept = await page.evaluate(() => {
                const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
                document.body.dispatchEvent(e);
                return !e.defaultPrevented && shade[0][0] === BLACK;
            });
            expect(kept).toBe(true);
        });

        test('Space on a focused button presses the button, not the board', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.locator('#btn-circle').focus();
            await page.keyboard.press('Space');
            await expect(page.locator('#btn-circle')).toHaveAttribute('aria-pressed', 'true');
            expect(await page.evaluate(() => shade.flat().every(v => v === WHITE))).toBe(true);
        });

        test('the canvas describes the cell under the cursor', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Space');
            await expect(page.locator('#canvas')).toHaveAttribute('aria-label', /Row 1, column 1: \d+, shaded/);
        });
    });

    // -----------------------------------------------------------------------
    // Saving
    // -----------------------------------------------------------------------
    test.describe('saving', () => {
        test('puzzle, marks and ticks survive a reload', async ({ page }) => {
            await solveByClicks(page);
            await page.locator('#btn-new').click();
            await clickCell(page, 2, 3);
            await page.reload();
            expect(await page.evaluate(() => [puzzleIndex, shade[2][3], [...done]])).toEqual([1, 1, [0]]);
        });

        test('a solved puzzle opens solved, without the overlay in the way', async ({ page }) => {
            await solveByClicks(page);
            await page.reload();
            expect(await page.evaluate(() => solved)).toBe(true);
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        for (const bad of ['not json', '{"index":99,"marks":{"0":"77"},"done":[50,"x"]}', 'null', '[]', '{"marks":null,"done":7}']) {
            test(`a damaged save is ignored: ${bad}`, async ({ page }) => {
                await page.evaluate((v) => localStorage.setItem('hitori-save', v), bad);
                await page.reload();
                expect(await page.evaluate(() => [puzzleIndex, done.size, shade.flat().join('')]))
                    .toEqual([0, 0, '0'.repeat(25)]);
            });
        }

        test('the game runs with storage blocked', async ({ page }) => {
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.reload();
            await clickCell(page, 0, 0);
            expect(await page.evaluate(() => shade[0][0])).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Fitting the window
    // -----------------------------------------------------------------------
    test.describe('fits any window', () => {
        for (const [width, height] of [[1600, 1000], [1280, 720], [1024, 600], [768, 1024], [390, 664], [360, 640], [320, 568], [844, 390], [667, 375], [568, 320]]) {
            test(`${width}x${height}: board and buttons are all in view`, async ({ page }) => {
                await page.setViewportSize({ width, height });
                await page.evaluate(() => loadPuzzle(11));
                await page.waitForTimeout(100);
                const m = await page.evaluate(() => ({
                    boxes: [...document.querySelectorAll('#canvas, #btn-prev, #btn-next, #btn-undo, #btn-circle, #btn-hint, #btn-reset')]
                        .map(e => e.getBoundingClientRect()).map(b => [b.left, b.top, b.right, b.bottom]),
                    sideways: document.documentElement.scrollWidth - innerWidth,
                    cell, w: canvas.getBoundingClientRect().width, h: canvas.getBoundingClientRect().height,
                }));
                for (const [l, t, r, b] of m.boxes) {
                    expect(l).toBeGreaterThanOrEqual(0);
                    expect(t).toBeGreaterThanOrEqual(0);
                    expect(r).toBeLessThanOrEqual(width + 0.5);
                    expect(b).toBeLessThanOrEqual(height + 0.5);
                }
                expect(m.sideways).toBeLessThanOrEqual(0);
                expect(Math.abs(m.w - m.h)).toBeLessThan(1);
                expect(m.cell).toBeGreaterThanOrEqual(24);
            });
        }

        test('the board does not move or shrink when the status text changes', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 640 });
            await page.waitForTimeout(100);
            const box = () => page.locator('#canvas').boundingBox();
            const before = await box();
            const boxes = [];
            for (let i = 0; i < 6; i++) { await page.locator('#btn-hint').click(); boxes.push(await box()); }
            for (const b of boxes) expect(b).toEqual(before);
        });
    });
});
