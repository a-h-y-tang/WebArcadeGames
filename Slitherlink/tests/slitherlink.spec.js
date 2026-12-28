const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const { countSolutions } = require('./count-solutions');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const EMPTY = 0;
const LINE = 1;
const CROSS = 2;

/** Draw every edge of the current level's solution. */
async function applySolution(page) {
    await page.evaluate(() => {
        for (const key of LEVELS[level].solution) setEdge(key, 1);
    });
}

test.describe('Slitherlink', () => {
    test.beforeEach(async ({ page }) => {
        // Every test gets a fresh browser context, so storage starts empty.
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Slitherlink', async ({ page }) => {
            await expect(page).toHaveTitle(/Slitherlink/i);
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('state starts as ready', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('ready');
        });

        test('there are twelve levels', async ({ page }) => {
            expect(await page.evaluate(() => LEVELS.length)).toBe(12);
        });

        test('one level button exists per level', async ({ page }) => {
            const n = await page.evaluate(() => LEVELS.length);
            await expect(page.locator('.level-btn')).toHaveCount(n);
        });

        test('moves start at zero', async ({ page }) => {
            await expect(page.locator('#moves')).toHaveText('0');
        });

        test('best shows an em dash when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('—');
        });

        test('board is drawn behind the overlay', async ({ page }) => {
            const blank = await page.evaluate(() => {
                const c = document.createElement('canvas');
                c.width = canvas.width;
                c.height = canvas.height;
                return c.toDataURL();
            });
            const drawn = await page.evaluate(() => canvas.toDataURL());
            expect(drawn).not.toBe(blank);
        });
    });

    // -----------------------------------------------------------------
    // Level data integrity
    // -----------------------------------------------------------------
    test.describe('level definitions', () => {
        test('every level has a clue grid matching its dimensions', async ({ page }) => {
            const bad = await page.evaluate(() => LEVELS.filter((L) =>
                L.clues.length !== L.rows || L.clues.some((row) => row.length !== L.cols)).length);
            expect(bad).toBe(0);
        });

        test('clues are null or 0..3', async ({ page }) => {
            const bad = await page.evaluate(() => LEVELS.filter((L) => L.clues.some((row) =>
                row.some((v) => v !== null && !(Number.isInteger(v) && v >= 0 && v <= 3)))).length);
            expect(bad).toBe(0);
        });

        test('every level has at least one clue', async ({ page }) => {
            const bad = await page.evaluate(() => LEVELS.filter((L) =>
                L.clues.every((row) => row.every((v) => v === null))).length);
            expect(bad).toBe(0);
        });

        test('every solution edge key is inside its grid', async ({ page }) => {
            const bad = await page.evaluate(() => LEVELS.filter((L) => L.solution.some((k) => {
                const [t, r, c] = k.split(':');
                const rr = +r, cc = +c;
                if (t === 'H') return !(rr >= 0 && rr <= L.rows && cc >= 0 && cc < L.cols);
                if (t === 'V') return !(rr >= 0 && rr < L.rows && cc >= 0 && cc <= L.cols);
                return true;
            })).length);
            expect(bad).toBe(0);
        });

        test('levels grow in size', async ({ page }) => {
            const sizes = await page.evaluate(() => LEVELS.map((L) => L.rows * L.cols));
            for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
        });

        test('every level solution solves that level', async ({ page }) => {
            const failures = await page.evaluate(() => {
                const bad = [];
                for (let i = 0; i < LEVELS.length; i++) {
                    startGame(i);
                    for (const key of LEVELS[i].solution) setEdge(key, 1);
                    if (!isSolved()) bad.push(i);
                }
                return bad;
            });
            expect(failures).toEqual([]);
        });
    });

    // -----------------------------------------------------------------
    // Starting a game
    // -----------------------------------------------------------------
    test.describe('starting', () => {
        test('clicking start hides the overlay and begins play', async ({ page }) => {
            await page.click('#btn-start');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('pressing Space starts the game', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('a level button starts that level', async ({ page }) => {
            await page.locator('.level-btn').nth(2).click();
            expect(await page.evaluate(() => level)).toBe(2);
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('starting clears the board and the move counter', async ({ page }) => {
            await page.click('#btn-start');
            await page.evaluate(() => cycleEdge('H:0:0'));
            await page.evaluate(() => startGame(0));
            expect(await page.evaluate(() => moves)).toBe(0);
            expect(await page.evaluate(() => edgeState('H:0:0'))).toBe(0);
        });

        test('level name is shown in the HUD', async ({ page }) => {
            await page.click('#btn-start');
            const name = await page.evaluate(() => LEVELS[level].name);
            await expect(page.locator('#level')).toHaveText(name);
        });
    });

    // -----------------------------------------------------------------
    // Edge editing
    // -----------------------------------------------------------------
    test.describe('edges', () => {
        test.beforeEach(async ({ page }) => {
            await page.click('#btn-start');
        });

        test('all edges start empty', async ({ page }) => {
            const nonEmpty = await page.evaluate(() =>
                allEdgeKeys().filter((k) => edgeState(k) !== 0).length);
            expect(nonEmpty).toBe(0);
        });

        test('edge count matches the grid dimensions', async ({ page }) => {
            const [n, rows, cols] = await page.evaluate(() =>
                [allEdgeKeys().length, LEVELS[level].rows, LEVELS[level].cols]);
            expect(n).toBe((rows + 1) * cols + rows * (cols + 1));
        });

        test('cycling goes empty -> line -> cross -> empty', async ({ page }) => {
            const seq = await page.evaluate(() => {
                const out = [];
                for (let i = 0; i < 3; i++) { cycleEdge('H:0:0'); out.push(edgeState('H:0:0')); }
                return out;
            });
            expect(seq).toEqual([LINE, CROSS, EMPTY]);
        });

        test('cycling backwards goes empty -> cross -> line -> empty', async ({ page }) => {
            const seq = await page.evaluate(() => {
                const out = [];
                for (let i = 0; i < 3; i++) { cycleEdge('V:0:0', true); out.push(edgeState('V:0:0')); }
                return out;
            });
            expect(seq).toEqual([2, 1, 0]);
        });

        test('each cycle counts as one move', async ({ page }) => {
            await page.evaluate(() => { cycleEdge('H:0:0'); cycleEdge('H:0:1'); cycleEdge('H:0:1'); });
            await expect(page.locator('#moves')).toHaveText('3');
        });

        test('cycling an unknown edge is ignored', async ({ page }) => {
            const before = await page.evaluate(() => moves);
            await page.evaluate(() => cycleEdge('H:99:99'));
            expect(await page.evaluate(() => moves)).toBe(before);
        });

        test('edges cannot be changed before the game starts', async ({ page }) => {
            await page.evaluate(() => startGame(0));
            await page.evaluate(() => { state = 'ready'; });
            await page.evaluate(() => cycleEdge('H:0:0'));
            expect(await page.evaluate(() => edgeState('H:0:0'))).toBe(0);
        });

        test('reset clears every edge but keeps the level', async ({ page }) => {
            await page.evaluate(() => { cycleEdge('H:0:0'); cycleEdge('H:0:1'); resetBoard(); });
            const nonEmpty = await page.evaluate(() =>
                allEdgeKeys().filter((k) => edgeState(k) !== 0).length);
            expect(nonEmpty).toBe(0);
            expect(await page.evaluate(() => moves)).toBe(0);
        });
    });

    // -----------------------------------------------------------------
    // Rules: clues, degrees, loops
    // -----------------------------------------------------------------
    test.describe('rules', () => {
        test.beforeEach(async ({ page }) => {
            await page.evaluate(() => startGame(0));
        });

        test('lines around a cell counts only line edges, not crosses', async ({ page }) => {
            const n = await page.evaluate(() => {
                setEdge('H:0:0', 1);
                setEdge('V:0:0', 1);
                setEdge('V:0:1', 2);
                return linesAroundCell(0, 0);
            });
            expect(n).toBe(2);
        });

        test('a cell with no clue is never unsatisfied', async ({ page }) => {
            const ok = await page.evaluate(() => {
                const L = LEVELS[level];
                for (let r = 0; r < L.rows; r++) {
                    for (let c = 0; c < L.cols; c++) {
                        if (L.clues[r][c] === null && clueStatus(r, c) !== 'blank') return false;
                    }
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('clue status reports under, ok and over', async ({ page }) => {
            const res = await page.evaluate(() => {
                // find a clue of value 1 or more
                const L = LEVELS[level];
                let target = null;
                for (let r = 0; r < L.rows && !target; r++) {
                    for (let c = 0; c < L.cols; c++) {
                        if (L.clues[r][c] === 1) { target = [r, c]; break; }
                    }
                }
                const [r, c] = target;
                const under = clueStatus(r, c);
                setEdge(`H:${r}:${c}`, 1);
                const ok = clueStatus(r, c);
                setEdge(`V:${r}:${c}`, 1);
                const over = clueStatus(r, c);
                return { under, ok, over };
            });
            expect(res).toEqual({ under: 'under', ok: 'ok', over: 'over' });
        });

        test('dot degree counts incident line edges', async ({ page }) => {
            const d = await page.evaluate(() => {
                setEdge('H:1:0', 1); // dot(1,0) - dot(1,1)
                setEdge('V:0:0', 1); // dot(0,0) - dot(1,0)
                setEdge('V:1:0', 2); // cross, must not count
                return [dotDegree(1, 0), dotDegree(0, 0)];
            });
            expect(d).toEqual([2, 1]);
        });

        test('an empty board is not a single loop', async ({ page }) => {
            expect(await page.evaluate(() => isSingleLoop())).toBe(false);
        });

        test('an open path is not a single loop', async ({ page }) => {
            const res = await page.evaluate(() => {
                setEdge('H:0:0', 1);
                setEdge('V:0:0', 1);
                return isSingleLoop();
            });
            expect(res).toBe(false);
        });

        test('a single small square is a loop', async ({ page }) => {
            const res = await page.evaluate(() => {
                for (const k of ['H:0:0', 'H:1:0', 'V:0:0', 'V:0:1']) setEdge(k, 1);
                return isSingleLoop();
            });
            expect(res).toBe(true);
        });

        test('two disjoint squares are not a single loop', async ({ page }) => {
            const res = await page.evaluate(() => {
                for (const k of ['H:0:0', 'H:1:0', 'V:0:0', 'V:0:1']) setEdge(k, 1);
                for (const k of ['H:2:2', 'H:3:2', 'V:2:2', 'V:2:3']) setEdge(k, 1);
                return isSingleLoop();
            });
            expect(res).toBe(false);
        });

        test('a dot with three lines is not a single loop', async ({ page }) => {
            const res = await page.evaluate(() => {
                for (const k of ['H:0:0', 'H:1:0', 'V:0:0', 'V:0:1']) setEdge(k, 1);
                setEdge('H:0:1', 1); // extra line off dot(0,1)
                return isSingleLoop();
            });
            expect(res).toBe(false);
        });

        test('a loop that ignores the clues is not a solution', async ({ page }) => {
            const res = await page.evaluate(() => {
                for (const k of ['H:0:0', 'H:1:0', 'V:0:0', 'V:0:1']) setEdge(k, 1);
                return { loop: isSingleLoop(), solved: isSolved() };
            });
            expect(res.loop).toBe(true);
            expect(res.solved).toBe(false);
        });

        test('crosses do not affect solving', async ({ page }) => {
            await applySolution(page);
            const solved = await page.evaluate(() => {
                for (const k of allEdgeKeys()) if (edgeState(k) === 0) setEdge(k, 2);
                return isSolved();
            });
            expect(solved).toBe(true);
        });

        test('removing one solution edge un-solves the puzzle', async ({ page }) => {
            await applySolution(page);
            const solved = await page.evaluate(() => {
                setEdge(LEVELS[level].solution[0], 0);
                return isSolved();
            });
            expect(solved).toBe(false);
        });
    });

    // -----------------------------------------------------------------
    // Winning
    // -----------------------------------------------------------------
    test.describe('winning', () => {
        test.beforeEach(async ({ page }) => {
            await page.evaluate(() => startGame(0));
        });

        test('completing the loop wins the game', async ({ page }) => {
            await page.evaluate(() => {
                const sol = LEVELS[level].solution;
                for (let i = 0; i < sol.length - 1; i++) setEdge(sol[i], 1);
                cycleEdge(sol[sol.length - 1]); // final user move
            });
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toHaveText(/solved/i);
        });

        test('a won board cannot be edited further', async ({ page }) => {
            await page.evaluate(() => {
                const sol = LEVELS[level].solution;
                for (let i = 0; i < sol.length - 1; i++) setEdge(sol[i], 1);
                cycleEdge(sol[sol.length - 1]);
            });
            const key = await page.evaluate(() =>
                allEdgeKeys().find((k) => edgeState(k) === 0));
            await page.evaluate((k) => cycleEdge(k), key);
            expect(await page.evaluate((k) => edgeState(k), key)).toBe(0);
        });

        test('winning stores a best move count', async ({ page }) => {
            await page.evaluate(() => {
                const sol = LEVELS[level].solution;
                for (const k of sol) cycleEdge(k);
            });
            expect(await page.evaluate(() => state)).toBe('won');
            const least = await page.evaluate(() => LEVELS[0].solution.length);
            await expect(page.locator('#best')).toHaveText(String(least));
            await page.reload();
            await expect(page.locator('#best')).toHaveText(String(least));
        });

        test('a worse run does not overwrite the best', async ({ page }) => {
            await page.evaluate(() => { for (const k of LEVELS[level].solution) cycleEdge(k); });
            const best = await page.locator('#best').textContent();
            await page.evaluate(() => {
                startGame(0);
                for (let i = 0; i < 3; i++) cycleEdge('H:0:0');
                for (const k of LEVELS[level].solution) cycleEdge(k);
            });
            expect(await page.evaluate(() => state)).toBe('won');
            expect(await page.evaluate(() => moves)).toBe(Number(best) + 3);
            await expect(page.locator('#best')).toHaveText(best);
        });

        test('the start button advances to the next level after a win', async ({ page }) => {
            await page.evaluate(() => { for (const k of LEVELS[level].solution) cycleEdge(k); });
            await page.click('#btn-start');
            expect(await page.evaluate(() => level)).toBe(1);
            expect(await page.evaluate(() => state)).toBe('playing');
        });
    });

    // -----------------------------------------------------------------
    // Keyboard shortcuts
    // -----------------------------------------------------------------
    test.describe('keyboard', () => {
        test('R restarts the current level', async ({ page }) => {
            await page.evaluate(() => startGame(1));
            await page.evaluate(() => cycleEdge('H:0:0'));
            await page.keyboard.press('r');
            expect(await page.evaluate(() => level)).toBe(1);
            expect(await page.evaluate(() => moves)).toBe(0);
            expect(await page.evaluate(() => edgeState('H:0:0'))).toBe(0);
        });

        test('N moves to the next level', async ({ page }) => {
            await page.evaluate(() => startGame(0));
            await page.keyboard.press('n');
            expect(await page.evaluate(() => level)).toBe(1);
        });

        test('N wraps around at the last level', async ({ page }) => {
            await page.evaluate(() => startGame(LEVELS.length - 1));
            await page.keyboard.press('n');
            expect(await page.evaluate(() => level)).toBe(0);
        });
    });

    // -----------------------------------------------------------------
    // Pointer mapping
    // -----------------------------------------------------------------
    test.describe('pointer', () => {
        test.beforeEach(async ({ page }) => {
            await page.evaluate(() => startGame(0));
        });

        test('a point on the top-left horizontal edge maps to H:0:0', async ({ page }) => {
            const key = await page.evaluate(() => {
                const p = dotPoint(0, 0);
                const q = dotPoint(0, 1);
                return pointerToEdge((p.x + q.x) / 2, p.y);
            });
            expect(key).toBe('H:0:0');
        });

        test('a point on the left vertical edge maps to V:0:0', async ({ page }) => {
            const key = await page.evaluate(() => {
                const p = dotPoint(0, 0);
                const q = dotPoint(1, 0);
                return pointerToEdge(p.x, (p.y + q.y) / 2);
            });
            expect(key).toBe('V:0:0');
        });

        test('a point far from the grid maps to nothing', async ({ page }) => {
            expect(await page.evaluate(() => pointerToEdge(-100, -100))).toBe(null);
        });

        test('every solution edge round-trips through its midpoint', async ({ page }) => {
            const bad = await page.evaluate(() => LEVELS[level].solution.filter((k) => {
                const m = edgeMidpoint(k);
                return pointerToEdge(m.x, m.y) !== k;
            }));
            expect(bad).toEqual([]);
        });

        test('clicking the canvas draws a line on the nearest edge', async ({ page }) => {
            const box = await page.locator('#canvas').boundingBox();
            const m = await page.evaluate(() => edgeMidpoint('H:0:0'));
            await page.mouse.click(box.x + m.x, box.y + m.y);
            expect(await page.evaluate(() => edgeState('H:0:0'))).toBe(1);
        });

        test('right-clicking the canvas marks a cross', async ({ page }) => {
            const box = await page.locator('#canvas').boundingBox();
            const m = await page.evaluate(() => edgeMidpoint('V:0:0'));
            await page.mouse.click(box.x + m.x, box.y + m.y, { button: 'right' });
            expect(await page.evaluate(() => edgeState('V:0:0'))).toBe(2);
        });
    });

    // -----------------------------------------------------------------
    // Rendering
    // -----------------------------------------------------------------
    test.describe('rendering', () => {
        test('drawing a line changes the canvas', async ({ page }) => {
            await page.evaluate(() => startGame(0));
            const before = await page.evaluate(() => canvas.toDataURL());
            await page.evaluate(() => cycleEdge('H:0:0'));
            const after = await page.evaluate(() => canvas.toDataURL());
            expect(after).not.toBe(before);
        });

        test('every level renders without throwing', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.evaluate(() => {
                for (let i = 0; i < LEVELS.length; i++) { startGame(i); render(); }
            });
            expect(errors).toEqual([]);
        });

        test('the remaining-clue counter drops to zero when solved', async ({ page }) => {
            await page.evaluate(() => startGame(0));
            const total = await page.locator('#remaining').textContent();
            expect(Number(total)).toBeGreaterThan(0);
            await applySolution(page);
            await page.evaluate(() => updateHUD());
            await expect(page.locator('#remaining')).toHaveText('0');
        });
    });

    // -----------------------------------------------------------------
    // The puzzles are fair
    // -----------------------------------------------------------------
    test.describe('fair puzzles', () => {
        test('the counting check itself is right', () => {
            // Known counts of simple loops on 1x1 to 4x4 blank grids.
            const blank = (n) => Array.from({ length: n }, () => Array(n).fill(null));
            expect([1, 2, 3, 4].map((n) => countSolutions(blank(n)))).toEqual([1, 13, 213, 9349]);
        });

        test('every puzzle has exactly one solution', async ({ page }) => {
            const grids = await page.evaluate(() => LEVELS.map((L) => L.clues));
            expect(grids.map(countSolutions)).toEqual(grids.map(() => 1));
        });

        test('every puzzle can be finished by reasoning, and gets harder', async ({ page }) => {
            const res = await page.evaluate(() => LEVELS.map((L) => {
                const out = SlitherSolver.solve(L.clues);
                const lines = Object.keys(out.marks || {}).filter((k) => out.marks[k] === LINE).sort();
                return { solved: out.solved, same: lines.join() === [...L.solution].sort().join(), trials: out.trials };
            }));
            for (const r of res) expect(r).toMatchObject({ solved: true, same: true });
            for (let i = 1; i < res.length; i++) expect(res[i].trials).toBeGreaterThanOrEqual(res[i - 1].trials);
        });

        test('the loop reaches all four sides of every board', async ({ page }) => {
            const bad = await page.evaluate(() => LEVELS.filter((L) => ![
                L.solution.some((k) => k.startsWith('H:0:')),
                L.solution.some((k) => k.startsWith(`H:${L.rows}:`)),
                L.solution.some((k) => /^V:\d+:0$/.test(k)),
                L.solution.some((k) => k.startsWith('V:') && k.endsWith(`:${L.cols}`)),
            ].every(Boolean)).map((L) => L.name));
            expect(bad).toEqual([]);
        });

        test('names are all different', async ({ page }) => {
            expect(await page.evaluate(() => new Set(LEVELS.map((L) => L.name)).size)).toBe(12);
        });
    });

    // -----------------------------------------------------------------
    // Drawing by dragging
    // -----------------------------------------------------------------
    test.describe('dragging', () => {
        test.beforeEach(async ({ page }) => { await page.evaluate(() => startGame(0)); });

        /** Drags the mouse through a list of dots. */
        async function dragDots(page, dots, opts = {}) {
            const box = await page.locator('#canvas').boundingBox();
            const pts = await page.evaluate((ds) => ds.map(([r, c]) => dotPoint(r, c)), dots);
            await page.mouse.move(box.x + pts[0].x, box.y + pts[0].y);
            await page.mouse.down({ button: opts.button || 'left' });
            for (const p of pts.slice(1)) await page.mouse.move(box.x + p.x, box.y + p.y, { steps: opts.steps || 6 });
            if (!opts.hold) await page.mouse.up({ button: opts.button || 'left' });
        }
        const lines = (page) => page.evaluate(() => allEdgeKeys().filter((k) => edgeState(k) === LINE).sort());

        test('dragging along the dots draws a line on every edge passed', async ({ page }) => {
            await dragDots(page, [[0, 0], [0, 2], [2, 2]]);
            expect(await lines(page)).toEqual(['H:0:0', 'H:0:1', 'V:0:2', 'V:1:2']);
            await expect(page.locator('#moves')).toHaveText('4');
        });

        test('a drag faster than the mouse reports still leaves no gaps', async ({ page }) => {
            await dragDots(page, [[0, 0], [0, 4]], { steps: 1 });
            expect(await lines(page)).toEqual(['H:0:0', 'H:0:1', 'H:0:2', 'H:0:3']);
        });

        test('sliding back takes the last piece off again', async ({ page }) => {
            await dragDots(page, [[0, 0], [0, 3], [0, 1]]);
            expect(await lines(page)).toEqual(['H:0:0']);
            await expect(page.locator('#moves')).toHaveText('1');
        });

        test('dragging along a line that is already there rubs it out', async ({ page }) => {
            await dragDots(page, [[0, 0], [0, 3]]);
            await dragDots(page, [[0, 0], [0, 2]]);
            expect(await lines(page)).toEqual(['H:0:2']);
        });

        test('dragging with the right button marks blocked edges', async ({ page }) => {
            await dragDots(page, [[1, 0], [1, 2]], { button: 'right' });
            expect(await page.evaluate(() => [edgeState('H:1:0'), edgeState('H:1:1')])).toEqual([CROSS, CROSS]);
        });

        test('a whole drag is one undo', async ({ page }) => {
            await dragDots(page, [[0, 0], [0, 3], [2, 3]]);
            await page.keyboard.press('z');
            expect(await lines(page)).toEqual([]);
        });

        test('the loop can be finished with a drag', async ({ page }) => {
            const dots = await page.evaluate(() => {
                // Walk round the solution, dot by dot.
                const left = new Set(LEVELS[0].solution);
                const first = [...left][0].split(':').map(Number);
                const path = [[first[1], first[2]]];
                while (left.size) {
                    const [r, c] = path[path.length - 1];
                    const [k, to] = [[`H:${r}:${c}`, [r, c + 1]], [`H:${r}:${c - 1}`, [r, c - 1]],
                        [`V:${r}:${c}`, [r + 1, c]], [`V:${r - 1}:${c}`, [r - 1, c]]].find(([e]) => left.has(e));
                    left.delete(k);
                    path.push(to);
                }
                return path;
            });
            await dragDots(page, dots);
            expect(await page.evaluate(() => state)).toBe('won');
        });

        test('the middle mouse button does nothing', async ({ page }) => {
            const box = await page.locator('#canvas').boundingBox();
            const m = await page.evaluate(() => edgeMidpoint('H:0:0'));
            await page.mouse.click(box.x + m.x, box.y + m.y, { button: 'middle' });
            expect(await page.evaluate(() => edgeState('H:0:0'))).toBe(EMPTY);
        });
    });

    // -----------------------------------------------------------------
    // Undo and restart
    // -----------------------------------------------------------------
    test.describe('undo', () => {
        test.beforeEach(async ({ page }) => { await page.evaluate(() => startGame(0)); });

        test('undo steps back one mark at a time', async ({ page }) => {
            await page.evaluate(() => { cycleEdge('H:0:0'); cycleEdge('H:0:0'); cycleEdge('V:0:0'); });
            await page.click('#btn-undo');
            expect(await page.evaluate(() => [edgeState('H:0:0'), edgeState('V:0:0')])).toEqual([CROSS, EMPTY]);
            await page.keyboard.press('Control+z');
            expect(await page.evaluate(() => edgeState('H:0:0'))).toBe(LINE);
        });

        test('undo is off when there is nothing to undo', async ({ page }) => {
            await expect(page.locator('#btn-undo')).toBeDisabled();
            await page.evaluate(() => cycleEdge('H:0:0'));
            await expect(page.locator('#btn-undo')).toBeEnabled();
        });

        test('a restart can be undone', async ({ page }) => {
            await page.evaluate(() => { cycleEdge('H:0:0'); cycleEdge('V:0:0'); });
            await page.click('#btn-restart');
            await expect(page.locator('#moves')).toHaveText('0');
            await page.click('#btn-undo');
            expect(await page.evaluate(() => [edgeState('H:0:0'), edgeState('V:0:0')])).toEqual([LINE, LINE]);
            await expect(page.locator('#moves')).toHaveText('2');
        });
    });

    // -----------------------------------------------------------------
    // Hints
    // -----------------------------------------------------------------
    test.describe('hints', () => {
        test.beforeEach(async ({ page }) => { await page.evaluate(() => startGame(0)); });

        test('a hint makes one correct mark and says why', async ({ page }) => {
            await page.click('#btn-hint');
            const res = await page.evaluate(() => allEdgeKeys().filter((k) => edgeState(k) !== EMPTY)
                .map((k) => (edgeState(k) === LINE) === LEVELS[0].solution.includes(k)));
            expect(res).toEqual([true]);
            expect((await page.locator('#message').textContent()).length).toBeGreaterThan(20);
        });

        test('hints alone finish every puzzle', async ({ page }) => {
            test.setTimeout(60_000);
            const res = await page.evaluate(() => LEVELS.map((L, i) => {
                startGame(i);
                let n = 0;
                while (state === 'playing' && n++ < 400) {
                    hint();
                    const wrong = allEdgeKeys().find((k) => edges[k] && (edges[k] === LINE) !== L.solution.includes(k));
                    if (wrong) return `level ${i + 1} hint ${n} marked ${wrong} wrongly`;
                }
                return state;
            }));
            expect(res).toEqual(res.map(() => 'won'));
        });

        test('a wrong mark is cleared before anything else', async ({ page }) => {
            const key = await page.evaluate(() => {
                const wrong = allEdgeKeys().find((k) => !LEVELS[0].solution.includes(k));
                cycleEdge(wrong);
                hint();
                return wrong;
            });
            expect(await page.evaluate((k) => edgeState(k), key)).toBe(EMPTY);
            await expect(page.locator('#message')).toContainText(/not part of the loop/);
        });

        test('a hint can be undone', async ({ page }) => {
            await page.keyboard.press('h');
            await page.keyboard.press('z');
            expect(await page.evaluate(() => allEdgeKeys().every((k) => edgeState(k) === EMPTY))).toBe(true);
        });

        test('a solve that used a hint does not set the best', async ({ page }) => {
            await page.evaluate(() => {
                hint();
                for (const k of LEVELS[0].solution) while (state === 'playing' && edgeState(k) !== LINE) cycleEdge(k);
            });
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#best')).toHaveText('—');
            await expect(page.locator('.level-btn').first()).toHaveClass(/done/);
        });
    });

    // -----------------------------------------------------------------
    // Telling the player where they stand
    // -----------------------------------------------------------------
    test.describe('messages', () => {
        test('a closed loop with numbers still wrong is explained', async ({ page }) => {
            await page.evaluate(() => {
                startGame(0);
                for (const k of ['H:0:0', 'H:1:0', 'V:0:0', 'V:0:1']) cycleEdge(k);
            });
            await expect(page.locator('#message')).toContainText(/closed/);
        });

        test('all numbers right without one loop is explained', async ({ page }) => {
            const found = await page.evaluate(() => {
                // Add a stray line somewhere no clue can see it.
                for (let i = 0; i < LEVELS.length; i++) {
                    startGame(i);
                    const L = LEVELS[i];
                    const stray = allEdgeKeys().find((k) => {
                        if (L.solution.includes(k)) return false;
                        const [t, r, c] = k.split(':').map((x, j) => (j ? Number(x) : x));
                        const cells = t === 'H' ? [[r - 1, c], [r, c]] : [[r, c - 1], [r, c]];
                        return cells.every(([a, b]) => clueValue(a, b) === null);
                    });
                    if (!stray) continue;
                    cycleEdge(stray);
                    for (const k of L.solution) cycleEdge(k);
                    return state;
                }
                return null;
            });
            expect(found).toBe('playing');
            await expect(page.locator('#remaining')).toHaveText('0');
            await expect(page.locator('#message')).toContainText(/one closed loop/);
        });
    });

    // -----------------------------------------------------------------
    // Keyboard play and stray keys
    // -----------------------------------------------------------------
    test.describe('keyboard play', () => {
        test('arrows move between dots and W A S D draw from them', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([1, 1]);
            for (const k of ['w', 'a', 's', 'd']) await page.keyboard.press(k);
            expect(await page.evaluate(() => ['V:0:1', 'H:1:0', 'V:1:1', 'H:1:1'].map(edgeState)))
                .toEqual([LINE, LINE, LINE, LINE]);
        });

        test('the dot cannot leave the board', async ({ page }) => {
            await page.keyboard.press('Space');
            for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); }
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([4, 4]);
        });

        test('holding a key does not run through levels', async ({ page }) => {
            await page.evaluate(() => startGame(0));
            await page.keyboard.down('n');
            for (let i = 0; i < 4; i++) await page.keyboard.down('n');
            await page.keyboard.up('n');
            expect(await page.evaluate(() => level)).toBe(1);
        });

        test('browser shortcuts such as Ctrl+R do not touch the board', async ({ page }) => {
            const kept = await page.evaluate(() => {
                startGame(0);
                cycleEdge('H:0:0');
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true }));
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', metaKey: true, bubbles: true }));
                return [level, edgeState('H:0:0')];
            });
            expect(kept).toEqual([0, LINE]);
        });

        test('Space cannot skip the finished loop before the panel shows', async ({ page }) => {
            await page.evaluate(() => {
                startGame(0);
                for (const k of LEVELS[0].solution) cycleEdge(k);
            });
            await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true })));
            expect(await page.evaluate(() => [state, level])).toEqual(['won', 0]);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [state, level])).toEqual(['playing', 1]);
        });

        test('Space goes on to the next level even after a level button was clicked', async ({ page }) => {
            await page.locator('.level-btn').nth(2).click();
            await page.evaluate(() => { for (const k of LEVELS[2].solution) cycleEdge(k); });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => level)).toBe(3);
        });
    });

    // -----------------------------------------------------------------
    // Progress is kept
    // -----------------------------------------------------------------
    test.describe('saving', () => {
        test('a half-done board survives a reload', async ({ page }) => {
            await page.locator('.level-btn').nth(3).click();
            await page.evaluate(() => { cycleEdge('H:0:0'); cycleEdge('V:0:0', true); });
            await page.reload();
            expect(await page.evaluate(() => level)).toBe(3);
            await page.click('#btn-start');
            expect(await page.evaluate(() => [edgeState('H:0:0'), edgeState('V:0:0'), moves])).toEqual([LINE, CROSS, 2]);
        });

        test('looking at another level does not lose the board', async ({ page }) => {
            await page.locator('.level-btn').nth(0).click();
            await page.evaluate(() => cycleEdge('H:0:0'));
            await page.locator('.level-btn').nth(1).click();
            expect(await page.evaluate(() => moves)).toBe(0);
            await page.locator('.level-btn').nth(0).click();
            expect(await page.evaluate(() => edgeState('H:0:0'))).toBe(LINE);
        });

        test('solved levels keep their tick, and reopen empty', async ({ page }) => {
            await page.evaluate(() => { startGame(1); for (const k of LEVELS[1].solution) cycleEdge(k); });
            await page.reload();
            await expect(page.locator('.level-btn').nth(1)).toHaveClass(/done/);
            await expect(page.locator('.level-btn').nth(0)).not.toHaveClass(/done/);
            await page.locator('.level-btn').nth(1).click();
            expect(await page.evaluate(() => allEdgeKeys().every((k) => edgeState(k) === EMPTY))).toBe(true);
        });

        test('spoiled saves are ignored', async ({ page }) => {
            for (const bad of ['nonsense', 'null', '{"last":99,"boards":7}',
                '{"last":0,"boards":{"First Steps":{"marks":"9","moves":"x"}},"best":5,"solved":3}']) {
                const errors = [];
                page.removeAllListeners('pageerror');
                page.on('pageerror', (e) => errors.push(e.message));
                await page.evaluate((v) => localStorage.setItem('slitherlink-save', v), bad);
                await page.reload();
                await page.click('#btn-start');
                await page.evaluate(() => cycleEdge('H:0:0'));
                expect(errors).toEqual([]);
                expect(await page.evaluate(() => [state, moves])).toEqual(['playing', 1]);
            }
        });

        test('the game works with storage blocked', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.reload();
            await page.click('#btn-start');
            await page.evaluate(() => { for (const k of LEVELS[0].solution) cycleEdge(k); });
            expect(await page.evaluate(() => state)).toBe('won');
            expect(errors).toEqual([]);
        });
    });

    // -----------------------------------------------------------------
    // Fitting the window
    // -----------------------------------------------------------------
    test.describe('any screen', () => {
        const sizes = [[320, 568], [360, 740], [390, 664], [768, 1024], [1024, 768],
            [1280, 720], [1920, 1080], [568, 320], [664, 390], [844, 390]];
        for (const [width, height] of sizes) {
            test(`everything fits ${width}x${height}`, async ({ page }) => {
                await page.setViewportSize({ width, height });
                for (const i of [0, 10, 11]) {
                    await page.evaluate((n) => startGame(n), i);
                    await page.waitForTimeout(60);
                    const m = await page.evaluate(() => {
                        const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
                        const a = dotPoint(0, 0);
                        const z = dotPoint(rows, cols);
                        return {
                            boxes: [canvas, ...document.querySelectorAll('.level-btn, #toolbar button, #hud, #controls-hint, #controls-hint kbd')].map(box),
                            inside: a.x > 0 && a.y > 0 && z.x < canvas.clientWidth && z.y < canvas.clientHeight,
                            cell,
                            scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
                        };
                    });
                    for (const [l, t, r, b] of m.boxes) {
                        expect(l).toBeGreaterThanOrEqual(0);
                        expect(t).toBeGreaterThanOrEqual(0);
                        expect(r).toBeLessThanOrEqual(width + 0.5);
                        expect(b).toBeLessThanOrEqual(height + 0.5);
                    }
                    expect(m.inside).toBe(true);
                    expect(m.scroll[0]).toBeLessThanOrEqual(width);
                    expect(m.scroll[1]).toBeLessThanOrEqual(height);
                    expect(m.cell).toBeGreaterThan(22);
                }
            });
        }

        test('resizing mid-puzzle keeps the board and the clicks true', async ({ page }) => {
            await page.evaluate(() => { startGame(5); cycleEdge('H:0:0'); });
            await page.setViewportSize({ width: 500, height: 640 });
            await page.waitForTimeout(80);
            const box = await page.locator('#canvas').boundingBox();
            const m = await page.evaluate(() => edgeMidpoint('V:6:7'));
            await page.mouse.click(box.x + m.x, box.y + m.y);
            expect(await page.evaluate(() => [edgeState('H:0:0'), edgeState('V:6:7')])).toEqual([LINE, LINE]);
        });
    });
});
