const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Wipe the board and detach the active piece so a test can build an exact
// board state. Mirrors the direct-manipulation seam the other games use.
async function clearBoard(page) {
    await page.evaluate(() => {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) board[r][c] = null;
        }
        piece = null;
    });
}

test.describe('Twelve Foundations (Columns)', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Twelve Foundations', async ({ page }) => {
            await expect(page).toHaveTitle('Twelve Foundations');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts to press a key', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('Press');
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('level starts at 1', async ({ page }) => {
            await expect(page.locator('#level')).toHaveText('1');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('the canvas keeps the shape of the well and its side panel', async ({ page }) => {
            const r = await page.evaluate(() => {
                const b = canvas.getBoundingClientRect();
                return { ratio: b.width / b.height, want: WORLD_W / WORLD_H, wellW: WELL_W, cols: COLS * CELL };
            });
            expect(Math.abs(r.ratio - r.want)).toBeLessThan(0.02);
            expect(r.wellW).toBe(r.cols);
        });

        test('state is idle before starting', async ({ page }) => {
            const s = await page.evaluate(() => state);
            expect(s).toBe('idle');
        });

        test('board is ROWS×COLS and empty', async ({ page }) => {
            const info = await page.evaluate(() => {
                let allNull = true;
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < COLS; c++) if (board[r][c] !== null) allNull = false;
                }
                return { rows: board.length, cols: board[0].length, ROWS, COLS, allNull };
            });
            expect(info.rows).toBe(info.ROWS);
            expect(info.cols).toBe(info.COLS);
            expect(info.allNull).toBe(true);
        });

        test('no active piece at idle', async ({ page }) => {
            const p = await page.evaluate(() => piece);
            expect(p).toBeNull();
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('Space dismisses overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the down arrow dismisses overlay', async ({ page }) => {
            await page.keyboard.press('ArrowDown');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start button dismisses overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('state is running after start', async ({ page }) => {
            await page.keyboard.press('Space');
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('a group spawns at the top centre column with three colours', async ({ page }) => {
            await page.keyboard.press('Space');
            const info = await page.evaluate(() => ({
                col: piece.col,
                row: piece.row,
                spawn: SPAWN_COL,
                len: piece.cells.length,
                inRange: piece.cells.every(c => c >= 0 && c < NUM_COLORS),
            }));
            expect(info.col).toBe(info.spawn);
            expect(info.row).toBe(0);
            expect(info.len).toBe(3);
            expect(info.inRange).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Moving the group
    // -----------------------------------------------------------------------
    test.describe('moving the group', () => {
        test('ArrowRight moves the group right', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { piece.col = 2; piece.row = 4; });
            await page.keyboard.press('ArrowRight');
            const col = await page.evaluate(() => piece.col);
            expect(col).toBe(3);
        });

        test('ArrowLeft moves the group left', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { piece.col = 2; piece.row = 4; });
            await page.keyboard.press('ArrowLeft');
            const col = await page.evaluate(() => piece.col);
            expect(col).toBe(1);
        });

        test('the group cannot move past the left wall', async ({ page }) => {
            await page.keyboard.press('Space');
            const col = await page.evaluate(() => {
                piece.col = 0;
                piece.row = 4;
                const ok = movePiece(-1);
                return { col: piece.col, ok };
            });
            expect(col.col).toBe(0);
            expect(col.ok).toBe(false);
        });

        test('the group cannot move past the right wall', async ({ page }) => {
            await page.keyboard.press('Space');
            const res = await page.evaluate(() => {
                piece.col = COLS - 1;
                piece.row = 4;
                const ok = movePiece(1);
                return { col: piece.col, ok, max: COLS - 1 };
            });
            expect(res.col).toBe(res.max);
            expect(res.ok).toBe(false);
        });

        test('the group cannot move into a filled cell', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                piece = { col: 3, row: 5, cells: [0, 1, 2] };
                board[6][2] = 4; // block the middle of the destination column
                const ok = movePiece(-1);
                return { col: piece.col, ok };
            });
            expect(res.col).toBe(3);
            expect(res.ok).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Cycling colours
    // -----------------------------------------------------------------------
    test.describe('cycling colours', () => {
        test('cycle moves the bottom colour to the top', async ({ page }) => {
            await page.keyboard.press('Space');
            const cells = await page.evaluate(() => {
                piece.cells = [1, 2, 3];
                cyclePiece();
                return piece.cells.slice();
            });
            expect(cells).toEqual([3, 1, 2]);
        });

        test('ArrowUp cycles the group', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { piece.cells = [1, 2, 3]; });
            await page.keyboard.press('ArrowUp');
            const cells = await page.evaluate(() => piece.cells.slice());
            expect(cells).toEqual([3, 1, 2]);
        });

        test('cycling three times returns to the original order', async ({ page }) => {
            await page.keyboard.press('Space');
            const cells = await page.evaluate(() => {
                piece.cells = [1, 2, 3];
                cyclePiece();
                cyclePiece();
                cyclePiece();
                return piece.cells.slice();
            });
            expect(cells).toEqual([1, 2, 3]);
        });
    });

    // -----------------------------------------------------------------------
    // Dropping & gravity
    // -----------------------------------------------------------------------
    test.describe('dropping and gravity', () => {
        test('soft drop moves the group down one cell', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                piece = { col: 3, row: 5, cells: [0, 1, 2] };
                const ok = softDrop();
                return { row: piece.row, ok };
            });
            expect(res.row).toBe(6);
            expect(res.ok).toBe(true);
        });

        test('ArrowDown soft-drops the group', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            await page.evaluate(() => { piece = { col: 3, row: 5, cells: [0, 1, 2] }; });
            await page.keyboard.press('ArrowDown');
            const row = await page.evaluate(() => piece.row);
            expect(row).toBe(6);
        });

        test('a grounded group does not soft-drop through the floor', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                piece = { col: 3, row: ROWS - 3, cells: [0, 1, 2] }; // bottom cell on the floor
                const ok = softDrop();
                return { row: piece.row, ok, floorTop: ROWS - 3 };
            });
            expect(res.row).toBe(res.floorTop);
            expect(res.ok).toBe(false);
        });

        test('gravity locks a grounded group into the board', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                piece = { col: 3, row: ROWS - 3, cells: [1, 2, 3] };
                gravityDrop();
                return {
                    a: board[ROWS - 3][3],
                    b: board[ROWS - 2][3],
                    c: board[ROWS - 1][3],
                    newRow: piece ? piece.row : null,
                };
            });
            expect(res.a).toBe(1);
            expect(res.b).toBe(2);
            expect(res.c).toBe(3);
            expect(res.newRow).toBe(0); // a fresh group entered at the top
        });

        test('gravity moves a floating group down instead of locking', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                piece = { col: 3, row: 4, cells: [1, 2, 3] };
                gravityDrop();
                return { row: piece.row };
            });
            expect(res.row).toBe(5);
        });
    });

    // -----------------------------------------------------------------------
    // Matching
    // -----------------------------------------------------------------------
    test.describe('matching', () => {
        test('a horizontal run of three is found', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const n = await page.evaluate(() => {
                board[ROWS - 1][0] = 2;
                board[ROWS - 1][1] = 2;
                board[ROWS - 1][2] = 2;
                return findMatches().length;
            });
            expect(n).toBe(3);
        });

        test('a vertical run of three is found', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const n = await page.evaluate(() => {
                board[ROWS - 3][0] = 1;
                board[ROWS - 2][0] = 1;
                board[ROWS - 1][0] = 1;
                return findMatches().length;
            });
            expect(n).toBe(3);
        });

        test('a diagonal run of three is found', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const n = await page.evaluate(() => {
                board[ROWS - 1][0] = 5;
                board[ROWS - 2][1] = 5;
                board[ROWS - 3][2] = 5;
                return findMatches().length;
            });
            expect(n).toBe(3);
        });

        test('two in a row is not a match', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const n = await page.evaluate(() => {
                board[ROWS - 1][0] = 2;
                board[ROWS - 1][1] = 2;
                return findMatches().length;
            });
            expect(n).toBe(0);
        });

        test('resolving clears a match and adds to the score', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                score = 0;
                board[ROWS - 1][0] = 2;
                board[ROWS - 1][1] = 2;
                board[ROWS - 1][2] = 2;
                const cleared = resolveBoard();
                return {
                    cleared,
                    score,
                    a: board[ROWS - 1][0],
                    b: board[ROWS - 1][1],
                    c: board[ROWS - 1][2],
                };
            });
            expect(res.cleared).toBe(3);
            expect(res.score).toBeGreaterThan(0);
            expect(res.a).toBeNull();
            expect(res.b).toBeNull();
            expect(res.c).toBeNull();
        });
    });

    // -----------------------------------------------------------------------
    // Collapse & cascades
    // -----------------------------------------------------------------------
    test.describe('collapse and cascades', () => {
        test('a floating jewel collapses to the bottom', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                board[ROWS - 4][0] = 3; // floating, nothing beneath
                collapse();
                return { top: board[ROWS - 4][0], bottom: board[ROWS - 1][0] };
            });
            expect(res.top).toBeNull();
            expect(res.bottom).toBe(3);
        });

        test('collapse preserves vertical order within a column', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                board[5][0] = 1;  // upper
                board[9][0] = 2;  // lower
                collapse();
                return { bottom: board[ROWS - 1][0], above: board[ROWS - 2][0] };
            });
            expect(res.bottom).toBe(2);  // the lower jewel stays lower
            expect(res.above).toBe(1);
        });

        test('a cascade clears a second match formed after collapse', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            const res = await page.evaluate(() => {
                score = 0;
                const R = 0, C = 1;
                // Bottom row has R at col 0 and col 2, with a gap (col 1) between.
                board[ROWS - 1][0] = R;
                board[ROWS - 1][2] = R;
                // A vertical C-triple fills col 1's bottom three rows...
                board[ROWS - 1][1] = C;
                board[ROWS - 2][1] = C;
                board[ROWS - 3][1] = C;
                // ...with an R sitting just above it. When the C-triple clears,
                // this R drops to the bottom of col 1 and completes R-R-R.
                board[ROWS - 4][1] = R;
                const cleared = resolveBoard();
                return { cleared, score };
            });
            // 3 (the C column) + 3 (the R row formed by the cascade) = 6.
            expect(res.cleared).toBe(6);
            // Chain scoring: 3×10×1 + 3×10×2 = 90.
            expect(res.score).toBe(90);
        });
    });

    // -----------------------------------------------------------------------
    // Levels
    // -----------------------------------------------------------------------
    test.describe('levels', () => {
        test('clearing enough jewels raises the level in the endless game', async ({ page }) => {
            await page.evaluate(() => { chooseStage(ENDLESS); startGame(); });
            const res = await page.evaluate(() => {
                cleared = JEWELS_PER_LEVEL; // pretend a level's worth has cleared
                updateLevel();
                return { level, shown: levelEl.textContent };
            });
            expect(res.level).toBe(2);
            expect(res.shown).toBe('2');
        });

        test('a higher level falls faster', async ({ page }) => {
            await page.keyboard.press('Space');
            const res = await page.evaluate(() => ({
                slow: dropIntervalFor(1),
                fast: dropIntervalFor(5),
            }));
            expect(res.fast).toBeLessThan(res.slow);
        });
    });

    // -----------------------------------------------------------------------
    // Pause / resume
    // -----------------------------------------------------------------------
    test.describe('pause and resume', () => {
        test('P pauses a running game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            const s = await page.evaluate(() => state);
            expect(s).toBe('paused');
        });

        test('pause overlay shows "Paused"', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Paused');
        });

        test('P resumes a paused game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('gravity does nothing while paused', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearBoard(page);
            await page.evaluate(() => { piece = { col: 3, row: 4, cells: [1, 2, 3] }; });
            await page.keyboard.press('p');
            const res = await page.evaluate(() => {
                gravityDrop();
                return { row: piece.row };
            });
            expect(res.row).toBe(4);
        });
    });

    // -----------------------------------------------------------------------
    // Game over
    // -----------------------------------------------------------------------
    test.describe('game over', () => {
        test('spawning into a filled centre column ends the game', async ({ page }) => {
            await page.keyboard.press('Space');
            const s = await page.evaluate(() => {
                board[0][SPAWN_COL] = 0; // block the entrance
                spawnPiece();
                return state;
            });
            expect(s).toBe('over');
        });

        test('game over overlay is shown', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
        });

        test('game over score shows points', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay-score')).toContainText('pts');
        });

        test('Play Again button is shown after game over', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('restarting resets score, level and board', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                score = 500;
                level = 4;
                board[ROWS - 1][0] = 2;
                scoreEl.textContent = score;
                endGame();
            });
            await page.waitForTimeout(600); // keys are ignored just after a result appears
            await page.keyboard.press('Space');
            const res = await page.evaluate(() => {
                let filled = 0;
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < COLS; c++) if (board[r][c] !== null) filled++;
                }
                return { score, level, filled };
            });
            expect(res.score).toBe(0);
            expect(res.level).toBe(1);
            expect(res.filled).toBe(0);
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best score updates on game over if higher', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                score = 200;
                endGame();
            });
            const best = parseInt(await page.locator('#best').textContent());
            expect(best).toBeGreaterThanOrEqual(200);
        });

        test('best score persists to localStorage', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                score = 321;
                endGame();
            });
            const stored = await page.evaluate(() => localStorage.getItem('columns-best'));
            expect(parseInt(stored)).toBeGreaterThanOrEqual(321);
        });
    });

    // -----------------------------------------------------------------------
    // The twelve stages
    // -----------------------------------------------------------------------
    test.describe('the twelve stages', () => {
        test('there are twelve, in the order of Revelation 21:19-20, plus the endless game', async ({ page }) => {
            const r = await page.evaluate(() => ({ names: STAGES.map((s) => s.name), ENDLESS }));
            expect(r.names.slice(0, 12)).toEqual([
                'Jasper', 'Sapphire', 'Chalcedony', 'Emerald', 'Sardonyx', 'Sardius',
                'Chrysolite', 'Beryl', 'Topaz', 'Chrysoprase', 'Jacinth', 'Amethyst',
            ]);
            expect(r.ENDLESS).toBe(12);
            expect(r.names).toHaveLength(13);
        });

        test('they get faster, and never drop back to fewer colours', async ({ page }) => {
            const st = await page.evaluate(() => STAGES.slice(0, 12).map((s) => ({ ms: s.ms, colors: s.colors })));
            for (let i = 1; i < 12; i++) {
                expect(st[i].ms).toBeLessThan(st[i - 1].ms);
                expect(st[i].colors).toBeGreaterThanOrEqual(st[i - 1].colors);
            }
            expect(st[0].colors).toBe(4);
            expect(st[11].colors).toBe(6);
        });

        test('every starting layout is fair: nothing floats, nothing matches, the entrance is clear', async ({ page }) => {
            const bad = await page.evaluate(() => {
                const out = [];
                STAGES.forEach((s, i) => {
                    chooseStage(i, true);
                    resetWorld();
                    if (findMatches().length) out.push(s.name + ' starts with a match');
                    for (let c = 0; c < COLS; c++) {
                        for (let r = 0; r < ROWS - 1; r++) {
                            if (board[r][c] !== null && board[r + 1][c] === null) out.push(s.name + ' floats');
                            if (r < 7 && board[r][c] !== null) out.push(s.name + ' starts too full');
                        }
                    }
                    if (board.flat().some((v) => v !== null && v !== ROUGH && v >= s.colors)) out.push(s.name + ' colour');
                });
                return out;
            });
            expect(bad).toEqual([]);
        });

        test('only the colours of the stage are dealt', async ({ page }) => {
            const max = await page.evaluate(() => {
                startGame();
                let m = 0;
                for (let i = 0; i < 200; i++) m = Math.max(m, ...dealGroup().filter((v) => v !== PEARL));
                return m;
            });
            expect(max).toBe(3);
        });

        test('meeting the goal finishes the stage, unlocks the next and is remembered', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                board = makeBoard();
                cleared = STAGES[0].goal - 3;
                board[ROWS - 1][0] = 1; board[ROWS - 1][1] = 1;
                piece = { col: 2, row: ROWS - 3, cells: [0, 2, 1] };
                gravityDrop();
                tick(1000);
            });
            expect(await page.evaluate(() => state)).toBe('clear');
            await expect(page.locator('#overlay-title')).toContainText('Jasper');
            await expect(page.locator('#btn-start')).toHaveText('Next Stone');
            await expect(page.locator('#left')).toHaveText('0');
            await page.reload();
            expect(await page.evaluate(() => unlocked)).toBe(1);
            await expect(page.locator('#pick-name')).toContainText('Sapphire');
        });

        test('the score carries on into the next stage, on a fresh board', async ({ page }) => {
            await page.keyboard.press('Space');
            const before = await page.evaluate(() => { score = 500; stageClear(); return score; });
            expect(before).toBeGreaterThan(500);
            await page.waitForTimeout(600);
            await page.keyboard.press('Space');
            const r = await page.evaluate(() => ({ state, score, level, cleared }));
            expect(r).toEqual({ state: 'running', score: before, level: 2, cleared: 0 });
        });

        test('pearls and rough stones are explained just before they matter', async ({ page }) => {
            await page.evaluate(() => { startGame(); stageClear(); });
            await expect(page.locator('#overlay-sub')).toContainText('pearl');
            await page.evaluate(() => { beginStage(); stageClear(); });
            await expect(page.locator('#overlay-sub')).toContainText('Rough stones');
        });

        test('finishing the twelfth stone shows the ending with its verse', async ({ page }) => {
            await page.evaluate(() => { chooseStage(11, true); startGame(); stageClear(); });
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay-sub')).toContainText('Revelation 21:19');
        });

        test('losing offers the same stage again', async ({ page }) => {
            await page.evaluate(() => { chooseStage(4, true); startGame(); endGame(); });
            await page.waitForTimeout(600);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => level)).toBe(5);
        });

        test('the picker offers opened stages and the endless game only', async ({ page }) => {
            await page.evaluate(() => { unlocked = 2; });
            const seen = [];
            for (let i = 0; i < 4; i++) {
                seen.push(await page.evaluate(() => chosen));
                await page.keyboard.press('ArrowRight');
            }
            expect(seen).toEqual([0, 1, 2, 12]);
            expect(await page.evaluate(() => chosen)).toBe(0);
            await page.locator('#btn-prev').click();
            await expect(page.locator('#pick-name')).toContainText('All Manner');
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('the endless game never finishes', async ({ page }) => {
            const r = await page.evaluate(() => {
                chooseStage(ENDLESS); startGame();
                board = makeBoard(); cleared = 5000;
                piece = { col: 0, row: ROWS - 3, cells: [0, 1, 2] };
                gravityDrop();
                return state;
            });
            expect(r).toBe('running');
            await expect(page.locator('#left')).toHaveText('∞');
        });

        test('nonsense in storage falls back to the first stage', async ({ page }) => {
            for (const v of ['banana', '-4', '99', '1.5']) {
                await page.evaluate((x) => localStorage.setItem('columns-unlocked', x), v);
                await page.reload();
                const u = await page.evaluate(() => unlocked);
                expect(Number.isInteger(u) && u >= 0 && u <= 11).toBe(true);
            }
        });
    });

    // -----------------------------------------------------------------------
    // Rough stones and pearls
    // -----------------------------------------------------------------------
    test.describe('rough stones and pearls', () => {
        test.beforeEach(async ({ page }) => {
            await page.evaluate(() => { startGame(); board = makeBoard(); piece = null; });
        });

        test('rough stones never match each other', async ({ page }) => {
            const n = await page.evaluate(() => {
                for (let c = 0; c < COLS; c++) board[ROWS - 1][c] = ROUGH;
                return findMatches().length;
            });
            expect(n).toBe(0);
        });

        test('clearing jewels beside a rough stone breaks it, but not one further off', async ({ page }) => {
            const r = await page.evaluate(() => {
                const b = ROWS - 1;
                board[b][0] = 1; board[b][1] = 1; board[b][2] = 1; board[b][3] = ROUGH; board[b][4] = ROUGH;
                const n = resolveBoard();
                return { n, near: board[b][3], far: board[b][4], cleared };
            });
            expect(r.near).toBeNull();
            expect(r.far).not.toBeNull();
            expect(r.n).toBe(3); // only jewels count toward the goal
            expect(r.cleared).toBe(3);
        });

        test('a pearl clears every jewel of the colour it lands on', async ({ page }) => {
            const r = await page.evaluate(() => {
                const b = ROWS - 1;
                board[b][0] = 2; board[b][3] = 2; board[b][5] = 2; board[b][1] = 1;
                piece = { col: 0, row: b - 3, cells: [PEARL, PEARL, PEARL] };
                gravityDrop();
                tick(1000);
                return { left: board.flat().filter((v) => v !== null), cleared };
            });
            expect(r.left).toEqual([1]);
            expect(r.cleared).toBe(3);
        });

        test('a pearl on the bare floor just vanishes', async ({ page }) => {
            const r = await page.evaluate(() => {
                board[ROWS - 1][5] = 1;
                piece = { col: 0, row: ROWS - 3, cells: [PEARL, PEARL, PEARL] };
                gravityDrop();
                tick(1000);
                return { left: board.flat().filter((v) => v !== null), score, state };
            });
            expect(r).toEqual({ left: [1], score: 0, state: 'running' });
        });

        test('a pearl arrives every so often', async ({ page }) => {
            const n = await page.evaluate(() => {
                dealt = 0;
                let k = 0;
                for (let i = 0; i < PEARL_EVERY * 3; i++) if (dealGroup()[0] === PEARL) k++;
                return k;
            });
            expect(n).toBe(3);
        });
    });

    // -----------------------------------------------------------------------
    // Next group, landing shadow, hard drop, lock delay
    // -----------------------------------------------------------------------
    test.describe('placing the group', () => {
        test.beforeEach(async ({ page }) => {
            await page.evaluate(() => { startGame(); board = makeBoard(); });
        });

        test('the previewed group is the one that comes next', async ({ page }) => {
            const r = await page.evaluate(() => {
                const want = next.slice();
                piece = null;
                spawnPiece();
                return { want, got: piece.cells };
            });
            expect(r.got).toEqual(r.want);
        });

        test('the landing row is where the group comes to rest', async ({ page }) => {
            const r = await page.evaluate(() => {
                board[ROWS - 1][3] = 1;
                piece = { col: 3, row: 0, cells: [0, 1, 2] };
                return { on: landingRow(), want: ROWS - 4 };
            });
            expect(r.on).toBe(r.want);
        });

        test('Space drops the group straight down and locks it', async ({ page }) => {
            await page.evaluate(() => { piece = { col: 0, row: 0, cells: [0, 1, 2] }; });
            await page.keyboard.press('Space');
            const r = await page.evaluate(() => ({ b: [3, 2, 1].map((k) => board[ROWS - k][0]), row: piece.row }));
            expect(r).toEqual({ b: [0, 1, 2], row: 0 });
        });

        test('holding Space drops one group, not a stream of them', async ({ page }) => {
            await page.keyboard.down('Space');
            for (let i = 0; i < 6; i++) await page.keyboard.down('Space');
            await page.keyboard.up('Space');
            expect(await page.evaluate(() => board.flat().filter((v) => v !== null).length)).toBe(3);
        });

        test('a grounded group waits a moment, however fast the stage', async ({ page }) => {
            const r = await page.evaluate(() => {
                dropInterval = MIN_INTERVAL;
                piece = { col: 0, row: ROWS - 3, cells: [0, 1, 2] };
                groundMs = 0; groundTotal = 0; dropTimer = 0;
                tick(MIN_INTERVAL * 2);
                const waiting = board[ROWS - 1][0] === null;
                tick(LOCK_MS);
                return { waiting, locked: board[ROWS - 1][0] };
            });
            expect(r).toEqual({ waiting: true, locked: 2 });
        });

        test('shuffling from side to side cannot hold a group up for ever', async ({ page }) => {
            const n = await page.evaluate(() => {
                piece = { col: 0, row: ROWS - 3, cells: [0, 1, 2] };
                const mine = piece;
                groundMs = 0; groundTotal = 0;
                let t = 0;
                while (piece === mine && t < 10000) { movePiece(piece.col ? -1 : 1); tick(50); t += 50; }
                return t;
            });
            expect(n).toBeLessThan(3000);
        });

        test('a soft drop restarts the fall timer, so the group does not skip a row', async ({ page }) => {
            const r = await page.evaluate(() => {
                piece = { col: 0, row: 2, cells: [0, 1, 2] };
                dropTimer = dropInterval - 1;
                softDrop();
                tick(5);
                return piece.row;
            });
            expect(r).toBe(3);
        });

        test('a held down arrow does not run on into the next group', async ({ page }) => {
            await page.keyboard.down('ArrowDown');
            await page.evaluate(() => {
                piece = { col: 0, row: ROWS - 3, cells: [0, 1, 2] };
                gravityDrop();
            });
            const row0 = await page.evaluate(() => piece.row);
            for (let i = 0; i < 6; i++) await page.keyboard.down('ArrowDown');
            expect(await page.evaluate(() => piece.row)).toBeLessThanOrEqual(row0 + 1);
            await page.keyboard.up('ArrowDown');
            const row1 = await page.evaluate(() => piece.row);
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => piece.row)).toBeGreaterThan(row1);
        });

        test('matched jewels flash before they go, and nothing falls meanwhile', async ({ page }) => {
            const r = await page.evaluate(() => {
                board[ROWS - 1][0] = 1; board[ROWS - 1][1] = 1;
                piece = { col: 2, row: ROWS - 3, cells: [0, 2, 1] };
                gravityDrop();
                const during = { flash: !!flash, piece, jewel: board[ROWS - 1][0] };
                tick(FLASH_MS + 1);
                return { during, after: board[ROWS - 1][0], next: !!piece };
            });
            expect(r).toEqual({ during: { flash: true, piece: null, jewel: 1 }, after: null, next: true });
        });

        test('dragging sideways moves the group with the pointer; a click cycles it', async ({ page }) => {
            await page.evaluate(() => { dropInterval = 1e9; piece = { col: 0, row: 3, cells: [0, 1, 2] }; });
            const box = await page.locator('#canvas').boundingBox();
            const cell = await page.evaluate(() => CELL * viewScale);
            const y = box.y + box.height / 2;
            await page.mouse.move(box.x + 20, y);
            await page.mouse.down();
            await page.mouse.move(box.x + 20 + cell * 2.2, y, { steps: 8 });
            await page.mouse.up();
            expect(await page.evaluate(() => [piece.col, piece.cells])).toEqual([2, [0, 1, 2]]);
            await page.mouse.click(box.x + 40, y);
            expect(await page.evaluate(() => piece.cells)).toEqual([2, 0, 1]);
        });
    });

    // -----------------------------------------------------------------------
    // Any screen
    // -----------------------------------------------------------------------
    test.describe('fits any screen', () => {
        for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [640, 360], [360, 640], [320, 480]]) {
            test(`${w}×${h}: everything is on screen without scrolling`, async ({ page }) => {
                await page.setViewportSize({ width: w, height: h });
                await page.waitForTimeout(400);
                const r = await page.evaluate(() => {
                    const b = canvas.getBoundingClientRect();
                    const o = overlay.getBoundingClientRect();
                    const go = btnStart.getBoundingClientRect();
                    return {
                        sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                        l: Math.min(b.left, o.left), t: b.top, r: Math.max(b.right, o.right), b: b.bottom,
                        go: go.bottom <= o.bottom && go.top >= o.top, spill: overlay.scrollHeight - overlay.clientHeight,
                    };
                });
                expect(r.sw).toBeLessThanOrEqual(w);
                expect(r.sh).toBeLessThanOrEqual(h);
                expect(r.l).toBeGreaterThanOrEqual(0);
                expect(r.t).toBeGreaterThanOrEqual(0);
                expect(r.r).toBeLessThanOrEqual(w);
                expect(r.b).toBeLessThanOrEqual(h);
                expect(r.go).toBe(true);
                expect(r.spill).toBeLessThanOrEqual(1);
            });
        }

        test('a bigger window gives a bigger well', async ({ page }) => {
            const width = () => page.evaluate(() => canvas.getBoundingClientRect().width);
            await page.setViewportSize({ width: 800, height: 500 });
            await page.waitForTimeout(400);
            const small = await width();
            await page.setViewportSize({ width: 1600, height: 1000 });
            await page.waitForTimeout(400);
            expect(await width()).toBeGreaterThan(small * 1.4);
        });
    });

    // -----------------------------------------------------------------------
    // Bugs found while polishing
    // -----------------------------------------------------------------------
    test.describe('regressions', () => {
        test('Space after clicking Start does not restart the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 70; });
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => score)).toBe(70);
        });

        test('hidden overlay buttons cannot be reached with Tab during play', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.waitForTimeout(350);
            for (let i = 0; i < 4; i++) {
                await page.keyboard.press('Tab');
                expect(await page.evaluate(() => document.activeElement.tagName)).not.toBe('BUTTON');
            }
        });

        test('a key held or mashed as the game ends does not skip the result', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.down('ArrowDown');
            await page.evaluate(() => endGame());
            await page.keyboard.down('ArrowDown');
            await page.keyboard.up('ArrowDown');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('over');
            await page.waitForTimeout(600);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('holding P pauses once instead of flickering', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.down('p');
            await page.keyboard.down('p');
            await page.keyboard.up('p');
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('pausing and resuming within one frame does not leave two loops running', async ({ page }) => {
            const perFrame = await page.evaluate(async () => {
                startGame();
                for (let i = 0; i < 5; i++) { pauseGame(); resumeGame(); }
                const frame = () => new Promise((r) => requestAnimationFrame(r));
                await frame();
                const real = window.requestAnimationFrame;
                let n = 0;
                window.requestAnimationFrame = (f) => { n++; return real(f); };
                await new Promise((r) => real(r));
                await new Promise((r) => real(r));
                window.requestAnimationFrame = real;
                return n;
            });
            expect(perFrame).toBeLessThanOrEqual(3);
        });

        test('browser shortcuts are left alone', async ({ page }) => {
            await page.keyboard.press('Space');
            const r = await page.evaluate(() => {
                piece.col = 2;
                const out = [];
                for (const key of ['p', 'd', 'a', 's', 'w']) {
                    const e = new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true });
                    document.body.dispatchEvent(e);
                    out.push(e.defaultPrevented);
                }
                return { out, state, col: piece.col };
            });
            expect(r).toEqual({ out: [false, false, false, false, false], state: 'running', col: 2 });
        });

        test('hiding the tab pauses the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('the best score is saved as it is made, not only at game over', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                board = makeBoard();
                for (let c = 0; c < 3; c++) board[ROWS - 1][c] = 1;
                resolveBoard();
            });
            await page.reload();
            await expect(page.locator('#best')).toHaveText('30');
        });

        test('the game loads and plays when storage is blocked', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.reload();
            await page.keyboard.press('Space');
            await page.evaluate(() => { score = 10; stageClear(); });
            expect(errors).toEqual([]);
            expect(await page.evaluate(() => state)).toBe('clear');
        });

        test('no two jewel colours are nearly the same, and each has its own cut', async ({ page }) => {
            const r = await page.evaluate(() => {
                const rgb = COLORS.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
                let min = 1e9;
                for (let i = 0; i < rgb.length; i++) {
                    for (let j = 0; j < i; j++) min = Math.min(min, Math.hypot(...rgb[i].map((v, k) => v - rgb[j][k])));
                }
                return { min, cuts: new Set(CUTS.map((c) => JSON.stringify(c))).size, n: COLORS.length };
            });
            expect(r.min).toBeGreaterThan(90); // the old amber and yellow were 25 apart
            expect(r.cuts).toBe(r.n);
        });
    });
});
