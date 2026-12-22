const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const solver = require('./clue-solver');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// A small, fully-known 3x3 puzzle used for exact clue/solve assertions:
//   # # .      row clues: [2] [1] [3]
//   . # .      col clues: [1,1] [3] [1]
//   # # #
const P3 = ['##.', '.#.', '###'];

async function load(page, rows) {
    await page.evaluate((rows) => window.game.loadPuzzle(rows), rows);
}

// Fill every cell that is filled in the solution — i.e. solve the puzzle.
async function solve(page) {
    await page.evaluate(() => {
        const g = window.game;
        for (let y = 0; y < g.ROWS; y++) {
            for (let x = 0; x < g.COLS; x++) {
                if (g.solution[y][x]) g.toggleFill(x, y);
            }
        }
    });
}

test.describe('Nonogram', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Nonogram', async ({ page }) => {
            await expect(page).toHaveTitle('Nonogram');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay explains the puzzle', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText(/clue|nonogram|picross/i);
        });

        test('canvas exists with a pixel size', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toHaveAttribute('width', /\d+/);
            await expect(canvas).toHaveAttribute('height', /\d+/);
        });

        test('state starts as ready', async ({ page }) => {
            expect(await page.evaluate(() => window.game.state)).toBe('ready');
        });

        test('exposes the game API', async ({ page }) => {
            const api = await page.evaluate(() => {
                const g = window.game;
                return {
                    toggleFill: typeof g.toggleFill,
                    toggleMark: typeof g.toggleMark,
                    setCell: typeof g.setCell,
                    isSolved: typeof g.isSolved,
                    mistakes: typeof g.mistakes,
                    reset: typeof g.reset,
                    loadPuzzle: typeof g.loadPuzzle,
                    loadBuiltin: typeof g.loadBuiltin,
                    lineClue: typeof g.lineClue,
                    start: typeof g.start,
                };
            });
            expect(api).toEqual({
                toggleFill: 'function', toggleMark: 'function', setCell: 'function',
                isSolved: 'function', mistakes: 'function', reset: 'function',
                loadPuzzle: 'function', loadBuiltin: 'function', lineClue: 'function',
                start: 'function',
            });
        });

        test('there is at least one built-in puzzle', async ({ page }) => {
            expect(await page.evaluate(() => window.PUZZLES.length)).toBeGreaterThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // lineClue helper
    // -----------------------------------------------------------------------
    test.describe('lineClue', () => {
        test('counts consecutive runs', async ({ page }) => {
            const r = await page.evaluate(() =>
                window.game.lineClue([true, true, false, true]));
            expect(r).toEqual([2, 1]);
        });

        test('an empty line clues to [0]', async ({ page }) => {
            const r = await page.evaluate(() =>
                window.game.lineClue([false, false, false]));
            expect(r).toEqual([0]);
        });

        test('a full line clues to its length', async ({ page }) => {
            const r = await page.evaluate(() =>
                window.game.lineClue([true, true, true]));
            expect(r).toEqual([3]);
        });
    });

    // -----------------------------------------------------------------------
    // Clue derivation from a puzzle
    // -----------------------------------------------------------------------
    test.describe('clue derivation', () => {
        test('row and column clues match the known 3x3 puzzle', async ({ page }) => {
            await load(page, P3);
            const clues = await page.evaluate(() => ({
                rows: window.game.rowClues,
                cols: window.game.colClues,
            }));
            expect(clues.rows).toEqual([[2], [1], [3]]);
            expect(clues.cols).toEqual([[1, 1], [3], [1]]);
        });

        test('grid dimensions follow the loaded puzzle', async ({ page }) => {
            await load(page, P3);
            const d = await page.evaluate(() => ({
                cols: window.game.COLS, rows: window.game.ROWS,
                gy: window.game.grid.length, gx: window.game.grid[0].length,
            }));
            expect(d).toEqual({ cols: 3, rows: 3, gy: 3, gx: 3 });
        });
    });

    // -----------------------------------------------------------------------
    // Filling and marking
    // -----------------------------------------------------------------------
    test.describe('cell interaction', () => {
        test.beforeEach(async ({ page }) => { await load(page, P3); });

        test('a fresh puzzle starts with an all-empty grid', async ({ page }) => {
            const anyFilled = await page.evaluate(() =>
                window.game.grid.flat().some((c) => c !== 0));
            expect(anyFilled).toBe(false);
        });

        test('toggleFill fills then clears a cell', async ({ page }) => {
            const states = await page.evaluate(() => {
                const out = [];
                window.game.toggleFill(0, 0); out.push(window.game.grid[0][0]);
                window.game.toggleFill(0, 0); out.push(window.game.grid[0][0]);
                return out;
            });
            expect(states).toEqual([1, 0]);
        });

        test('toggleMark marks then clears a cell', async ({ page }) => {
            const states = await page.evaluate(() => {
                const out = [];
                window.game.toggleMark(1, 1); out.push(window.game.grid[1][1]);
                window.game.toggleMark(1, 1); out.push(window.game.grid[1][1]);
                return out;
            });
            expect(states).toEqual([2, 0]);
        });

        test('marking a filled cell replaces the fill', async ({ page }) => {
            const s = await page.evaluate(() => {
                window.game.toggleFill(2, 2);
                window.game.toggleMark(2, 2);
                return window.game.grid[2][2];
            });
            expect(s).toBe(2);
        });

        test('a mark does not count towards the solution', async ({ page }) => {
            // Mark every solution cell instead of filling them: not solved.
            await page.evaluate(() => {
                const g = window.game;
                for (let y = 0; y < g.ROWS; y++)
                    for (let x = 0; x < g.COLS; x++)
                        if (g.solution[y][x]) g.toggleMark(x, y);
            });
            expect(await page.evaluate(() => window.game.isSolved())).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Solving
    // -----------------------------------------------------------------------
    test.describe('solving', () => {
        test('an untouched puzzle is not solved', async ({ page }) => {
            await load(page, P3);
            expect(await page.evaluate(() => window.game.isSolved())).toBe(false);
        });

        test('filling exactly the solution solves it', async ({ page }) => {
            await load(page, P3);
            await solve(page);
            expect(await page.evaluate(() => window.game.isSolved())).toBe(true);
        });

        test('missing one cell is not solved', async ({ page }) => {
            await load(page, P3);
            await solve(page);
            await page.evaluate(() => window.game.toggleFill(0, 0)); // remove one fill
            expect(await page.evaluate(() => window.game.isSolved())).toBe(false);
        });

        test('an extra wrong fill breaks a clue and is not solved', async ({ page }) => {
            await load(page, P3);
            await solve(page);
            // (2,0) is empty in the solution; filling it changes row 0's clue.
            await page.evaluate(() => window.game.toggleFill(2, 0));
            expect(await page.evaluate(() => window.game.isSolved())).toBe(false);
        });

        test('mistakes counts filled cells that are not in the solution', async ({ page }) => {
            await load(page, P3);
            const m = await page.evaluate(() => {
                window.game.toggleFill(2, 0); // wrong
                window.game.toggleFill(0, 1); // wrong
                window.game.toggleFill(0, 0); // correct
                return window.game.mistakes();
            });
            expect(m).toBe(2);
        });

        test('a solvable-by-alternative pattern still satisfies the clues', async ({ page }) => {
            // Row/col clues of all-1 blocks on the diagonal: only one pattern.
            await load(page, ['#..', '.#.', '..#']);
            await solve(page);
            expect(await page.evaluate(() => window.game.isSolved())).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Winning overlay & reset
    // -----------------------------------------------------------------------
    test.describe('winning and reset', () => {
        test('solving sets state to won and shows the overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await load(page, P3);
            await solve(page);
            expect(await page.evaluate(() => window.game.state)).toBe('won');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/solved|win|complete|nice/i);
        });

        test('reset clears the grid but keeps the puzzle', async ({ page }) => {
            await load(page, P3);
            await page.evaluate(() => window.game.toggleFill(0, 0));
            await page.evaluate(() => window.game.reset());
            const r = await page.evaluate(() => ({
                anyFilled: window.game.grid.flat().some((c) => c !== 0),
                clues: window.game.rowClues,
            }));
            expect(r.anyFilled).toBe(false);
            expect(r.clues).toEqual([[2], [1], [3]]);
        });

        test('the R key resets the puzzle', async ({ page }) => {
            await page.locator('#btn-start').click();
            await load(page, P3);
            await page.evaluate(() => window.game.toggleFill(0, 0));
            await page.keyboard.press('r');
            const anyFilled = await page.evaluate(() =>
                window.game.grid.flat().some((c) => c !== 0));
            expect(anyFilled).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Pointer input
    // -----------------------------------------------------------------------
    test.describe('pointer input', () => {
        test('left-clicking a cell fills it', async ({ page }) => {
            await page.locator('#btn-start').click();
            await load(page, P3);
            const geom = await page.evaluate(() => ({
                cell: window.game.CELL, ox: window.game.ORIGIN_X, oy: window.game.ORIGIN_Y,
            }));
            const box = await page.locator('#canvas').boundingBox();
            const cx = box.x + geom.ox + geom.cell * 1 + geom.cell / 2;
            const cy = box.y + geom.oy + geom.cell * 2 + geom.cell / 2;
            await page.mouse.click(cx, cy);
            expect(await page.evaluate(() => window.game.grid[2][1])).toBe(1);
        });

        test('right-clicking a cell marks it', async ({ page }) => {
            await page.locator('#btn-start').click();
            await load(page, P3);
            const geom = await page.evaluate(() => ({
                cell: window.game.CELL, ox: window.game.ORIGIN_X, oy: window.game.ORIGIN_Y,
            }));
            const box = await page.locator('#canvas').boundingBox();
            const cx = box.x + geom.ox + geom.cell * 0 + geom.cell / 2;
            const cy = box.y + geom.oy + geom.cell * 0 + geom.cell / 2;
            await page.mouse.click(cx, cy, { button: 'right' });
            expect(await page.evaluate(() => window.game.grid[0][0])).toBe(2);
        });
    });

    // -----------------------------------------------------------------------
    // Built-in puzzles
    // -----------------------------------------------------------------------
    test.describe('built-in puzzles', () => {
        test('every puzzle is rectangular and non-empty', async ({ page }) => {
            const report = await page.evaluate(() => window.PUZZLES.map((p) => {
                const w = p.rows[0].length;
                const rectangular = p.rows.every((r) => r.length === w);
                const filled = p.rows.join('').split('').filter((c) => c === '#').length;
                return { rectangular, filled, name: p.name };
            }));
            for (const p of report) {
                expect(p.rectangular).toBe(true);
                expect(p.filled).toBeGreaterThan(0);
            }
        });

        test('loadBuiltin makes the puzzle solvable by its own solution', async ({ page }) => {
            await page.evaluate(() => window.game.loadBuiltin(0));
            await solve(page);
            expect(await page.evaluate(() => window.game.isSolved())).toBe(true);
        });
    });
    // -----------------------------------------------------------------------
    // The course of twelve pictures
    // -----------------------------------------------------------------------
    test.describe('the course of twelve puzzles', () => {
        test('there are twelve built-in puzzles', async ({ page }) => {
            expect(await page.evaluate(() => window.PUZZLES.length)).toBe(12);
        });

        test('every puzzle has a name, a verse and a reference', async ({ page }) => {
            const list = await page.evaluate(() => window.PUZZLES.map((p) => ({
                name: p.name, verse: p.verse, ref: p.ref,
            })));
            for (const p of list) {
                expect(typeof p.name, JSON.stringify(p)).toBe('string');
                expect(p.name.length).toBeGreaterThan(0);
                expect(p.verse && p.verse.length, `${p.name} verse`).toBeGreaterThan(10);
                // A reference like "Psalm 119:105" or "1 Corinthians 1:18".
                expect(p.ref, `${p.name} reference`).toMatch(/^[1-3]?\s?[A-Z][a-z]+\s\d+:\d+$/);
            }
        });

        test('every puzzle is a square grid of 5, 10 or 15 cells', async ({ page }) => {
            const sizes = await page.evaluate(() => window.PUZZLES.map((p) => ({
                name: p.name, w: p.rows[0].length, h: p.rows.length,
                ragged: p.rows.some((r) => r.length !== p.rows[0].length),
                filled: p.rows.join('').split('').filter((c) => c === '#').length,
            })));
            for (const s of sizes) {
                expect(s.ragged, `${s.name} is rectangular`).toBe(false);
                expect(s.w, `${s.name} is square`).toBe(s.h);
                expect([5, 10, 15], `${s.name} size`).toContain(s.w);
                expect(s.filled, `${s.name} has filled cells`).toBeGreaterThan(0);
            }
        });

        test('the puzzles never get smaller as the course goes on', async ({ page }) => {
            const widths = await page.evaluate(() => window.PUZZLES.map((p) => p.rows[0].length));
            for (let i = 1; i < widths.length; i++) {
                expect(widths[i], `puzzle ${i + 1} is no smaller than ${i}`)
                    .toBeGreaterThanOrEqual(widths[i - 1]);
            }
        });

        test('no two puzzles share a name', async ({ page }) => {
            const names = await page.evaluate(() => window.PUZZLES.map((p) => p.name));
            expect(new Set(names).size).toBe(names.length);
        });

        test('every puzzle has exactly one solution', async ({ page }) => {
            const puzzles = await page.evaluate(() => window.PUZZLES.map((p) => ({
                name: p.name, rows: p.rows,
            })));
            for (const p of puzzles) {
                const { rowClues, colClues } = solver.cluesOf(p.rows);
                const found = solver.countSolutions(rowClues, colClues, 2);
                expect(found, `${p.name} has exactly one solution`).toBe(1);
            }
        });

        test('every puzzle can be solved by filling its own picture', async ({ page }) => {
            const n = await page.evaluate(() => window.PUZZLES.length);
            for (let i = 0; i < n; i++) {
                await page.evaluate((i) => window.game.loadBuiltin(i), i);
                await solve(page);
                const r = await page.evaluate(() => ({
                    solved: window.game.isSolved(), mistakes: window.game.mistakes(),
                    name: window.PUZZLES[window.game.puzzleIndex].name,
                }));
                expect(r.solved, `${r.name} solves`).toBe(true);
                expect(r.mistakes, `${r.name} has no mistakes`).toBe(0);
            }
        });
    });

    // -----------------------------------------------------------------------
    // Fitting the screen
    // -----------------------------------------------------------------------
    test.describe('fitting the screen', () => {
        async function measure(page) {
            return page.evaluate(() => {
                const c = document.getElementById('canvas');
                const r = c.getBoundingClientRect();
                return {
                    pxW: c.width, pxH: c.height,
                    cssW: Math.round(r.width), cssH: Math.round(r.height),
                    left: r.left, right: r.right, bottom: r.bottom,
                    winW: window.innerWidth, winH: window.innerHeight,
                    cell: window.game.CELL, ox: window.game.ORIGIN_X, oy: window.game.ORIGIN_Y,
                    cols: window.game.COLS, rows: window.game.ROWS,
                };
            });
        }

        test('the canvas pixel size matches its size on the page', async ({ page }) => {
            const m = await measure(page);
            expect(m.cssW).toBe(m.pxW);
            expect(m.cssH).toBe(m.pxH);
        });

        test('the canvas is exactly the gutters plus the grid', async ({ page }) => {
            const m = await measure(page);
            expect(m.pxW).toBe(m.ox + m.cols * m.cell);
            expect(m.pxH).toBe(m.oy + m.rows * m.cell);
        });

        test('the board fits across the window', async ({ page }) => {
            const m = await measure(page);
            expect(m.left).toBeGreaterThanOrEqual(-1);
            expect(m.right).toBeLessThanOrEqual(m.winW + 1);
        });

        test('the biggest puzzle still fits the window', async ({ page }) => {
            await page.evaluate(() => {
                const i = window.PUZZLES.findIndex((p) => p.rows.length === 15);
                window.game.loadBuiltin(i);
            });
            const m = await measure(page);
            expect(m.rows).toBe(15);
            expect(m.right).toBeLessThanOrEqual(m.winW + 1);
            expect(m.bottom).toBeLessThanOrEqual(m.winH + 1);
            expect(m.cell).toBeGreaterThan(8);
        });

        test('a narrow window gets a smaller board that still fits', async ({ page }) => {
            await page.evaluate(() => {
                const i = window.PUZZLES.findIndex((p) => p.rows.length === 15);
                window.game.loadBuiltin(i);
            });
            const wide = await measure(page);
            await page.setViewportSize({ width: 420, height: 760 });
            await page.waitForTimeout(200);
            const narrow = await measure(page);
            expect(narrow.cell).toBeLessThan(wide.cell);
            expect(narrow.right).toBeLessThanOrEqual(narrow.winW + 1);
            expect(narrow.pxW).toBeLessThanOrEqual(420);
        });

        test('the left gutter is wide enough for the longest row clue', async ({ page }) => {
            await page.evaluate(() => {
                const i = window.PUZZLES.findIndex((p) => p.rows.length === 15);
                window.game.loadBuiltin(i);
            });
            const m = await page.evaluate(() => {
                const g = window.game;
                const ctx = document.getElementById('canvas').getContext('2d');
                ctx.font = g.clueFont;
                let widest = 0;
                for (const clue of g.rowClues) {
                    widest = Math.max(widest, ctx.measureText(clue.join(' ')).width);
                }
                return { widest, ox: g.ORIGIN_X };
            });
            expect(m.ox).toBeGreaterThanOrEqual(m.widest);
        });

        test('the top gutter is tall enough for the longest column clue', async ({ page }) => {
            await page.evaluate(() => {
                const i = window.PUZZLES.findIndex((p) => p.rows.length === 15);
                window.game.loadBuiltin(i);
            });
            const m = await page.evaluate(() => {
                const g = window.game;
                const longest = Math.max(...g.colClues.map((c) => c.length));
                return { needed: longest * g.clueStep, oy: g.ORIGIN_Y };
            });
            expect(m.oy).toBeGreaterThanOrEqual(m.needed);
        });

        test('a click lands on the cell under the pointer on any board size', async ({ page }) => {
            await page.setViewportSize({ width: 480, height: 820 });
            await page.locator('#btn-start').click();
            await page.evaluate(() => {
                const i = window.PUZZLES.findIndex((p) => p.rows.length === 15);
                window.game.loadBuiltin(i);
            });
            await page.waitForTimeout(150);
            const g = await page.evaluate(() => ({
                cell: window.game.CELL, ox: window.game.ORIGIN_X, oy: window.game.ORIGIN_Y,
            }));
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.click(
                box.x + g.ox + g.cell * 7 + g.cell / 2,
                box.y + g.oy + g.cell * 9 + g.cell / 2);
            expect(await page.evaluate(() => window.game.grid[9][7])).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Levels: moving through the twelve
    // -----------------------------------------------------------------------
    test.describe('levels', () => {
        test('the HUD counts the puzzle out of twelve', async ({ page }) => {
            await expect(page.locator('#level')).toHaveText('1');
            await expect(page.locator('#level-total')).toHaveText('12');
            await expect(page.locator('#puzzle-name'))
                .toHaveText(await page.evaluate(() => window.PUZZLES[0].name));
        });

        test('next() moves to the next picture', async ({ page }) => {
            await page.evaluate(() => window.game.next());
            expect(await page.evaluate(() => window.game.puzzleIndex)).toBe(1);
            await expect(page.locator('#level')).toHaveText('2');
            await expect(page.locator('#puzzle-name'))
                .toHaveText(await page.evaluate(() => window.PUZZLES[1].name));
        });

        test('next() past the last picture wraps to the first', async ({ page }) => {
            await page.evaluate(() => window.game.loadBuiltin(window.PUZZLES.length - 1));
            await page.evaluate(() => window.game.next());
            expect(await page.evaluate(() => window.game.puzzleIndex)).toBe(0);
        });

        test('prev() from the first picture wraps to the last', async ({ page }) => {
            await page.evaluate(() => window.game.prev());
            const r = await page.evaluate(() => ({
                i: window.game.puzzleIndex, n: window.PUZZLES.length,
            }));
            expect(r.i).toBe(r.n - 1);
        });

        test('the N key loads the next picture, P the previous', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('n');
            expect(await page.evaluate(() => window.game.puzzleIndex)).toBe(1);
            await page.keyboard.press('n');
            expect(await page.evaluate(() => window.game.puzzleIndex)).toBe(2);
            await page.keyboard.press('p');
            expect(await page.evaluate(() => window.game.puzzleIndex)).toBe(1);
        });

        test('the Next and Previous buttons move through the course', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.locator('#btn-next').click();
            expect(await page.evaluate(() => window.game.puzzleIndex)).toBe(1);
            await page.locator('#btn-prev').click();
            expect(await page.evaluate(() => window.game.puzzleIndex)).toBe(0);
        });

        test('moving on gives a fresh, empty grid and new clues', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => window.game.toggleFill(0, 0));
            await page.evaluate(() => window.game.next());
            const r = await page.evaluate(() => ({
                anyFilled: window.game.grid.flat().some((c) => c !== 0),
                cols: window.game.COLS,
                clues: window.game.rowClues.length,
                state: window.game.state,
            }));
            expect(r.anyFilled).toBe(false);
            expect(r.clues).toBe(r.cols);
            expect(r.state).toBe('playing');
        });

        test('a bigger picture makes the grid bigger', async ({ page }) => {
            const small = await page.evaluate(() => window.game.COLS);
            await page.evaluate(() => {
                const i = window.PUZZLES.findIndex((p) => p.rows.length === 15);
                window.game.loadBuiltin(i);
            });
            const big = await page.evaluate(() => window.game.COLS);
            expect(small).toBe(5);
            expect(big).toBe(15);
        });
    });

    // -----------------------------------------------------------------------
    // The puzzle picker
    // -----------------------------------------------------------------------
    test.describe('the picker', () => {
        test('lists all twelve pictures by name', async ({ page }) => {
            const options = await page.locator('#puzzle-pick option').allTextContents();
            expect(options).toHaveLength(12);
            const names = await page.evaluate(() => window.PUZZLES.map((p) => p.name));
            for (let i = 0; i < names.length; i++) {
                expect(options[i]).toContain(names[i]);
            }
        });

        test('choosing a picture loads it', async ({ page }) => {
            await page.locator('#puzzle-pick').selectOption('6');
            const r = await page.evaluate(() => ({
                i: window.game.puzzleIndex, state: window.game.state,
            }));
            expect(r.i).toBe(6);
            expect(r.state).toBe('playing');
        });

        test('follows the puzzle when it changes elsewhere', async ({ page }) => {
            await page.evaluate(() => window.game.next());
            await expect(page.locator('#puzzle-pick')).toHaveValue('1');
        });

        test('ticks a picture once it has been solved', async ({ page }) => {
            await page.locator('#btn-start').click();
            await solve(page);
            const first = await page.locator('#puzzle-pick option').first().textContent();
            expect(first).toContain('✓');
        });
    });

    // -----------------------------------------------------------------------
    // Progress
    // -----------------------------------------------------------------------
    test.describe('progress', () => {
        test('nothing is solved to begin with', async ({ page }) => {
            expect(await page.evaluate(() => window.game.solved)).toEqual([]);
        });

        test('solving a picture records it', async ({ page }) => {
            await page.locator('#btn-start').click();
            await solve(page);
            const r = await page.evaluate(() => ({
                solved: window.game.solved,
                stored: localStorage.getItem('nonogram.solved'),
                name: window.PUZZLES[0].name,
            }));
            expect(r.solved).toEqual([r.name]);
            expect(JSON.parse(r.stored)).toEqual([r.name]);
        });

        test('solved pictures survive a reload', async ({ page }) => {
            await page.locator('#btn-start').click();
            await solve(page);
            const name = await page.evaluate(() => window.PUZZLES[0].name);
            await page.reload();
            expect(await page.evaluate(() => window.game.solved)).toEqual([name]);
        });

        test('solving the same picture twice records it once', async ({ page }) => {
            await page.locator('#btn-start').click();
            await solve(page);
            await page.evaluate(() => window.game.reset());
            await solve(page);
            expect(await page.evaluate(() => window.game.solved.length)).toBe(1);
        });

        test('the HUD shows how many of the twelve are solved', async ({ page }) => {
            await expect(page.locator('#solved-count')).toHaveText('0');
            await page.locator('#btn-start').click();
            await solve(page);
            await expect(page.locator('#solved-count')).toHaveText('1');
        });
    });

    // -----------------------------------------------------------------------
    // The win overlay
    // -----------------------------------------------------------------------
    test.describe('the win overlay', () => {
        test('names the picture and quotes its verse', async ({ page }) => {
            await page.locator('#btn-start').click();
            await solve(page);
            const p = await page.evaluate(() => window.PUZZLES[0]);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-sub')).toContainText(p.name);
            await expect(page.locator('#overlay-verse')).toContainText(p.ref);
        });

        test('its Next button moves on to the next picture', async ({ page }) => {
            await page.locator('#btn-start').click();
            await solve(page);
            await page.locator('#btn-next-puzzle').click();
            const r = await page.evaluate(() => ({
                i: window.game.puzzleIndex, state: window.game.state,
            }));
            expect(r.i).toBe(1);
            expect(r.state).toBe('playing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });
    });

    // -----------------------------------------------------------------------
    // Painting a run with the mouse
    // -----------------------------------------------------------------------
    test.describe('drag painting', () => {
        async function point(page, cx, cy) {
            const g = await page.evaluate(() => ({
                cell: window.game.CELL, ox: window.game.ORIGIN_X, oy: window.game.ORIGIN_Y,
            }));
            const box = await page.locator('#canvas').boundingBox();
            return {
                x: box.x + g.ox + g.cell * cx + g.cell / 2,
                y: box.y + g.oy + g.cell * cy + g.cell / 2,
            };
        }

        async function dragCells(page, from, to, button = 'left') {
            const a = await point(page, from[0], from[1]);
            const b = await point(page, to[0], to[1]);
            await page.mouse.move(a.x, a.y);
            await page.mouse.down({ button });
            await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
            await page.mouse.move(b.x, b.y);
            await page.mouse.up({ button });
        }

        test.beforeEach(async ({ page }) => {
            await page.locator('#btn-start').click();
            await load(page, ['.....', '.....', '.....', '.....', '.....']);
        });

        test('dragging across a row fills the whole run', async ({ page }) => {
            await dragCells(page, [0, 1], [3, 1]);
            expect(await page.evaluate(() => window.game.grid[1]))
                .toEqual([1, 1, 1, 1, 0]);
        });

        test('dragging down a column fills the whole run', async ({ page }) => {
            await dragCells(page, [2, 0], [2, 4]);
            expect(await page.evaluate(() => window.game.grid.map((r) => r[2])))
                .toEqual([1, 1, 1, 1, 1]);
        });

        test('dragging from a filled cell clears the run instead', async ({ page }) => {
            await page.evaluate(() => {
                for (let x = 0; x < 4; x++) window.game.setCell(x, 2, 1);
            });
            await dragCells(page, [0, 2], [3, 2]);
            expect(await page.evaluate(() => window.game.grid[2]))
                .toEqual([0, 0, 0, 0, 0]);
        });

        test('right-dragging marks the whole run', async ({ page }) => {
            await dragCells(page, [1, 3], [4, 3], 'right');
            expect(await page.evaluate(() => window.game.grid[3]))
                .toEqual([0, 2, 2, 2, 2]);
        });

        test('a plain click still toggles just one cell', async ({ page }) => {
            const p = await point(page, 2, 2);
            await page.mouse.click(p.x, p.y);
            const r = await page.evaluate(() => ({
                cell: window.game.grid[2][2],
                total: window.game.grid.flat().filter((c) => c === 1).length,
            }));
            expect(r).toEqual({ cell: 1, total: 1 });
        });
    });

});
