const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Temple Stones', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Temple Stones', async ({ page }) => {
            await expect(page).toHaveTitle('Temple Stones');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts to press a key', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('arrow');
        });

        test('score, lines and level start at 0 / 0 / 1', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#lines')).toHaveText('0');
            await expect(page.locator('#level')).toHaveText('1');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('canvas keeps the 10×20 well shape at a whole number of pixels per cell', async ({ page }) => {
            const m = await page.evaluate(() => ({
                w: canvas.width, h: canvas.height, cell: CELL, cols: COLS, rows: ROWS,
            }));
            expect(m.cell).toBe(Math.round(m.cell));
            expect(m.w).toBe(m.cols * m.cell);
            expect(m.h).toBe(m.rows * m.cell);
        });

        test('canvas is laid out at its own pixel size (no blurring)', async ({ page }) => {
            const m = await page.evaluate(() => {
                const r = canvas.getBoundingClientRect();
                return { cssW: Math.round(r.width), cssH: Math.round(r.height), w: canvas.width, h: canvas.height };
            });
            expect(m.cssW).toBe(m.w);
            expect(m.cssH).toBe(m.h);
        });

        test('board is 20 rows × 10 columns and empty', async ({ page }) => {
            const dims = await page.evaluate(() => ({
                rows: board.length,
                cols: board[0].length,
                filled: board.flat().filter(Boolean).length,
            }));
            expect(dims).toEqual({ rows: 20, cols: 10, filled: 0 });
        });

        test('state is idle before starting', async ({ page }) => {
            const s = await page.evaluate(() => state);
            expect(s).toBe('idle');
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('arrow key dismisses overlay', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start Game button dismisses overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('game state is running after start', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('a current piece exists after start', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const has = await page.evaluate(() => current !== null && Array.isArray(current.matrix));
            expect(has).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Piece movement
    // -----------------------------------------------------------------------
    test.describe('piece movement', () => {
        test('ArrowRight moves the piece right', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => spawn('O'));
            const before = await page.evaluate(() => current.x);
            await page.keyboard.press('ArrowRight');
            const after = await page.evaluate(() => current.x);
            expect(after).toBe(before + 1);
        });

        test('ArrowLeft moves the piece left', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => spawn('O'));
            const before = await page.evaluate(() => current.x);
            await page.keyboard.press('ArrowLeft');
            const after = await page.evaluate(() => current.x);
            expect(after).toBe(before - 1);
        });

        test('ArrowDown soft-drops the piece one row', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => spawn('O'));
            const before = await page.evaluate(() => current.y);
            await page.keyboard.press('ArrowDown');
            const after = await page.evaluate(() => current.y);
            expect(after).toBe(before + 1);
        });

        test('piece cannot move through the left wall', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => { spawn('O'); current.x = 0; });
            await page.keyboard.press('ArrowLeft');
            const x = await page.evaluate(() => current.x);
            expect(x).toBe(0);
        });

        test('piece cannot move through the right wall', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            const startX = await page.evaluate(() => { spawn('O'); current.x = COLS - 2; return current.x; });
            await page.keyboard.press('ArrowRight');
            const x = await page.evaluate(() => current.x);
            expect(x).toBe(startX);
        });

        test('gravity moves the piece down over time', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => { spawn('O'); current.y = 0; });
            const before = await page.evaluate(() => current.y);
            await page.waitForTimeout(900); // ≥ one drop interval
            const after = await page.evaluate(() => current.y);
            expect(after).toBeGreaterThan(before);
        });
    });

    // -----------------------------------------------------------------------
    // Rotation
    // -----------------------------------------------------------------------
    test.describe('rotation', () => {
        test('ArrowUp rotates the piece (matrix changes)', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => { spawn('T'); current.x = 4; current.y = 5; });
            const before = await page.evaluate(() => JSON.stringify(current.matrix));
            await page.keyboard.press('ArrowUp');
            const after = await page.evaluate(() => JSON.stringify(current.matrix));
            expect(after).not.toBe(before);
        });

        test('rotating an O piece leaves its cell set unchanged', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => { spawn('O'); current.x = 4; current.y = 5; });
            const before = await page.evaluate(() =>
                JSON.stringify(cellsOf(current).map(c => [c.x, c.y]).sort()));
            await page.keyboard.press('ArrowUp');
            const after = await page.evaluate(() =>
                JSON.stringify(cellsOf(current).map(c => [c.x, c.y]).sort()));
            expect(after).toBe(before);
        });

        test('four rotations return the piece to its start orientation', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => { spawn('T'); current.x = 4; current.y = 5; });
            const before = await page.evaluate(() => JSON.stringify(current.matrix));
            for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
            const after = await page.evaluate(() => JSON.stringify(current.matrix));
            expect(after).toBe(before);
        });
    });

    // -----------------------------------------------------------------------
    // Locking & line clears
    // -----------------------------------------------------------------------
    test.describe('locking and line clears', () => {
        test('hard drop locks the piece into the board', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => spawn('O'));
            await page.keyboard.press('Space');
            const filled = await page.evaluate(() => board.flat().filter(Boolean).length);
            expect(filled).toBe(4); // an O tetromino has 4 cells
        });

        test('hard drop spawns a fresh piece at the top', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => spawn('O'));
            await page.keyboard.press('Space');
            const y = await page.evaluate(() => current.y);
            expect(y).toBeLessThanOrEqual(1);
        });

        test('a completed row is cleared and counted', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            const cleared = await page.evaluate(() => {
                // Fill the entire bottom row
                for (let x = 0; x < COLS; x++) board[ROWS - 1][x] = 'I';
                return clearLines();
            });
            expect(cleared).toBe(1);
            const bottomFilled = await page.evaluate(() =>
                board[ROWS - 1].filter(Boolean).length);
            expect(bottomFilled).toBe(0);
        });

        test('clearing one line increments the lines counter', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => {
                for (let x = 0; x < COLS; x++) board[ROWS - 1][x] = 'I';
                clearLines();
            });
            await expect(page.locator('#lines')).toHaveText('1');
        });

        test('clearing one line awards 100 points at level 1', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => {
                score = 0; updateHud();
                for (let x = 0; x < COLS; x++) board[ROWS - 1][x] = 'I';
                clearLines();
            });
            await expect(page.locator('#score')).toHaveText('100');
        });

        test('clearing four lines at once awards 800 points', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => {
                score = 0; updateHud();
                for (let y = ROWS - 4; y < ROWS; y++)
                    for (let x = 0; x < COLS; x++) board[y][x] = 'I';
                clearLines();
            });
            await expect(page.locator('#score')).toHaveText('800');
            await expect(page.locator('#lines')).toHaveText('4');
        });

        test('a partially filled row is not cleared', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            const cleared = await page.evaluate(() => {
                for (let x = 0; x < COLS - 1; x++) board[ROWS - 1][x] = 'I';
                return clearLines();
            });
            expect(cleared).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Levelling
    // -----------------------------------------------------------------------
    test.describe('levelling', () => {
        test('reaching 10 cleared lines advances to level 2', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => {
                for (let i = 0; i < 10; i++) {
                    for (let x = 0; x < COLS; x++) board[ROWS - 1][x] = 'I';
                    clearLines();
                }
            });
            await expect(page.locator('#level')).toHaveText('2');
        });
    });

    // -----------------------------------------------------------------------
    // Pause / resume
    // -----------------------------------------------------------------------
    test.describe('pause and resume', () => {
        test('P key pauses a running game', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('p');
            const s = await page.evaluate(() => state);
            expect(s).toBe('paused');
        });

        test('pause overlay shows "Paused"', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Paused');
        });

        test('P key resumes a paused game', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('p');
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('piece does not fall while paused', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => { spawn('O'); current.y = 0; });
            await page.keyboard.press('p');
            const before = await page.evaluate(() => current.y);
            await page.waitForTimeout(900);
            const after = await page.evaluate(() => current.y);
            expect(after).toBe(before);
        });
    });

    // -----------------------------------------------------------------------
    // Game over
    // -----------------------------------------------------------------------
    test.describe('game over', () => {
        test('spawning into a filled board ends the game', async ({ page }) => {
            await page.keyboard.press('ArrowLeft'); // start
            await page.evaluate(() => {
                // Fill the top rows so a new piece cannot fit
                for (let y = 0; y < 3; y++)
                    for (let x = 0; x < COLS; x++) board[y][x] = 'I';
                spawn('O');
            });
            const s = await page.evaluate(() => state);
            expect(s).toBe('over');
        });

        test('game over overlay is shown', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
        });

        test('Play Again button is visible after game over', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => endGame());
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('arrow key after game over restarts with score 0', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => endGame());
            await page.waitForTimeout(700); // keys still being mashed are ignored at first
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best score updates on game over if score is higher', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => { score = 500; updateHud(); endGame(); });
            await expect(page.locator('#best')).toHaveText('500');
        });

        test('best score is still there after a reload', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => { score = 340; updateHud(); endGame(); });
            await page.reload();
            await expect(page.locator('#best')).toHaveText('340');
        });
    });

    // -----------------------------------------------------------------------
    // Responsive well (desktop browsers of every shape)
    // -----------------------------------------------------------------------
    test.describe('responsive well', () => {
        test('the whole game fits the window without scrolling', async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 800 });
            await page.waitForTimeout(150);
            const m = await page.evaluate(() => ({
                scrollH: document.documentElement.scrollHeight,
                scrollW: document.documentElement.scrollWidth,
                innerH: window.innerHeight,
                innerW: window.innerWidth,
            }));
            expect(m.scrollH).toBeLessThanOrEqual(m.innerH + 1);
            expect(m.scrollW).toBeLessThanOrEqual(m.innerW + 1);
        });

        test('a short window shrinks the cells instead of overflowing', async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.waitForTimeout(150);
            const tall = await page.evaluate(() => CELL);
            await page.setViewportSize({ width: 1280, height: 460 });
            await page.waitForTimeout(150);
            const short = await page.evaluate(() => ({ cell: CELL, h: canvas.height, innerH: window.innerHeight }));
            expect(short.cell).toBeLessThan(tall);
            expect(short.h).toBeLessThanOrEqual(short.innerH);
        });

        test('a narrow window still fits and keeps the well shape', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 740 });
            await page.waitForTimeout(150);
            const m = await page.evaluate(() => ({
                cell: CELL, w: canvas.width, h: canvas.height,
                scrollW: document.documentElement.scrollWidth,
                scrollH: document.documentElement.scrollHeight,
                innerW: window.innerWidth, innerH: window.innerHeight,
                min: MIN_CELL,
            }));
            expect(m.w).toBe(m.cell * 10);
            expect(m.h).toBe(m.cell * 20);
            expect(m.cell).toBeGreaterThanOrEqual(m.min);
            expect(m.scrollW).toBeLessThanOrEqual(m.innerW + 1);
            expect(m.scrollH).toBeLessThanOrEqual(m.innerH + 1);
        });

        test('on a narrow window the side panel sits above the well', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 740 });
            await page.waitForTimeout(150);
            const m = await page.evaluate(() => {
                const side = document.querySelector('.side').getBoundingClientRect();
                const board = document.querySelector('#canvas').getBoundingClientRect();
                return { sideBottom: side.bottom, boardTop: board.top };
            });
            expect(m.sideBottom).toBeLessThanOrEqual(m.boardTop + 1);
        });

        test('on a wide window the side panel sits beside the well', async ({ page }) => {
            await page.setViewportSize({ width: 1100, height: 820 });
            await page.waitForTimeout(150);
            const m = await page.evaluate(() => {
                const side = document.querySelector('.side').getBoundingClientRect();
                const board = document.querySelector('#canvas').getBoundingClientRect();
                return { sideLeft: side.left, boardRight: board.right };
            });
            expect(m.sideLeft).toBeGreaterThanOrEqual(m.boardRight - 1);
        });

        test('resizing redraws without errors and keeps the game running', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.keyboard.press('ArrowLeft');
            await page.setViewportSize({ width: 500, height: 600 });
            await page.waitForTimeout(120);
            await page.setViewportSize({ width: 1200, height: 900 });
            await page.waitForTimeout(120);
            expect(errors).toEqual([]);
            expect(await page.evaluate(() => state)).toBe('running');
        });
    });

    // -----------------------------------------------------------------------
    // Seven-bag randomiser
    // -----------------------------------------------------------------------
    test.describe('seven-bag randomiser', () => {
        test('seven draws give one of every shape', async ({ page }) => {
            const drawn = await page.evaluate(() => {
                bag = [];
                return Array.from({ length: 7 }, () => drawFromBag()).sort();
            });
            expect(drawn).toEqual([...'IOTSZJL'].sort());
        });

        test('fourteen draws give two of every shape', async ({ page }) => {
            const counts = await page.evaluate(() => {
                bag = [];
                const c = {};
                for (let i = 0; i < 14; i++) {
                    const t = drawFromBag();
                    c[t] = (c[t] || 0) + 1;
                }
                return c;
            });
            expect(Object.keys(counts).sort()).toEqual([...'IOTSZJL'].sort());
            expect(Object.values(counts).every((n) => n === 2)).toBe(true);
        });

        test('a bag is not always in the same order', async ({ page }) => {
            const orders = await page.evaluate(() => {
                const seen = new Set();
                for (let i = 0; i < 25; i++) {
                    bag = [];
                    seen.add(Array.from({ length: 7 }, () => drawFromBag()).join(''));
                }
                return seen.size;
            });
            expect(orders).toBeGreaterThan(1);
        });
    });

    // -----------------------------------------------------------------------
    // Next queue
    // -----------------------------------------------------------------------
    test.describe('next queue', () => {
        test('three stones are queued after starting', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const q = await page.evaluate(() => nextQueue.slice());
            expect(q).toHaveLength(3);
            for (const t of q) expect('IOTSZJL').toContain(t);
        });

        test('the front of the queue becomes the next stone in play', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const front = await page.evaluate(() => nextQueue[0]);
            await page.keyboard.press('Space'); // hard drop locks and spawns
            const m = await page.evaluate(() => ({ type: current.type, len: nextQueue.length }));
            expect(m.type).toBe(front);
            expect(m.len).toBe(3);
        });

        test('the preview canvas shows the queue', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const painted = await page.evaluate(() => {
                const c = document.getElementById('next-canvas');
                const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                let n = 0;
                for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
                return n;
            });
            expect(painted).toBeGreaterThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // Hold
    // -----------------------------------------------------------------------
    test.describe('hold', () => {
        test('C sets the stone aside and brings the next one in', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const front = await page.evaluate(() => { spawn('O'); return nextQueue[0]; });
            await page.keyboard.press('c');
            const m = await page.evaluate(() => ({ held, type: current.type, used: holdUsed }));
            expect(m.held).toBe('O');
            expect(m.type).toBe(front);
            expect(m.used).toBe(true);
        });

        test('C a second time is refused until the stone locks', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => spawn('O'));
            await page.keyboard.press('c');
            const afterFirst = await page.evaluate(() => current.type);
            await page.keyboard.press('c');
            const m = await page.evaluate(() => ({ held, type: current.type }));
            expect(m.held).toBe('O');
            expect(m.type).toBe(afterFirst);
        });

        test('holding again after a lock swaps the stones back', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => spawn('O'));
            await page.keyboard.press('c');          // O goes to the hold box
            await page.keyboard.press('Space');      // lock the stone that came in
            expect(await page.evaluate(() => holdUsed)).toBe(false);
            const incoming = await page.evaluate(() => current.type);
            await page.keyboard.press('c');          // swap O back in
            const m = await page.evaluate(() => ({ held, type: current.type }));
            expect(m.type).toBe('O');
            expect(m.held).toBe(incoming);
        });

        test('a swapped-in stone starts at the top of the well', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => { spawn('O'); current.y = 12; });
            await page.keyboard.press('c');
            expect(await page.evaluate(() => current.y)).toBeLessThanOrEqual(1);
        });

        test('the hold box is empty at the start of a game', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const m = await page.evaluate(() => ({ held, used: holdUsed }));
            expect(m).toEqual({ held: null, used: false });
        });

        test('C before the game starts does nothing', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.keyboard.press('c');
            expect(errors).toEqual([]);
            expect(await page.evaluate(() => ({ held, state }))).toEqual({ held: null, state: 'idle' });
        });
    });

    // -----------------------------------------------------------------------
    // Twenty levels, each a named course
    // -----------------------------------------------------------------------
    test.describe('levels and courses', () => {
        test('there are twenty levels, each with a course name', async ({ page }) => {
            const m = await page.evaluate(() => ({ max: MAX_LEVEL, names: COURSES.length, blank: COURSES.filter((c) => !c).length }));
            expect(m.max).toBe(20);
            expect(m.names).toBe(20);
            expect(m.blank).toBe(0);
        });

        test('the HUD names the current course', async ({ page }) => {
            const first = await page.evaluate(() => COURSES[0]);
            await expect(page.locator('#course')).toHaveText(first);
        });

        test('the course name changes with the level', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const second = await page.evaluate(() => {
                for (let i = 0; i < 10; i++) {
                    for (let x = 0; x < COLS; x++) board[ROWS - 1][x] = 'I';
                    clearLines();
                }
                return COURSES[1];
            });
            await expect(page.locator('#level')).toHaveText('2');
            await expect(page.locator('#course')).toHaveText(second);
        });

        test('the drop interval gets shorter on every level up to the floor', async ({ page }) => {
            const steps = await page.evaluate(() => {
                const out = [];
                const keep = level;
                for (let l = 1; l <= MAX_LEVEL; l++) { level = l; out.push(dropInterval()); }
                level = keep;
                return out;
            });
            expect(steps[0]).toBe(800);
            for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThanOrEqual(steps[i - 1]);
            expect(steps[9]).toBeLessThan(steps[4]);
            expect(Math.min(...steps)).toBe(60);
        });

        test('the level stops at twenty but lines keep counting', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => {
                for (let i = 0; i < 250; i++) {
                    for (let x = 0; x < COLS; x++) board[ROWS - 1][x] = 'I';
                    clearLines();
                }
            });
            await expect(page.locator('#level')).toHaveText('20');
            await expect(page.locator('#lines')).toHaveText('250');
        });

        test('line points scale with the higher levels', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const m = await page.evaluate(() => {
                lines = 119; level = 12; score = 0; updateHud();
                for (let y = ROWS - 4; y < ROWS; y++)
                    for (let x = 0; x < COLS; x++) board[y][x] = 'I';
                clearLines();
                return { score, level };
            });
            expect(m.level).toBe(13);
            expect(m.score).toBe(800 * 13);
        });

        test('a new level announces its course on the well', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const m = await page.evaluate(() => {
                for (let i = 0; i < 10; i++) {
                    for (let x = 0; x < COLS; x++) board[ROWS - 1][x] = 'I';
                    clearLines();
                }
                return { text: banner && banner.text, course: COURSES[1] };
            });
            expect(m.text).toContain(m.course);
        });
    });

    // -----------------------------------------------------------------------
    // Polish
    // -----------------------------------------------------------------------
    test.describe('polish', () => {
        test('a cleared row flashes before it vanishes', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            const rows = await page.evaluate(() => {
                for (let x = 0; x < COLS; x++) board[ROWS - 1][x] = 'I';
                clearLines();
                return flash.rows.slice();
            });
            expect(rows).toEqual([19]);
        });

        test('hiding the tab pauses a running game', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('an old tetris-best score is carried over to the new key', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('tetris-best', '1234'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('1234');
            expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Earlier best', score: 1234, course: 0 }]);
        });

        test('the page loads with no console errors', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
            await page.reload();
            await page.keyboard.press('ArrowLeft');
            await page.waitForTimeout(300);
            expect(errors).toEqual([]);
        });
    });
});
