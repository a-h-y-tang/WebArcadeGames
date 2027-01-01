const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// ---------------------------------------------------------------------------
// Helpers. The canvas renders 1:1 at the default viewport, so a cell centre in
// board coordinates doubles as a mouse position inside the canvas.
// ---------------------------------------------------------------------------
async function centre(page, r, c) {
    return page.evaluate(([r, c]) => cellCentre(r, c), [r, c]);
}

// Drag the mouse through a run of cells, laying (or lifting) a segment per step.
async function dragThrough(page, cells, options = {}) {
    const box = await page.locator('#canvas').boundingBox();
    const first = await centre(page, cells[0].r, cells[0].c);
    await page.mouse.move(box.x + first.x, box.y + first.y);
    await page.mouse.down(options);
    for (const cell of cells.slice(1)) {
        const p = await centre(page, cell.r, cell.c);
        await page.mouse.move(box.x + p.x, box.y + p.y);
    }
    await page.mouse.up(options);
}

// The generator's own loop, in travel order.
async function solutionLoop(page) {
    return page.evaluate(() => puzzle.loop.map((cell) => ({ r: cell.r, c: cell.c })));
}

// Lay the generator's whole loop without going through the mouse.
async function laySolution(page) {
    await page.evaluate(() => {
        clearRoute();
        for (const e of puzzle.edges) setEdgeAt(e.r, e.c, e.dir, true);
        finishMove();
    });
}

test.describe('Pearl of Great Price', () => {
    const errors = [];
    test.beforeEach(async ({ page }) => {
        errors.length = 0;
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        await page.goto(GAME_URL);
    });

    // -------------------------------------------------------------------
    // Initial state
    // -------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Pearl of Great Price', async ({ page }) => {
            await expect(page).toHaveTitle('Pearl of Great Price');
        });

        test('the parable is quoted on the page', async ({ page }) => {
            await expect(page.locator('#verse')).toContainText('Matthew 13:45');
            await expect(page.locator('#verse')).toContainText(/pearl of great price/i);
        });

        test('canvas is 460x460', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toHaveAttribute('width', '460');
            await expect(canvas).toHaveAttribute('height', '460');
        });

        test('loads with no page or console errors', async ({ page }) => {
            await page.waitForTimeout(200);
            expect(errors).toEqual([]);
        });

        test('the whole board fits inside the canvas', async ({ page }) => {
            const fits = await page.evaluate(() =>
                ORIGIN_X >= 0 && ORIGIN_Y >= 0 &&
                ORIGIN_X + cols * cellSize <= canvas.width + 0.001 &&
                ORIGIN_Y + rows * cellSize <= canvas.height + 0.001);
            expect(fits).toBe(true);
        });

        test('starts on the market road: 7x7', async ({ page }) => {
            expect(await page.evaluate(() => [cols, rows])).toEqual([7, 7]);
            expect(await page.evaluate(() => LEVELS[levelIndex].name)).toBe('Market road');
            await expect(page.locator('#level-label')).toHaveText('Market road');
        });

        test('three maps are offered, each larger than the last', async ({ page }) => {
            const sizes = await page.evaluate(() => LEVELS.map((l) => l.cols * l.rows));
            expect(sizes).toHaveLength(3);
            expect(sizes[0]).toBeLessThan(sizes[1]);
            expect(sizes[1]).toBeLessThan(sizes[2]);
        });

        test('no route is laid yet and nothing is solved', async ({ page }) => {
            expect(await page.evaluate(() => edgeCount())).toBe(0);
            expect(await page.evaluate(() => isSingleLoop())).toBe(false);
            expect(await page.evaluate(() => isSolved())).toBe(false);
        });

        test('the HUD counts pearls, road length and hints', async ({ page }) => {
            const total = await page.evaluate(() => puzzle.pearls.length);
            await expect(page.locator('#pearls')).toHaveText(`0 / ${total}`);
            await expect(page.locator('#road')).toHaveText('0');
            await expect(page.locator('#hints')).toHaveText('0');
        });

        test('the win overlay is hidden', async ({ page }) => {
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });
    });

    // -------------------------------------------------------------------
    // The generated map
    // -------------------------------------------------------------------
    test.describe('map generation', () => {
        test('the same seed always builds the same map', async ({ page }) => {
            const same = await page.evaluate(() =>
                JSON.stringify(buildPuzzle(9, 9, 0.8, 1234)) ===
                JSON.stringify(buildPuzzle(9, 9, 0.8, 1234)));
            expect(same).toBe(true);
        });

        test('different seeds build different maps', async ({ page }) => {
            const differ = await page.evaluate(() =>
                JSON.stringify(buildPuzzle(9, 9, 0.8, 1)) !==
                JSON.stringify(buildPuzzle(9, 9, 0.8, 2)));
            expect(differ).toBe(true);
        });

        test("the generator's road is one single closed loop", async ({ page }) => {
            await laySolution(page);
            expect(await page.evaluate(() => isSingleLoop())).toBe(true);
            const length = await page.evaluate(() => puzzle.loop.length);
            expect(await page.evaluate(() => edgeCount())).toBe(length);
        });

        test('the road travels every cell of its loop exactly once', async ({ page }) => {
            const loop = await solutionLoop(page);
            const keys = new Set(loop.map((cell) => `${cell.r},${cell.c}`));
            expect(keys.size).toBe(loop.length);
        });

        test('every step of the loop moves to a neighbouring cell', async ({ page }) => {
            const loop = await solutionLoop(page);
            const steps = loop.map((cell, i) => {
                const next = loop[(i + 1) % loop.length];
                return Math.abs(cell.r - next.r) + Math.abs(cell.c - next.c);
            });
            expect(steps.every((s) => s === 1)).toBe(true);
        });

        test('every pearl sits on the road', async ({ page }) => {
            const loop = await solutionLoop(page);
            const onLoop = new Set(loop.map((cell) => `${cell.r},${cell.c}`));
            const pearls = await page.evaluate(() => puzzle.pearls);
            expect(pearls.filter((p) => !onLoop.has(`${p.r},${p.c}`))).toEqual([]);
        });

        test("the generator's road passes every pearl lawfully", async ({ page }) => {
            await laySolution(page);
            const report = await page.evaluate(() =>
                puzzle.pearls.map((p) => ({ ...p, ok: pearlSatisfied(p.r, p.c), status: pearlStatus(p.r, p.c) })));
            expect(report.filter((p) => !p.ok)).toEqual([]);
            expect(report.every((p) => p.status === 'ok')).toBe(true);
        });

        test('the map offers both pale and dark pearls', async ({ page }) => {
            const kinds = await page.evaluate(() => puzzle.pearls.map((p) => p.kind));
            expect(kinds.filter((k) => k === 'white').length).toBeGreaterThanOrEqual(4);
            expect(kinds.filter((k) => k === 'black').length).toBeGreaterThanOrEqual(2);
            expect(kinds.every((k) => k === 'white' || k === 'black')).toBe(true);
        });

        test('pearls are spread over most of the board', async ({ page }) => {
            const span = await page.evaluate(() => {
                const rs = puzzle.pearls.map((p) => p.r), cs = puzzle.pearls.map((p) => p.c);
                return {
                    r: Math.max(...rs) - Math.min(...rs) + 1,
                    c: Math.max(...cs) - Math.min(...cs) + 1,
                    rows, cols,
                };
            });
            expect(span.r).toBeGreaterThanOrEqual(Math.ceil(0.7 * span.rows));
            expect(span.c).toBeGreaterThanOrEqual(Math.ceil(0.7 * span.cols));
        });

        test('the road is long enough to be worth travelling', async ({ page }) => {
            const report = await page.evaluate(() => ({ len: puzzle.loop.length, cells: cols * rows }));
            expect(report.len).toBeGreaterThanOrEqual(Math.round(0.35 * report.cells));
        });

        test('every level builds a lawful map across many seeds', async ({ page }) => {
            const failures = await page.evaluate(() => {
                const bad = [];
                for (let i = 0; i < LEVELS.length; i++) {
                    const level = LEVELS[i];
                    for (let seed = 1; seed <= 25; seed++) {
                        const p = buildPuzzle(level.cols, level.rows, level.keep, seed);
                        if (!p) { bad.push(`${level.name}/${seed}/none`); continue; }
                        installPuzzle(p);
                        for (const e of p.edges) setEdgeAt(e.r, e.c, e.dir, true);
                        if (!isSingleLoop()) bad.push(`${level.name}/${seed}/loop`);
                        if (!isSolved()) bad.push(`${level.name}/${seed}/unsolved`);
                        if (p.pearls.length < 8) bad.push(`${level.name}/${seed}/pearls`);
                        if (p.pearls.filter((x) => x.kind === 'black').length < 2)
                            bad.push(`${level.name}/${seed}/black`);
                        if (p.loop.length < Math.round(0.35 * level.cols * level.rows))
                            bad.push(`${level.name}/${seed}/short`);
                    }
                }
                return bad.slice(0, 5);
            });
            expect(failures).toEqual([]);
        });

        test('the map on screen is dealt quickly', async ({ page }) => {
            const ms = await page.evaluate(() => {
                const t0 = performance.now();
                newPuzzle(levelIndex);
                return performance.now() - t0;
            });
            expect(ms).toBeLessThan(4000);
        });

        test('the biggest map gives least away', async ({ page }) => {
            const keeps = await page.evaluate(() => LEVELS.map((l) => l.keep));
            expect(keeps[0]).toBeGreaterThanOrEqual(keeps[1]);
            expect(keeps[1]).toBeGreaterThan(keeps[2]);
            expect(keeps[2]).toBeLessThan(1);
        });

        test('smaller boards are given a bigger budget for counting roads', async ({ page }) => {
            const tries = await page.evaluate(() => LEVELS.map((l) => l.solveTries));
            expect(tries[0]).toBeGreaterThan(tries[1]);
            expect(tries[1]).toBeGreaterThan(tries[2]);
            expect(tries[2]).toBeGreaterThan(0);
        });
    });

    // -------------------------------------------------------------------
    // How many roads fit a map
    // -------------------------------------------------------------------
    test.describe('counting the roads that fit', () => {
        test('the generator\u2019s own road is one of them', async ({ page }) => {
            const found = await page.evaluate(() => countRoads(puzzle, 2).roads);
            expect(found).toBeGreaterThanOrEqual(1);
        });

        test('a map with no pearls lets many roads through, up to the limit asked for', async ({ page }) => {
            const report = await page.evaluate(() => ({
                two: countRoads({ cols: 5, rows: 5, pearls: [] }, 2).roads,
                three: countRoads({ cols: 5, rows: 5, pearls: [] }, 3).roads,
            }));
            expect(report).toEqual({ two: 2, three: 3 });
        });

        test('a board too small for any road at all admits none', async ({ page }) => {
            const roads = await page.evaluate(() => countRoads({ cols: 1, rows: 4, pearls: [] }, 2).roads);
            expect(roads).toBe(0);
        });

        test('a road it counts obeys the pearls', async ({ page }) => {
            // The one road that fits the market road map must be the one the
            // generator drew, so laying that road wins.
            const unique = await page.evaluate(() => puzzle.roads === 1);
            expect(unique).toBe(true);
            await laySolution(page);
            expect(await page.evaluate(() => isSolved())).toBe(true);
        });

        test('the market road always has exactly one road that fits', async ({ page }) => {
            const roads = await page.evaluate(() => {
                const out = [];
                for (let seed = 1; seed <= 6; seed++) {
                    const level = LEVELS[0];
                    const map = buildPuzzle(level.cols, level.rows, level.keep, seed, level.solveTries);
                    out.push({ roads: map.roads, counted: countRoads(map, 2).roads });
                }
                return out;
            });
            for (const row of roads) expect(row).toEqual({ roads: 1, counted: 1 });
        });

        test('most trade route maps are found to have a single road too', async ({ page }) => {
            test.setTimeout(30_000);
            const roads = await page.evaluate(() => {
                const level = LEVELS[1];
                const out = [];
                for (let seed = 1; seed <= 4; seed++)
                    out.push(buildPuzzle(level.cols, level.rows, level.keep, seed, level.solveTries).roads);
                return out;
            });
            expect(roads.filter((r) => r === 1).length).toBeGreaterThanOrEqual(2);
        });

        test('a map is only called single-roaded once that has been counted', async ({ page }) => {
            const report = await page.evaluate(() => {
                const level = LEVELS[0];
                const quick = buildPuzzle(level.cols, level.rows, level.keep, 5);   // no counting asked for
                return { quick: quick.roads, live: puzzle.roads };
            });
            expect(report.quick).toBeNull();
            expect(report.live).toBe(1);
        });

        test('the status line says so when only one road fits', async ({ page }) => {
            await expect(page.locator('#status')).toContainText(/one road fits/i);
        });
    });

    // -------------------------------------------------------------------
    // Pure rules, checked on hand-built boards
    // -------------------------------------------------------------------
    test.describe('rules', () => {
        // A board with no pearls, so the rule helpers can be poked at directly.
        async function blank(page, size = 5) {
            await page.evaluate((size) => {
                installPuzzle({ cols: size, rows: size, pearls: [], loop: [], edges: [] });
            }, size);
        }

        // Lay a run of cells as segments, straight from the rules layer.
        async function lay(page, cells) {
            await page.evaluate((cells) => {
                for (let i = 0; i + 1 < cells.length; i++) {
                    const [r1, c1] = cells[i], [r2, c2] = cells[i + 1];
                    const dir = r2 > r1 ? 'D' : r2 < r1 ? 'U' : c2 > c1 ? 'R' : 'L';
                    setEdgeAt(r1, c1, dir, true);
                }
                finishMove();
            }, cells);
        }

        test('a cell with no segments is empty, one segment is a loose end', async ({ page }) => {
            await blank(page);
            expect(await page.evaluate(() => cellType(2, 2))).toBe('empty');
            await lay(page, [[2, 2], [2, 3]]);
            expect(await page.evaluate(() => degreeAt(2, 2))).toBe(1);
            expect(await page.evaluate(() => cellType(2, 2))).toBe('bad');
        });

        test('two opposite segments run straight, two at right angles turn', async ({ page }) => {
            await blank(page);
            await lay(page, [[2, 1], [2, 2], [2, 3]]);
            expect(await page.evaluate(() => cellType(2, 2))).toBe('straight');
            await blank(page);
            await lay(page, [[1, 2], [2, 2], [2, 3]]);
            expect(await page.evaluate(() => cellType(2, 2))).toBe('turn');
        });

        test('four segments at one cell is a crossing, which is never lawful', async ({ page }) => {
            await blank(page);
            await page.evaluate(() => {
                for (const dir of ['U', 'D', 'L', 'R']) setEdgeAt(2, 2, dir, true);
                finishMove();
            });
            expect(await page.evaluate(() => degreeAt(2, 2))).toBe(4);
            expect(await page.evaluate(() => cellType(2, 2))).toBe('bad');
            expect(await page.evaluate(() => isSingleLoop())).toBe(false);
        });

        test('a closed ring of cells is a single loop', async ({ page }) => {
            await blank(page);
            await lay(page, [[1, 1], [1, 2], [2, 2], [2, 1], [1, 1]]);
            expect(await page.evaluate(() => isSingleLoop())).toBe(true);
            expect(await page.evaluate(() => edgeCount())).toBe(4);
        });

        test('an open path is not a loop', async ({ page }) => {
            await blank(page);
            await lay(page, [[1, 1], [1, 2], [2, 2]]);
            expect(await page.evaluate(() => isSingleLoop())).toBe(false);
        });

        test('two separate rings are not a single loop', async ({ page }) => {
            await blank(page, 7);
            await lay(page, [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]);
            await lay(page, [[4, 4], [4, 5], [5, 5], [5, 4], [4, 4]]);
            expect(await page.evaluate(() => edgeCount())).toBe(8);
            expect(await page.evaluate(() => isSingleLoop())).toBe(false);
        });

        test('a pale pearl must be run straight through', async ({ page }) => {
            await page.evaluate(() => installPuzzle({
                cols: 5, rows: 5, pearls: [{ r: 2, c: 2, kind: 'white' }], loop: [], edges: [],
            }));
            // Turned on: unlawful.
            await lay(page, [[1, 2], [2, 2], [2, 3]]);
            expect(await page.evaluate(() => pearlSatisfied(2, 2))).toBe(false);
            expect(await page.evaluate(() => pearlStatus(2, 2))).toBe('bad');
        });

        test('a pale pearl needs the road to turn on one side of it', async ({ page }) => {
            await page.evaluate(() => installPuzzle({
                cols: 5, rows: 5, pearls: [{ r: 2, c: 2, kind: 'white' }], loop: [], edges: [],
            }));
            // Straight through, both neighbours straight as well: unlawful.
            await lay(page, [[2, 0], [2, 1], [2, 2], [2, 3], [2, 4]]);
            expect(await page.evaluate(() => pearlSatisfied(2, 2))).toBe(false);
            expect(await page.evaluate(() => pearlStatus(2, 2))).toBe('bad');
            // Bend the road down one cell along: now lawful.
            await page.evaluate(() => {
                setEdgeAt(2, 3, 'R', false);
                setEdgeAt(2, 3, 'D', true);
                finishMove();
            });
            expect(await page.evaluate(() => cellType(2, 3))).toBe('turn');
            expect(await page.evaluate(() => pearlSatisfied(2, 2))).toBe(true);
            expect(await page.evaluate(() => pearlStatus(2, 2))).toBe('ok');
        });

        test('a dark pearl must be turned on', async ({ page }) => {
            await page.evaluate(() => installPuzzle({
                cols: 5, rows: 5, pearls: [{ r: 2, c: 2, kind: 'black' }], loop: [], edges: [],
            }));
            await lay(page, [[2, 1], [2, 2], [2, 3]]);
            expect(await page.evaluate(() => pearlSatisfied(2, 2))).toBe(false);
            expect(await page.evaluate(() => pearlStatus(2, 2))).toBe('bad');
        });

        test('a dark pearl needs the road to run straight on both sides of the turn', async ({ page }) => {
            await page.evaluate(() => installPuzzle({
                cols: 5, rows: 5, pearls: [{ r: 2, c: 2, kind: 'black' }], loop: [], edges: [],
            }));
            // Turned, but the road bends again straight away: unlawful.
            await lay(page, [[0, 2], [1, 2], [2, 2], [2, 3], [1, 3]]);
            expect(await page.evaluate(() => cellType(2, 2))).toBe('turn');
            expect(await page.evaluate(() => pearlSatisfied(2, 2))).toBe(false);
            expect(await page.evaluate(() => pearlStatus(2, 2))).toBe('bad');
            // Carry the road straight on instead: lawful.
            await page.evaluate(() => {
                setEdgeAt(1, 3, 'D', false);
                setEdgeAt(2, 3, 'R', true);
                finishMove();
            });
            expect(await page.evaluate(() => pearlSatisfied(2, 2))).toBe(true);
            expect(await page.evaluate(() => pearlStatus(2, 2))).toBe('ok');
        });

        test('a pearl the road has not reached is open, not broken', async ({ page }) => {
            await page.evaluate(() => installPuzzle({
                cols: 5, rows: 5,
                pearls: [{ r: 2, c: 2, kind: 'white' }, { r: 0, c: 0, kind: 'black' }],
                loop: [], edges: [],
            }));
            expect(await page.evaluate(() => pearlStatus(2, 2))).toBe('open');
            expect(await page.evaluate(() => pearlStatus(0, 0))).toBe('open');
            expect(await page.evaluate(() => pearlSatisfied(2, 2))).toBe(false);
        });

        test('a lawful loop that misses a pearl does not solve the map', async ({ page }) => {
            await page.evaluate(() => installPuzzle({
                cols: 5, rows: 5, pearls: [{ r: 4, c: 4, kind: 'white' }], loop: [], edges: [],
            }));
            await lay(page, [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]);
            expect(await page.evaluate(() => isSingleLoop())).toBe(true);
            expect(await page.evaluate(() => isSolved())).toBe(false);
        });

        test('segments outside the board are refused', async ({ page }) => {
            await blank(page);
            const before = await page.evaluate(() => edgeCount());
            await page.evaluate(() => {
                setEdgeAt(0, 0, 'U', true);
                setEdgeAt(0, 0, 'L', true);
                setEdgeAt(rows - 1, cols - 1, 'D', true);
                setEdgeAt(rows - 1, cols - 1, 'R', true);
                finishMove();
            });
            expect(await page.evaluate(() => edgeCount())).toBe(before);
        });

        test('a segment can be read from either of its two cells', async ({ page }) => {
            await blank(page);
            await page.evaluate(() => { setEdgeAt(2, 2, 'R', true); finishMove(); });
            expect(await page.evaluate(() => hasEdge(2, 2, 'R'))).toBe(true);
            expect(await page.evaluate(() => hasEdge(2, 3, 'L'))).toBe(true);
            await page.evaluate(() => { setEdgeAt(2, 3, 'L', false); finishMove(); });
            expect(await page.evaluate(() => hasEdge(2, 2, 'R'))).toBe(false);
        });
    });

    // -------------------------------------------------------------------
    // Laying the road with the mouse
    // -------------------------------------------------------------------
    test.describe('laying the road with the mouse', () => {
        test('dragging between two neighbouring cells lays a segment', async ({ page }) => {
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }]);
            expect(await page.evaluate(() => hasEdge(0, 0, 'R'))).toBe(true);
            expect(await page.evaluate(() => edgeCount())).toBe(1);
            await expect(page.locator('#road')).toHaveText('1');
        });

        test('one stroke lays a whole run of segments', async ({ page }) => {
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 1, c: 2 }]);
            expect(await page.evaluate(() => edgeCount())).toBe(3);
            expect(await page.evaluate(() => cellType(0, 1))).toBe('straight');
            expect(await page.evaluate(() => cellType(0, 2))).toBe('turn');
        });

        test('dragging back along the road lifts it again', async ({ page }) => {
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }]);
            expect(await page.evaluate(() => edgeCount())).toBe(2);
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }]);
            expect(await page.evaluate(() => edgeCount())).toBe(0);
        });

        test('a stroke that starts on the road erases, and keeps erasing', async ({ page }) => {
            await dragThrough(page, [{ r: 2, c: 0 }, { r: 2, c: 1 }, { r: 2, c: 2 }, { r: 2, c: 3 }]);
            expect(await page.evaluate(() => edgeCount())).toBe(3);
            await dragThrough(page, [{ r: 2, c: 1 }, { r: 2, c: 2 }, { r: 2, c: 3 }]);
            expect(await page.evaluate(() => edgeCount())).toBe(1);
            expect(await page.evaluate(() => hasEdge(2, 0, 'R'))).toBe(true);
        });

        test('the right mouse button always erases', async ({ page }) => {
            await dragThrough(page, [{ r: 3, c: 0 }, { r: 3, c: 1 }]);
            await dragThrough(page, [{ r: 3, c: 1 }, { r: 3, c: 2 }], { button: 'right' });
            expect(await page.evaluate(() => hasEdge(3, 1, 'R'))).toBe(false);
            await dragThrough(page, [{ r: 3, c: 0 }, { r: 3, c: 1 }], { button: 'right' });
            expect(await page.evaluate(() => edgeCount())).toBe(0);
        });

        test('a diagonal jump lays nothing', async ({ page }) => {
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 1, c: 1 }]);
            expect(await page.evaluate(() => edgeCount())).toBe(0);
        });

        test('a jump that skips a cell lays nothing', async ({ page }) => {
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 3 }]);
            expect(await page.evaluate(() => edgeCount())).toBe(0);
        });

        test('a jump off the board lays nothing and leaves the road sound', async ({ page }) => {
            const box = await page.locator('#canvas').boundingBox();
            const a = await centre(page, 0, 0);
            await page.mouse.move(box.x + a.x, box.y + a.y);
            await page.mouse.down();
            await page.mouse.move(box.x - 300, box.y - 300);
            await page.mouse.up();
            expect(await page.evaluate(() => edgeCount())).toBe(0);
            expect(errors).toEqual([]);
        });

        test('the pearl count in the HUD follows the road', async ({ page }) => {
            const total = await page.evaluate(() => puzzle.pearls.length);
            await expect(page.locator('#pearls')).toHaveText(`0 / ${total}`);
            await laySolution(page);
            await expect(page.locator('#pearls')).toHaveText(`${total} / ${total}`);
        });
    });

    // -------------------------------------------------------------------
    // Keyboard play
    // -------------------------------------------------------------------
    test.describe('keyboard play', () => {
        test('the arrow keys move the cursor over the board', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([2, 1]);
        });

        test('the cursor box stays hidden until a key is pressed', async ({ page }) => {
            expect(await page.evaluate(() => keyboardActive)).toBe(false);
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => keyboardActive)).toBe(true);
            await page.locator('#btn-new').click();
            expect(await page.evaluate(() => keyboardActive)).toBe(false);
        });

        test('the cursor stops at the edge of the board', async ({ page }) => {
            for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp');
            for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([0, 0]);
        });

        test('shift and an arrow lay a segment and step along it', async ({ page }) => {
            await page.keyboard.press('Shift+ArrowRight');
            expect(await page.evaluate(() => hasEdge(0, 0, 'R'))).toBe(true);
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([0, 1]);
            await page.keyboard.press('Shift+ArrowDown');
            expect(await page.evaluate(() => hasEdge(0, 1, 'D'))).toBe(true);
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([1, 1]);
            expect(await page.evaluate(() => edgeCount())).toBe(2);
        });

        test('shift and an arrow back along the road lifts the segment', async ({ page }) => {
            await page.keyboard.press('Shift+ArrowRight');
            await page.keyboard.press('Shift+ArrowLeft');
            expect(await page.evaluate(() => edgeCount())).toBe(0);
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([0, 0]);
        });

        test('shift and an arrow off the board does nothing', async ({ page }) => {
            await page.keyboard.press('Shift+ArrowUp');
            expect(await page.evaluate(() => edgeCount())).toBe(0);
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([0, 0]);
        });

        test('backspace lifts every segment at the cursor', async ({ page }) => {
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }]);
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => [cursor.r, cursor.c])).toEqual([0, 1]);
            await page.keyboard.press('Backspace');
            expect(await page.evaluate(() => edgeCount())).toBe(0);
        });

        test('R clears the road and N deals a new map', async ({ page }) => {
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }]);
            await page.keyboard.press('r');
            expect(await page.evaluate(() => edgeCount())).toBe(0);
            const before = await page.evaluate(() => JSON.stringify(puzzle.pearls));
            await page.keyboard.press('n');
            expect(await page.evaluate(() => JSON.stringify(puzzle.pearls))).not.toBe(before);
        });

        test('H asks for a hint', async ({ page }) => {
            await page.keyboard.press('h');
            expect(await page.evaluate(() => hintsUsed)).toBe(1);
            expect(await page.evaluate(() => edgeCount())).toBe(1);
        });
    });

    // -------------------------------------------------------------------
    // Buttons
    // -------------------------------------------------------------------
    test.describe('controls', () => {
        test('Clear Road lifts the road but keeps the same map', async ({ page }) => {
            const before = await page.evaluate(() => JSON.stringify(puzzle.pearls));
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }]);
            await page.locator('#btn-reset').click();
            expect(await page.evaluate(() => edgeCount())).toBe(0);
            expect(await page.evaluate(() => JSON.stringify(puzzle.pearls))).toBe(before);
        });

        test('New Map deals a fresh map and lifts the road', async ({ page }) => {
            const before = await page.evaluate(() => JSON.stringify(puzzle.pearls));
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }]);
            await page.locator('#btn-new').click();
            expect(await page.evaluate(() => edgeCount())).toBe(0);
            expect(await page.evaluate(() => JSON.stringify(puzzle.pearls))).not.toBe(before);
            expect(await page.evaluate(() => [cols, rows])).toEqual([7, 7]);
        });

        test('Hint lays one segment of the road and counts itself', async ({ page }) => {
            await page.locator('#btn-hint').click();
            expect(await page.evaluate(() => hintsUsed)).toBe(1);
            await expect(page.locator('#hints')).toHaveText('1');
            const ok = await page.evaluate(() => {
                const laid = [];
                for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                    if (c + 1 < cols && hasEdge(r, c, 'R')) laid.push(`${r},${c},R`);
                    if (r + 1 < rows && hasEdge(r, c, 'D')) laid.push(`${r},${c},D`);
                }
                const solution = new Set(puzzle.edges.map((e) => `${e.r},${e.c},${e.dir}`));
                return { count: laid.length, allInSolution: laid.every((k) => solution.has(k)) };
            });
            expect(ok).toEqual({ count: 1, allInSolution: true });
        });

        test('a hint lifts the player’s segments that clash with it', async ({ page }) => {
            // Put a wrong segment at the cell the next hint starts from.
            const wrong = await page.evaluate(() => {
                const next = nextHintEdge();
                const solution = new Set(puzzle.edges.map((e) => `${e.r},${e.c},${e.dir}`));
                // Name a segment the way the solution does: from its upper-left cell.
                const key = (r, c, dir) => (dir === 'R' || dir === 'D')
                    ? `${r},${c},${dir}`
                    : (dir === 'L' ? `${r},${c - 1},R` : `${r - 1},${c},D`);
                // Either end of the hint's own segment will do; a corner cell may
                // have no room for a wrong turn, so try the far end as well.
                const ends = [{ r: next.r, c: next.c }];
                ends.push(next.dir === 'R' ? { r: next.r, c: next.c + 1 } : { r: next.r + 1, c: next.c });
                for (const cell of ends)
                    for (const dir of ['R', 'D', 'L', 'U']) {
                        const inside = dir === 'R' ? cell.c + 1 < cols
                            : dir === 'L' ? cell.c > 0
                                : dir === 'D' ? cell.r + 1 < rows : cell.r > 0;
                        if (inside && !solution.has(key(cell.r, cell.c, dir))) {
                            setEdgeAt(cell.r, cell.c, dir, true);
                            finishMove();
                            return { r: cell.r, c: cell.c, dir };
                        }
                    }
                return null;
            });
            expect(wrong).not.toBeNull();
            await page.locator('#btn-hint').click();
            expect(await page.evaluate((w) => hasEdge(w.r, w.c, w.dir), wrong)).toBe(false);
            expect(await page.evaluate(() => edgeCount())).toBe(1);
        });

        test('hints can be asked for until the whole road is laid', async ({ page }) => {
            const length = await page.evaluate(() => puzzle.loop.length);
            for (let i = 0; i < length; i++) await page.locator('#btn-hint').click();
            expect(await page.evaluate(() => isSolved())).toBe(true);
            expect(await page.evaluate(() => hintsUsed)).toBe(length);
        });

        test('the map buttons switch to a bigger board', async ({ page }) => {
            await page.locator('.level-btn[data-level="2"]').click();
            expect(await page.evaluate(() => [cols, rows])).toEqual([11, 11]);
            await expect(page.locator('#level-label')).toHaveText(
                await page.evaluate(() => LEVELS[2].name));
            await expect(page.locator('.level-btn[data-level="2"]')).toHaveClass(/active/);
            expect(await page.evaluate(() => edgeCount())).toBe(0);
        });
    });

    // -------------------------------------------------------------------
    // Winning
    // -------------------------------------------------------------------
    test.describe('finding the pearl', () => {
        test('laying the whole road wins the map', async ({ page }) => {
            await laySolution(page);
            expect(await page.evaluate(() => isSolved())).toBe(true);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/pearl/i);
            await expect(page.locator('#status')).toHaveClass(/good/);
        });

        test('the road can be walked out with one stroke of the mouse', async ({ page }) => {
            const loop = await solutionLoop(page);
            await dragThrough(page, [...loop, loop[0]]);
            expect(await page.evaluate(() => isSolved())).toBe(true);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('a road left open does not win', async ({ page }) => {
            const edges = await page.evaluate(() => puzzle.edges.slice(0, -1));
            await page.evaluate((edges) => {
                clearRoute();
                for (const e of edges) setEdgeAt(e.r, e.c, e.dir, true);
                finishMove();
            }, edges);
            expect(await page.evaluate(() => isSingleLoop())).toBe(false);
            expect(await page.evaluate(() => isSolved())).toBe(false);
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('a won map cannot be scribbled on any further', async ({ page }) => {
            await laySolution(page);
            const count = await page.evaluate(() => edgeCount());
            await dragThrough(page, [{ r: 0, c: 0 }, { r: 0, c: 1 }]);
            const after = await page.evaluate(() => {
                hint();
                return { count: edgeCount(), solved, hints: hintsUsed };
            });
            expect(after).toEqual({ count, solved: true, hints: 0 });
        });

        test('the overlay button leads on to the next map', async ({ page }) => {
            await laySolution(page);
            await page.locator('#btn-next').click();
            expect(await page.evaluate(() => levelIndex)).toBe(1);
            expect(await page.evaluate(() => [cols, rows])).toEqual([9, 9]);
            expect(await page.evaluate(() => edgeCount())).toBe(0);
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('winning the last map offers another of the same size', async ({ page }) => {
            await page.locator('.level-btn[data-level="2"]').click();
            await laySolution(page);
            const before = await page.evaluate(() => JSON.stringify(puzzle.pearls));
            await page.locator('#btn-next').click();
            expect(await page.evaluate(() => levelIndex)).toBe(2);
            expect(await page.evaluate(() => JSON.stringify(puzzle.pearls))).not.toBe(before);
            expect(await page.evaluate(() => solved)).toBe(false);
        });

        test('solving the map draws it without error', async ({ page }) => {
            await laySolution(page);
            await page.waitForTimeout(100);
            expect(errors).toEqual([]);
        });
    });
});
