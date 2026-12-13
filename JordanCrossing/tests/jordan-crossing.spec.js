const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// The first stage is named; the test does not care which name, only that there is one.
const LEVEL_ONE_NAME_RE = /\S/;

test.describe('Jordan Crossing', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Jordan Crossing', async ({ page }) => {
            await expect(page).toHaveTitle('Jordan Crossing');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts the player to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('Press');
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('lives start at 3', async ({ page }) => {
            await expect(page.locator('#lives')).toHaveText('3');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('the logical board is a 13×13 grid of 40 px cells', async ({ page }) => {
            const g = await page.evaluate(() => ({ cols: COLS, rows: ROWS, cell: CELL, w: W, h: H }));
            expect(g).toEqual({ cols: 13, rows: 13, cell: 40, w: 520, h: 520 });
        });

        test('the canvas is square', async ({ page }) => {
            const s = await page.evaluate(() => {
                const r = canvas.getBoundingClientRect();
                return { w: Math.round(r.width), h: Math.round(r.height), aw: canvas.width, ah: canvas.height };
            });
            expect(s.w).toBe(s.h);
            expect(s.aw).toBe(s.ah);
        });

        test('level starts at 1 and the stage is named', async ({ page }) => {
            await expect(page.locator('#level')).toHaveText('1');
            await expect(page.locator('#stage')).toHaveText(LEVEL_ONE_NAME_RE);
        });

        test('frog starts on the bottom start row, centre column', async ({ page }) => {
            const info = await page.evaluate(() => ({
                col: Math.round(frog.x / CELL),
                row: Math.round(frog.y / CELL),
                start: START_COL,
                bottom: ROWS - 1,
            }));
            expect(info.col).toBe(info.start);
            expect(info.row).toBe(info.bottom);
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
        test('an arrow key dismisses the overlay', async ({ page }) => {
            await page.keyboard.press('ArrowUp');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start button dismisses the overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('state is running after start', async ({ page }) => {
            await page.keyboard.press('ArrowUp');
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('obstacles are present once running', async ({ page }) => {
            await page.keyboard.press('ArrowUp');
            const n = await page.evaluate(() => obstacles.length);
            expect(n).toBeGreaterThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // Frog movement (start the game via the button so no hop is consumed)
    // -----------------------------------------------------------------------
    test.describe('frog movement', () => {
        test('ArrowUp hops the frog one row toward the goal', async ({ page }) => {
            await page.locator('#btn-start').click();
            const before = await page.evaluate(() => ({ y: frog.y, cell: CELL }));
            await page.keyboard.press('ArrowUp');
            const y1 = await page.evaluate(() => frog.y);
            expect(y1).toBe(before.y - before.cell);
        });

        test('ArrowDown is clamped at the start row', async ({ page }) => {
            await page.locator('#btn-start').click();
            const y0 = await page.evaluate(() => frog.y);
            await page.keyboard.press('ArrowDown');
            const y1 = await page.evaluate(() => frog.y);
            expect(y1).toBe(y0); // already on the bottom row
        });

        test('ArrowRight hops the frog one column right', async ({ page }) => {
            await page.locator('#btn-start').click();
            const before = await page.evaluate(() => ({ x: frog.x, cell: CELL }));
            await page.keyboard.press('ArrowRight');
            const x1 = await page.evaluate(() => frog.x);
            expect(x1).toBe(before.x + before.cell);
        });

        test('horizontal movement is clamped at the left edge', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { frog.x = 0; });
            await page.keyboard.press('ArrowLeft');
            const x = await page.evaluate(() => frog.x);
            expect(x).toBe(0);
        });

        test('advancing to a new row scores points', async ({ page }) => {
            await page.locator('#btn-start').click();
            const s0 = await page.evaluate(() => score);
            await page.keyboard.press('ArrowUp');
            const s1 = await page.evaluate(() => score);
            expect(s1).toBeGreaterThan(s0);
        });
    });

    // -----------------------------------------------------------------------
    // Road hazards
    // -----------------------------------------------------------------------
    test.describe('road hazards', () => {
        test('a car overlapping the frog costs a life', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => {
                // Put the frog on a road row and drop a car right on top of it.
                const carRow = LANES.find(l => l.type === 'car').row;
                frog.x = 6 * CELL;
                frog.y = carRow * CELL;
                obstacles.length = 0;
                obstacles.push({ row: carRow, x: 6 * CELL - CELL, w: 3 * CELL, dir: 1, speed: 0, type: 'car' });
            });
            await page.waitForTimeout(120);
            const lives = await page.evaluate(() => lives);
            expect(lives).toBeLessThan(3);
        });

        test('dying resets the frog to the start row', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => die());
            const info = await page.evaluate(() => ({
                col: Math.round(frog.x / CELL),
                row: Math.round(frog.y / CELL),
                start: START_COL,
                bottom: ROWS - 1,
            }));
            expect(info.col).toBe(info.start);
            expect(info.row).toBe(info.bottom);
        });
    });

    // -----------------------------------------------------------------------
    // River hazards
    // -----------------------------------------------------------------------
    test.describe('river hazards', () => {
        test('being on water with no log drowns the frog', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => {
                const waterRow = LANES.find(l => l.type === 'log').row;
                obstacles.length = 0; // remove every log
                frog.x = 6 * CELL;
                frog.y = waterRow * CELL;
            });
            await page.waitForTimeout(120);
            const lives = await page.evaluate(() => lives);
            expect(lives).toBeLessThan(3);
        });

        test('a log carries the frog along and keeps it alive', async ({ page }) => {
            await page.locator('#btn-start').click();
            const result = await page.evaluate(async () => {
                const waterRow = LANES.find(l => l.type === 'log').row;
                obstacles.length = 0;
                frog.x = 6 * CELL;
                frog.y = waterRow * CELL;
                // A wide, right-moving log centred under the frog.
                obstacles.push({ row: waterRow, x: 4 * CELL, w: 5 * CELL, dir: 1, speed: 80, type: 'log' });
                const x0 = frog.x;
                await new Promise(r => setTimeout(r, 200));
                return { x0, x1: frog.x, lives };
            });
            expect(result.lives).toBe(3);      // did not drown
            expect(result.x1).toBeGreaterThan(result.x0); // rode the log right
        });
    });

    // -----------------------------------------------------------------------
    // Reaching home
    // -----------------------------------------------------------------------
    test.describe('reaching home', () => {
        test('landing in an empty bay fills it and scores', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => {
                frog.x = BAY_COLS[0] * CELL;
                frog.y = 1 * CELL; // row just below the goal row
                const s0 = score;
                moveFrog(0, -1); // hop up into the bay
                return { filled: bays[0], gained: score - s0 };
            });
            expect(r.filled).toBe(true);
            expect(r.gained).toBeGreaterThan(0);
        });

        test('a filled bay returns the frog to the start row', async ({ page }) => {
            await page.locator('#btn-start').click();
            const info = await page.evaluate(() => {
                frog.x = BAY_COLS[1] * CELL;
                frog.y = 1 * CELL;
                moveFrog(0, -1);
                return { row: Math.round(frog.y / CELL), bottom: ROWS - 1 };
            });
            expect(info.row).toBe(info.bottom);
        });

        test('hopping up into a non-bay column is fatal', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => {
                // Find a top-row column that is NOT a bay.
                let col = 0;
                while (BAY_COLS.includes(col)) col++;
                frog.x = col * CELL;
                frog.y = 1 * CELL;
                moveFrog(0, -1);
                return lives;
            });
            expect(r).toBeLessThan(3);
        });

        test('filling every bay advances the level and resets the bays', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => {
                // Pre-fill all bays but the last, then land in the last.
                for (let i = 0; i < bays.length - 1; i++) bays[i] = true;
                const last = bays.length - 1;
                frog.x = BAY_COLS[last] * CELL;
                frog.y = 1 * CELL;
                const lvl0 = level;
                moveFrog(0, -1);
                return { lvl0, lvl1: level, anyFilled: bays.some(Boolean) };
            });
            expect(r.lvl1).toBe(r.lvl0 + 1);
            expect(r.anyFilled).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Lives and game over
    // -----------------------------------------------------------------------
    test.describe('lives and game over', () => {
        test('lives display updates in the DOM', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => die());
            await expect(page.locator('#lives')).toHaveText('2');
        });

        test('running out of lives ends the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { lives = 1; die(); });
            const s = await page.evaluate(() => state);
            expect(s).toBe('over');
        });

        test('game over overlay is shown', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
        });

        test('game over score element shows points', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('ArrowUp'); // score a little
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay-score')).toContainText('pts');
        });

        test('Play Again button is visible after game over', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => endGame());
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('restarting resets score and lives', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 500; lives = 1; endGame(); });
            await page.locator('#btn-start').click();
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#lives')).toHaveText('3');
        });

        test('best score updates on game over if higher', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 120; endGame(); });
            const best = parseInt(await page.locator('#best').textContent(), 10);
            expect(best).toBe(120);
        });

        test('best score persists to localStorage', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 90; endGame(); });
            const stored = await page.evaluate(() => localStorage.getItem(BEST_KEY));
            expect(parseInt(stored, 10)).toBe(90);
        });
    });

    // -----------------------------------------------------------------------
    // Named levels
    // -----------------------------------------------------------------------
    test.describe('named levels', () => {
        test('there are at least twelve named stages', async ({ page }) => {
            const names = await page.evaluate(() => LEVELS.map(l => l.name));
            expect(names.length).toBeGreaterThanOrEqual(12);
            for (const n of names) expect(n.trim().length).toBeGreaterThan(0);
            expect(new Set(names).size).toBe(names.length); // all different
        });

        test('MAX_LEVEL matches the table', async ({ page }) => {
            const r = await page.evaluate(() => ({ max: MAX_LEVEL, len: LEVELS.length }));
            expect(r.max).toBe(r.len);
        });

        test('levelName returns the stage name for every table level', async ({ page }) => {
            const r = await page.evaluate(() =>
                LEVELS.map((l, i) => levelName(i + 1) === l.name));
            expect(r.every(Boolean)).toBe(true);
        });

        test('levelName still names a stage past the end of the table', async ({ page }) => {
            const n = await page.evaluate(() => levelName(MAX_LEVEL + 7));
            expect(typeof n).toBe('string');
            expect(n.trim().length).toBeGreaterThan(0);
        });

        test('the stage name is shown in the HUD and follows the level', async ({ page }) => {
            await page.locator('#btn-start').click();
            const second = await page.evaluate(() => {
                level = 2;
                startLevel();
                return levelName(2);
            });
            await expect(page.locator('#level')).toHaveText('2');
            await expect(page.locator('#stage')).toHaveText(second);
        });

        test('filling every bay advances to the next named stage', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => {
                for (let i = 0; i < bays.length - 1; i++) bays[i] = true;
                const last = bays.length - 1;
                frog.x = BAY_COLS[last] * CELL;
                frog.y = 1 * CELL;
                moveFrog(0, -1);
                return { level, name: levelName(level) };
            });
            expect(r.level).toBe(2);
            await expect(page.locator('#stage')).toHaveText(r.name);
        });

        test('a banner announces the new stage', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => {
                level = 3;
                startLevel();
                return { text: banner.text, showing: banner.until > performance.now() };
            });
            expect(r.showing).toBe(true);
            expect(r.text).toContain('3');
        });

        test('each stage is faster than the one before it', async ({ page }) => {
            const speeds = await page.evaluate(() =>
                LEVELS.map((_, i) => levelSpeed(i + 1)));
            for (let i = 1; i < speeds.length; i++) {
                expect(speeds[i]).toBeGreaterThan(speeds[i - 1]);
            }
        });

        test('speed keeps climbing past the table but stays bounded', async ({ page }) => {
            const r = await page.evaluate(() => ({
                last: levelSpeed(MAX_LEVEL),
                beyond: levelSpeed(MAX_LEVEL + 4),
                far: levelSpeed(MAX_LEVEL + 60),
                cap: MAX_SPEED_FACTOR,
            }));
            expect(r.beyond).toBeGreaterThan(r.last);
            expect(r.far).toBeLessThanOrEqual(r.cap);
        });

        test('obstacles are rebuilt faster when the level rises', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => {
                const slow = Math.max(...obstacles.map(o => o.speed));
                level = 6;
                buildObstacles();
                const fast = Math.max(...obstacles.map(o => o.speed));
                return { slow, fast };
            });
            expect(r.fast).toBeGreaterThan(r.slow);
        });

        test('every stage keeps logs at least two cells long', async ({ page }) => {
            const bad = await page.evaluate(() => {
                const out = [];
                for (let lvl = 1; lvl <= MAX_LEVEL + 5; lvl++) {
                    level = lvl;
                    buildObstacles();
                    for (const o of obstacles) {
                        if (o.type === 'log' && o.w < 2 * CELL) out.push([lvl, o.row, o.w]);
                    }
                }
                return out;
            });
            expect(bad).toEqual([]);
        });

        test('no road lane is ever more than half blocked by traffic', async ({ page }) => {
            const bad = await page.evaluate(() => {
                const out = [];
                for (let lvl = 1; lvl <= MAX_LEVEL + 5; lvl++) {
                    level = lvl;
                    buildObstacles();
                    const perRow = {};
                    for (const o of obstacles) {
                        if (o.type !== 'car') continue;
                        perRow[o.row] = (perRow[o.row] || 0) + o.w;
                    }
                    for (const [row, filled] of Object.entries(perRow)) {
                        if (filled > W / 2) out.push([lvl, row, filled]);
                    }
                }
                return out;
            });
            expect(bad).toEqual([]);
        });

        test('every lane still has at least one obstacle at the hardest stage', async ({ page }) => {
            const r = await page.evaluate(() => {
                level = MAX_LEVEL;
                buildObstacles();
                return LANES.map(l => obstacles.filter(o => o.row === l.row).length);
            });
            for (const n of r) expect(n).toBeGreaterThan(0);
        });

        test('no stage closes the gaps faster than a player can react', async ({ page }) => {
            // The narrowest moment at any stage: how long a gap in the traffic,
            // or the usable middle of a log, sits over one column. Below about
            // a quarter of a second a crossing stops being a test of timing and
            // becomes a test of luck.
            const worst = await page.evaluate(() => {
                let min = Infinity;
                for (let lvl = 1; lvl <= 60; lvl++) {
                    level = lvl;
                    buildObstacles();
                    const rows = {};
                    for (const o of obstacles) (rows[o.row] = rows[o.row] || []).push(o);
                    for (const os of Object.values(rows)) {
                        const n = os.length;
                        const w = os[0].w;
                        const speed = os[0].speed;
                        const window = os[0].type === 'car'
                            ? (W - n * w) / n / speed       // a clear gap between beasts
                            : Math.max(0, w - 12) / speed;  // the safe middle of a log
                        min = Math.min(min, window);
                    }
                }
                return min;
            });
            expect(worst).toBeGreaterThan(0.25);
        });

        test('a new game starts back at level 1', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { level = 7; startLevel(); endGame(); });
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('1');
            const lvl = await page.evaluate(() => level);
            expect(lvl).toBe(1);
        });

        test('the game over screen names the stage reached', async ({ page }) => {
            await page.locator('#btn-start').click();
            const name = await page.evaluate(() => {
                level = 4;
                startLevel();
                endGame();
                return levelName(4);
            });
            await expect(page.locator('#overlay-stage')).toContainText(name);
        });
    });

    // -----------------------------------------------------------------------
    // Fitting the screen
    // -----------------------------------------------------------------------
    test.describe('fitting the screen', () => {
        const measure = (page) => page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return {
                css: Math.round(r.width),
                height: Math.round(r.height),
                left: r.left,
                right: r.right,
                bottom: r.bottom,
                innerW: window.innerWidth,
                innerH: window.innerHeight,
                scrollW: document.documentElement.scrollWidth,
                scrollH: document.documentElement.scrollHeight,
                cell: view.cell,
                minCell: MIN_CELL_PX,
                logicalCell: CELL,
            };
        });

        test('the board fills a roomy window at full size', async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.waitForTimeout(200);
            const m = await measure(page);
            expect(m.css).toBe(520);
            expect(m.cell).toBe(40);
        });

        test('the board shrinks to fit a narrow window', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 820 });
            await page.waitForTimeout(200);
            const m = await measure(page);
            expect(m.css).toBeLessThan(520);
            expect(m.css).toBeLessThanOrEqual(m.innerW);
            expect(m.scrollW).toBeLessThanOrEqual(m.innerW + 1);
        });

        test('the board shrinks to fit a short window', async ({ page }) => {
            await page.setViewportSize({ width: 1000, height: 480 });
            await page.waitForTimeout(200);
            const m = await measure(page);
            expect(m.css).toBeLessThan(520);
            expect(m.bottom).toBeLessThanOrEqual(m.innerH + 1);
            expect(m.scrollH).toBeLessThanOrEqual(m.innerH + 1);
        });

        test('the board grows back when the window grows', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 820 });
            await page.waitForTimeout(150);
            const small = await measure(page);
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.waitForTimeout(200);
            const big = await measure(page);
            expect(big.css).toBeGreaterThan(small.css);
        });

        test('resizing never changes the logical grid', async ({ page }) => {
            await page.locator('#btn-start').click();
            const before = await page.evaluate(() => ({ x: frog.x, y: frog.y, cell: CELL }));
            await page.setViewportSize({ width: 380, height: 700 });
            await page.waitForTimeout(200);
            const after = await page.evaluate(() => ({ x: frog.x, y: frog.y, cell: CELL }));
            expect(after).toEqual(before);
        });

        test('the board stays square at every size', async ({ page }) => {
            for (const size of [{ width: 360, height: 820 }, { width: 1000, height: 480 }, { width: 700, height: 700 }]) {
                await page.setViewportSize(size);
                await page.waitForTimeout(150);
                const m = await measure(page);
                expect(Math.abs(m.css - m.height)).toBeLessThanOrEqual(1);
            }
        });

        test('the board never shrinks below a playable size', async ({ page }) => {
            await page.setViewportSize({ width: 320, height: 400 });
            await page.waitForTimeout(200);
            const m = await measure(page);
            expect(m.cell).toBeGreaterThanOrEqual(m.minCell);
        });

        test('a hop still lands on the grid after a resize', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.setViewportSize({ width: 400, height: 760 });
            await page.waitForTimeout(200);
            const r = await page.evaluate(() => {
                const y0 = frog.y;
                moveFrog(0, -1);
                return { moved: y0 - frog.y, cell: CELL };
            });
            expect(r.moved).toBe(r.cell);
        });
    });

    // -----------------------------------------------------------------------
    // Lining up with the grid
    // -----------------------------------------------------------------------
    test.describe('lining up with the grid', () => {
        test('hopping from a log onto dry land lines the lamb up with a column', async ({ page }) => {
            await page.locator('#btn-start').click();
            const x = await page.evaluate(() => {
                frog.y = 6 * CELL;          // the safe median, straight under the river
                frog.x = 5 * CELL + 13;     // drifted off-grid while riding a log
                moveFrog(0, 1);             // hop down onto the road
                return frog.x / CELL;
            });
            expect(Number.isInteger(x)).toBe(true);
            expect(x).toBe(5);
        });

        test('a hop within the river keeps the drift', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => {
                frog.y = 5 * CELL;          // a river row
                frog.x = 5 * CELL + 13;
                moveFrog(0, -1);            // hop to the next river row up
                return frog.x - 5 * CELL;
            });
            expect(r).toBeCloseTo(13, 5);
        });
    });

    // -----------------------------------------------------------------------
    // Best score
    // -----------------------------------------------------------------------
    test.describe('best score', () => {
        test('a score kept under the old key is carried over', async ({ page }) => {
            await page.evaluate(() => localStorage.clear());
            await page.addInitScript(() => { localStorage.setItem('frogger-best', '777'); });
            await page.reload();
            await expect(page.locator('#best')).toHaveText('777');
        });
    });

    // -----------------------------------------------------------------------
    // Pause and resume
    // -----------------------------------------------------------------------
    test.describe('pause and resume', () => {
        test('P pauses a running game', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            const s = await page.evaluate(() => state);
            expect(s).toBe('paused');
        });

        test('pause overlay shows "Paused"', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Paused');
        });

        test('P resumes a paused game', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('obstacles do not move while paused', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            const before = await page.evaluate(() => obstacles[0].x);
            await page.waitForTimeout(250);
            const after = await page.evaluate(() => obstacles[0].x);
            expect(after).toBe(before);
        });

        test('the frog cannot hop while paused', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            const before = await page.evaluate(() => frog.y);
            await page.keyboard.press('ArrowUp');
            const after = await page.evaluate(() => frog.y);
            expect(after).toBe(before);
        });
    });
});
