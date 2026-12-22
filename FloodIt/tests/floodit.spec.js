const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// The twelve levels, mirrored here so the tests pin the ladder rather than
// reading it back out of the game and agreeing with whatever it says.
const LADDER = [
    { size: 6, colors: 4, moves: 12 },
    { size: 8, colors: 4, moves: 14 },
    { size: 8, colors: 5, moves: 17 },
    { size: 10, colors: 5, moves: 20 },
    { size: 10, colors: 6, moves: 23 },
    { size: 12, colors: 5, moves: 24 },
    { size: 12, colors: 6, moves: 27 },
    { size: 14, colors: 5, moves: 27 },
    { size: 14, colors: 6, moves: 31 },
    { size: 16, colors: 6, moves: 35 },
    { size: 18, colors: 6, moves: 38 },
    { size: 20, colors: 6, moves: 43 },
];

/** Unifies the board bar its corner, then plays the one move that clears it. */
const CLEAR_BOARD = () => {
    const n = grid.length;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) grid[r][c] = 1;
    grid[0][0] = 0;
    pickColor(1);
};

/** Leaves the board unwinnable with a single move left, then spends it. */
const SPEND_LAST_MOVE = () => {
    const n = grid.length;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) grid[r][c] = (r + c) % 2;
    movesLeft = 1;
    pickColor(2); // a colour that is on neither square: cannot unify
};

test.describe('Flood It', () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            try { localStorage.clear(); } catch (e) { /* private mode */ }
        });
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Flood It', async ({ page }) => {
            await expect(page).toHaveTitle('Flood It');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText(/colour|color/i);
        });

        test('the run starts on level 1 of 12', async ({ page }) => {
            await expect(page.locator('#level')).toHaveText('1');
            await expect(page.locator('#level-count')).toHaveText('12');
        });

        test("moves-left shows level 1's budget before starting", async ({ page }) => {
            await expect(page.locator('#moves')).toHaveText('12');
            await expect(page.locator('#max-moves')).toHaveText('12');
        });

        test('the level line describes the board', async ({ page }) => {
            await expect(page.locator('#level-info')).toContainText('6');
            await expect(page.locator('#level-info')).toContainText('4');
        });

        test('best starts as em dash when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('—');
        });

        test('level 1 shows only its four colours', async ({ page }) => {
            await expect(page.locator('.swatch')).toHaveCount(4);
        });

        test('grid is 6x6 on level 1', async ({ page }) => {
            const dims = await page.evaluate(() => ({ rows: grid.length, cols: grid[0].length }));
            expect(dims).toEqual({ rows: 6, cols: 6 });
        });

        test('all grid values are valid colour indices for the level', async ({ page }) => {
            const ok = await page.evaluate(() =>
                grid.every((row) => row.every((v) => Number.isInteger(v) && v >= 0 && v < NCOLORS))
            );
            expect(ok).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // The twelve levels
    // -----------------------------------------------------------------------
    test.describe('the level ladder', () => {
        test('there are twelve levels', async ({ page }) => {
            await expect(page.evaluate(() => LEVELS.length)).resolves.toBe(12);
        });

        test('the ladder matches the published sizes, colours and budgets', async ({ page }) => {
            const got = await page.evaluate(() =>
                LEVELS.map((l) => ({ size: l.size, colors: l.colors, moves: l.moves }))
            );
            expect(got).toEqual(LADDER);
        });

        test('boards never shrink and budgets never fall as levels rise', async ({ page }) => {
            const got = await page.evaluate(() => LEVELS.map((l) => [l.size, l.moves]));
            for (let i = 1; i < got.length; i++) {
                expect(got[i][0]).toBeGreaterThanOrEqual(got[i - 1][0]);
                expect(got[i][1]).toBeGreaterThanOrEqual(got[i - 1][1]);
            }
        });

        test('the budget gets tighter relative to the work as levels rise', async ({ page }) => {
            // Slack as a fraction of the moves a plain greedy player needs:
            // generous early, demanding late.
            const slack = await page.evaluate(() => {
                const at = (n) => {
                    startLevel(n, 20261216);
                    return (maxMoves - greedyMoves()) / greedyMoves();
                };
                return { first: at(1), last: at(12) };
            });
            expect(slack.first).toBeGreaterThan(slack.last);
        });

        for (const [i, lvl] of LADDER.entries()) {
            test(`level ${i + 1} builds a ${lvl.size}x${lvl.size} board with ${lvl.colors} colours and ${lvl.moves} moves`, async ({ page }) => {
                const got = await page.evaluate((n) => {
                    startLevel(n, 4242);
                    return {
                        rows: grid.length,
                        cols: grid[0].length,
                        colors: NCOLORS,
                        moves: movesLeft,
                        max: maxMoves,
                        swatches: document.querySelectorAll('.swatch').length,
                        inRange: grid.every((row) => row.every((v) => v >= 0 && v < NCOLORS)),
                    };
                }, i + 1);
                expect(got).toEqual({
                    rows: lvl.size, cols: lvl.size, colors: lvl.colors,
                    moves: lvl.moves, max: lvl.moves, swatches: lvl.colors, inRange: true,
                });
            });
        }

        test('every level deals a board a plain greedy player can clear in budget', async ({ page }) => {
            const bad = await page.evaluate(() => {
                const out = [];
                for (let n = 1; n <= LEVELS.length; n++) {
                    for (const seed of [1, 2, 3, 99, 12345, 777777]) {
                        startLevel(n, seed);
                        const need = greedyMoves();
                        if (need > maxMoves) out.push({ level: n, seed, need, budget: maxMoves });
                    }
                }
                return out;
            });
            expect(bad).toEqual([]);
        });
    });

    // -----------------------------------------------------------------------
    // A whole run, played
    // -----------------------------------------------------------------------
    test.describe('playing the ladder through', () => {
        for (const seed of [99, 20261217, 7]) {
            test(`a plain greedy player clears all twelve levels from seed ${seed}`, async ({ page }) => {
                const out = await page.evaluate((s) => {
                    startGame(s);
                    let guard = 0;
                    while (state !== 'won' && guard++ < 1000) {
                        if (state === 'cleared') { advance(); continue; }
                        if (state !== 'running') break;
                        // Always take the colour that grows the region most this turn.
                        const cur = grid[0][0];
                        let bestColor = -1, bestGain = -1;
                        for (let c = 0; c < NCOLORS; c++) {
                            if (c === cur) continue;
                            const copy = grid.map((row) => row.slice());
                            floodFill(copy, cur, c);
                            const gain = regionSize(copy);
                            if (gain > bestGain) { bestGain = gain; bestColor = c; }
                        }
                        pickColor(bestColor);
                    }
                    return { state, level, movesUsed };
                }, seed);
                expect(out.state).toBe('won');
                expect(out.level).toBe(12);
                expect(out.movesUsed).toBeGreaterThan(100);
            });
        }
    });

    // -----------------------------------------------------------------------
    // Determinism
    // -----------------------------------------------------------------------
    test.describe('determinism', () => {
        test('same seed produces identical boards', async ({ page }) => {
            const a = await page.evaluate(() => { startGame(12345); return JSON.stringify(grid); });
            const b = await page.evaluate(() => { startGame(12345); return JSON.stringify(grid); });
            expect(a).toBe(b);
        });

        test('different seeds usually produce different boards', async ({ page }) => {
            const a = await page.evaluate(() => { startGame(1); return JSON.stringify(grid); });
            const b = await page.evaluate(() => { startGame(2); return JSON.stringify(grid); });
            expect(a).not.toBe(b);
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('Start button dismisses the overlay and sets running', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            await expect(page.evaluate(() => state)).resolves.toBe('running');
        });

        test('pressing a colour key starts the game', async ({ page }) => {
            await page.keyboard.press('1');
            await expect(page.evaluate(() => state)).resolves.toBe('running');
        });

        test('a fresh run begins on level 1 with the full budget', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.evaluate(() => ({ level, movesLeft }))).resolves.toEqual({ level: 1, movesLeft: 12 });
        });
    });

    // -----------------------------------------------------------------------
    // Region / flood colour helpers
    // -----------------------------------------------------------------------
    test.describe('region helpers', () => {
        test('floodColor equals the top-left tile', async ({ page }) => {
            await expect(page.evaluate(() => floodColor() === grid[0][0])).resolves.toBe(true);
        });

        test('regionSize is at least 1', async ({ page }) => {
            expect(await page.evaluate(() => regionSize())).toBeGreaterThanOrEqual(1);
        });

        test('a unified board reports the whole board and isWon', async ({ page }) => {
            const res = await page.evaluate(() => {
                startLevel(5, 1);
                for (let r = 0; r < grid.length; r++)
                    for (let c = 0; c < grid.length; c++) grid[r][c] = 3;
                return { size: regionSize(), cells: grid.length * grid.length, won: isWon() };
            });
            expect(res.size).toBe(res.cells);
            expect(res.won).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Picking a colour
    // -----------------------------------------------------------------------
    test.describe('picking a colour', () => {
        test('picking a new colour recolours the whole flood region', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startLevel(5, 7);
                const target = (grid[0][0] + 1) % NCOLORS;
                pickColor(target);
                return floodColor() === target;
            });
            expect(ok).toBe(true);
        });

        test('picking a new colour consumes exactly one move', async ({ page }) => {
            const delta = await page.evaluate(() => {
                startLevel(5, 7);
                const before = movesLeft;
                pickColor((grid[0][0] + 1) % NCOLORS);
                return before - movesLeft;
            });
            expect(delta).toBe(1);
        });

        test('picking the current flood colour is a no-op and costs no move', async ({ page }) => {
            const spent = await page.evaluate(() => {
                startLevel(5, 7);
                const before = movesLeft;
                pickColor(grid[0][0]);
                return before - movesLeft;
            });
            expect(spent).toBe(0);
        });

        test('a colour outside the level palette is ignored', async ({ page }) => {
            const res = await page.evaluate(() => {
                startLevel(1, 7);       // four colours
                const before = { moves: movesLeft, flood: floodColor() };
                pickColor(5);
                return { before, after: { moves: movesLeft, flood: floodColor() } };
            });
            expect(res.after).toEqual(res.before);
        });

        test('a move never shrinks the flood region', async ({ page }) => {
            const grew = await page.evaluate(() => {
                startLevel(5, 7);
                const before = regionSize();
                pickColor((grid[0][0] + 1) % NCOLORS);
                return regionSize() >= before;
            });
            expect(grew).toBe(true);
        });

        test('clicking a swatch applies that colour', async ({ page }) => {
            await page.evaluate(() => startLevel(5, 7));
            const target = await page.evaluate(() => (grid[0][0] + 1) % NCOLORS);
            await page.locator(`.swatch[data-color="${target}"]`).click();
            await expect(page.evaluate(() => floodColor())).resolves.toBe(target);
        });

        test('moves-left display updates in the DOM after a move', async ({ page }) => {
            await page.evaluate(() => { startLevel(5, 7); pickColor((grid[0][0] + 1) % NCOLORS); });
            await expect(page.locator('#moves')).toHaveText('22');
        });
    });

    // -----------------------------------------------------------------------
    // Picking a colour off the board itself
    // -----------------------------------------------------------------------
    test.describe('picking a colour from the board', () => {
        test('clicking a tile plays that tile colour', async ({ page }) => {
            await page.evaluate(() => startLevel(1, 7));
            const target = await page.evaluate(() => {
                // Find a tile whose colour differs from the flood colour.
                for (let r = 0; r < grid.length; r++)
                    for (let c = 0; c < grid.length; c++)
                        if (grid[r][c] !== grid[0][0]) return { r, c, color: grid[r][c] };
                return null;
            });
            expect(target).not.toBeNull();
            const box = await page.locator('#canvas').boundingBox();
            const n = await page.evaluate(() => grid.length);
            await page.mouse.click(
                box.x + ((target.c + 0.5) / n) * box.width,
                box.y + ((target.r + 0.5) / n) * box.height
            );
            await expect(page.evaluate(() => floodColor())).resolves.toBe(target.color);
        });

        test('clicking a tile of the flood colour costs no move', async ({ page }) => {
            await page.evaluate(() => startLevel(1, 7));
            const before = await page.evaluate(() => movesLeft);
            const box = await page.locator('#canvas').boundingBox();
            const n = await page.evaluate(() => grid.length);
            await page.mouse.click(box.x + (0.5 / n) * box.width, box.y + (0.5 / n) * box.height);
            await expect(page.evaluate(() => movesLeft)).resolves.toBe(before);
        });
    });

    // -----------------------------------------------------------------------
    // Clearing a level and moving on
    // -----------------------------------------------------------------------
    test.describe('clearing a level', () => {
        test('unifying the board clears the level rather than ending the game', async ({ page }) => {
            const s = await page.evaluate((clear) => { startLevel(1, 1); eval(`(${clear})()`); return state; },
                CLEAR_BOARD.toString());
            expect(s).toBe('cleared');
        });

        test('the overlay says the level is cleared and offers the next one', async ({ page }) => {
            await page.evaluate((clear) => { startLevel(1, 1); eval(`(${clear})()`); }, CLEAR_BOARD.toString());
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/cleared/i);
            await expect(page.locator('#btn-start')).toContainText(/next/i);
        });

        test('the next level is bigger and brings a fresh budget', async ({ page }) => {
            await page.evaluate((clear) => { startLevel(1, 1); eval(`(${clear})()`); }, CLEAR_BOARD.toString());
            await page.locator('#btn-start').click();
            await expect(page.evaluate(() => ({ level, size: grid.length, movesLeft, state })))
                .resolves.toEqual({ level: 2, size: 8, movesLeft: 14, state: 'running' });
        });

        test('the HUD and level line follow the new level', async ({ page }) => {
            await page.evaluate((clear) => { startLevel(2, 1); eval(`(${clear})()`); }, CLEAR_BOARD.toString());
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('3');
            await expect(page.locator('#max-moves')).toHaveText('17');
            await expect(page.locator('.swatch')).toHaveCount(5);
        });

        test('the N key moves on to the next level', async ({ page }) => {
            await page.evaluate((clear) => { startLevel(1, 1); eval(`(${clear})()`); }, CLEAR_BOARD.toString());
            await page.keyboard.press('n');
            await expect(page.evaluate(() => level)).resolves.toBe(2);
        });

        test('clearing the last level wins the whole run', async ({ page }) => {
            const res = await page.evaluate((clear) => {
                startLevel(12, 1);
                eval(`(${clear})()`);
                return { state, title: document.getElementById('overlay-title').textContent };
            }, CLEAR_BOARD.toString());
            expect(res.state).toBe('won');
            expect(res.title).toMatch(/all|complete|12/i);
        });

        test('the best level is stored and shown after a level is cleared', async ({ page }) => {
            await page.evaluate((clear) => { startLevel(3, 1); eval(`(${clear})()`); }, CLEAR_BOARD.toString());
            await expect(page.evaluate(() => localStorage.getItem('floodit-best-level'))).resolves.toBe('3');
            await expect(page.locator('#best')).toContainText('3');
        });

        test('a lower clear does not lower the stored best', async ({ page }) => {
            await page.evaluate((clear) => {
                startLevel(5, 1); eval(`(${clear})()`);
                startLevel(2, 1); eval(`(${clear})()`);
            }, CLEAR_BOARD.toString());
            await expect(page.evaluate(() => localStorage.getItem('floodit-best-level'))).resolves.toBe('5');
        });

        test('a stored best is shown on load', async ({ page }) => {
            // Added after the clearing script in beforeEach, so it survives the reload.
            await page.addInitScript(() => {
                try { localStorage.setItem('floodit-best-level', '9'); } catch (e) { /* private mode */ }
            });
            await page.reload();
            await expect(page.locator('#best')).toContainText('9');
        });
    });

    // -----------------------------------------------------------------------
    // Running out of moves
    // -----------------------------------------------------------------------
    test.describe('running out of moves', () => {
        test('spending the last move without unifying loses the level', async ({ page }) => {
            const s = await page.evaluate((spend) => { startLevel(3, 1); eval(`(${spend})()`); return state; },
                SPEND_LAST_MOVE.toString());
            expect(s).toBe('lost');
        });

        test('the overlay says out of moves and offers a retry', async ({ page }) => {
            await page.evaluate((spend) => { startLevel(3, 1); eval(`(${spend})()`); }, SPEND_LAST_MOVE.toString());
            await expect(page.locator('#overlay-title')).toContainText(/out of moves/i);
            await expect(page.locator('#btn-start')).toContainText(/retry/i);
        });

        test('moves cannot be spent once the level is lost', async ({ page }) => {
            const res = await page.evaluate((spend) => {
                startLevel(3, 1);
                eval(`(${spend})()`);
                const before = movesLeft;
                pickColor(3);
                return { before, after: movesLeft };
            }, SPEND_LAST_MOVE.toString());
            expect(res.after).toBe(res.before);
        });

        test('retrying replays the same level with a full budget and a new board', async ({ page }) => {
            const before = await page.evaluate((spend) => {
                startLevel(3, 1);
                eval(`(${spend})()`);
                return JSON.stringify(grid);
            }, SPEND_LAST_MOVE.toString());
            await page.locator('#btn-start').click();
            const after = await page.evaluate(() => ({ level, movesLeft, state, g: JSON.stringify(grid) }));
            expect(after.level).toBe(3);
            expect(after.movesLeft).toBe(17);
            expect(after.state).toBe('running');
            expect(after.g).not.toBe(before);
        });

        test('losing does not record a best level', async ({ page }) => {
            await page.evaluate((spend) => { startLevel(3, 1); eval(`(${spend})()`); }, SPEND_LAST_MOVE.toString());
            await expect(page.evaluate(() => localStorage.getItem('floodit-best-level'))).resolves.toBeNull();
            await expect(page.locator('#best')).toHaveText('—');
        });
    });

    // -----------------------------------------------------------------------
    // Restarting
    // -----------------------------------------------------------------------
    test.describe('restarting', () => {
        test('R starts the run again from level 1', async ({ page }) => {
            await page.evaluate(() => { startLevel(6, 1); pickColor((grid[0][0] + 1) % NCOLORS); });
            await page.keyboard.press('r');
            await expect(page.evaluate(() => ({ level, movesLeft, size: grid.length })))
                .resolves.toEqual({ level: 1, movesLeft: 12, size: 6 });
        });

        test('after winning the run the button starts a new one at level 1', async ({ page }) => {
            await page.evaluate((clear) => { startLevel(12, 1); eval(`(${clear})()`); }, CLEAR_BOARD.toString());
            await page.locator('#btn-start').click();
            await expect(page.evaluate(() => ({ level, state }))).resolves.toEqual({ level: 1, state: 'running' });
        });
    });

    // -----------------------------------------------------------------------
    // A board that fits the screen
    // -----------------------------------------------------------------------
    test.describe('fitting the screen', () => {
        const board = (page) => page.evaluate(() => {
            const c = document.getElementById('canvas');
            const r = c.getBoundingClientRect();
            return {
                w: c.width, h: c.height, cell: CELL, size: grid.length,
                left: r.left, right: r.right, cssW: Math.round(r.width),
                docW: document.documentElement.scrollWidth,
                winW: window.innerWidth, winH: window.innerHeight,
                docH: document.documentElement.scrollHeight,
            };
        });

        test('the canvas is square and exactly cell x grid', async ({ page }) => {
            const b = await board(page);
            expect(b.w).toBe(b.h);
            expect(b.w).toBe(b.cell * b.size);
        });

        test('the canvas pixel size matches its CSS size', async ({ page }) => {
            const b = await board(page);
            expect(b.cssW).toBe(b.w);
        });

        for (const vp of [{ width: 1280, height: 800 }, { width: 800, height: 600 }, { width: 390, height: 664 }, { width: 360, height: 560 }]) {
            test(`at ${vp.width}x${vp.height} the board fits and the page does not scroll sideways`, async ({ page }) => {
                await page.setViewportSize(vp);
                await page.evaluate(() => startLevel(12, 1)); // the biggest board
                await page.waitForTimeout(80);
                const b = await board(page);
                expect(b.left).toBeGreaterThanOrEqual(-1);
                expect(b.right).toBeLessThanOrEqual(b.winW + 1);
                expect(b.docW).toBeLessThanOrEqual(b.winW + 1);
                expect(b.cell).toBeGreaterThanOrEqual(12);
            });
        }

        test('a wide window gives a bigger board than a narrow one', async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.evaluate(() => startLevel(9, 1));
            await page.waitForTimeout(80);
            const wide = (await board(page)).cell;
            await page.setViewportSize({ width: 380, height: 700 });
            await page.waitForTimeout(80);
            const narrow = (await board(page)).cell;
            expect(wide).toBeGreaterThan(narrow);
        });

        test('the board grows back when the window grows again', async ({ page }) => {
            await page.setViewportSize({ width: 380, height: 700 });
            await page.evaluate(() => startLevel(9, 1));
            await page.waitForTimeout(80);
            const small = (await board(page)).cell;
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.waitForTimeout(80);
            expect((await board(page)).cell).toBeGreaterThan(small);
        });

        test('the cell size never leaves its bounds', async ({ page }) => {
            await page.setViewportSize({ width: 1600, height: 1200 });
            await page.evaluate(() => startLevel(1, 1));
            await page.waitForTimeout(80);
            expect((await board(page)).cell).toBeLessThanOrEqual(64);
        });

        test('moving up a level resizes the board for the new grid', async ({ page }) => {
            await page.setViewportSize({ width: 420, height: 740 });
            await page.evaluate(() => startLevel(1, 1));
            await page.waitForTimeout(80);
            const small = await board(page);
            await page.evaluate(() => startLevel(12, 1));
            await page.waitForTimeout(80);
            const big = await board(page);
            expect(small.size).toBe(6);
            expect(big.size).toBe(20);
            // Both boards fill the same window: the tiles shrink, the board does not.
            expect(big.w).toBe(big.cell * 20);
            expect(big.cell).toBeLessThan(small.cell);
            expect(big.right).toBeLessThanOrEqual(big.winW + 1);
            expect(big.w).toBeGreaterThan(small.w * 0.8);
        });

        test('the whole page fits a phone-sized window without scrolling', async ({ page }) => {
            await page.setViewportSize({ width: 390, height: 664 });
            await page.evaluate(() => startLevel(12, 1));
            await page.waitForTimeout(120);
            const b = await board(page);
            expect(b.docH).toBeLessThanOrEqual(b.winH + 1);
        });
    });
});
