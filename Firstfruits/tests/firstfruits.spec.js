const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Helper: build a well (five columns, each an array of kinds, bottom-up).
const emptyWell = () => [[], [], [], [], []];

test.describe('Firstfruits', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Firstfruits', async ({ page }) => {
            await expect(page).toHaveTitle('Firstfruits');
        });

        test('start overlay is visible and prompts the player', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-sub')).toContainText(/space|start/i);
        });

        test('score, best and lines start at zero', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('HUD shows wave 1, three spare trays and the wave goal', async ({ page }) => {
            await expect(page.locator('#wave')).toHaveText('1');
            await expect(page.locator('#trays')).toHaveText('3');
            await expect(page.locator('#goal')).toHaveText('0 / 3');
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('the chute, the tray and the storehouse are empty', async ({ page }) => {
            const s = await page.evaluate(() => ({
                tiles: tiles.length,
                tray: tray.length,
                well: well.map((c) => c.length),
            }));
            expect(s.tiles).toBe(0);
            expect(s.tray).toBe(0);
            expect(s.well).toEqual([0, 0, 0, 0, 0]);
        });

        test('board is five lanes wide, five bins deep, tray holds five', async ({ page }) => {
            const c = await page.evaluate(() => ({ COLS, ROWS, TRAY_CAP, KINDS, START_TRAYS }));
            expect(c).toEqual({ COLS: 5, ROWS: 5, TRAY_CAP: 5, KINDS: 5, START_TRAYS: 3 });
        });

        test('canvas has a fixed pixel size', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toHaveAttribute('width', /^\d+$/);
            await expect(canvas).toHaveAttribute('height', /^\d+$/);
        });

        test('best score loads from localStorage', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('firstfruits-best', '4210'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('4210');
        });

        test('loading the page logs no errors', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(String(e)));
            page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
            await page.reload();
            await page.waitForTimeout(300);
            expect(errors).toEqual([]);
        });

        test('the canvas is painted before the game starts', async ({ page }) => {
            const len = await page.evaluate(() => canvas.toDataURL().length);
            expect(len).toBeGreaterThan(2000);
        });
    });

    // -----------------------------------------------------------------------
    // Starting
    // -----------------------------------------------------------------------
    test.describe('starting', () => {
        test('Space starts the game and hides the overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the Start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('Enter starts the game', async ({ page }) => {
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('a new game is wave 1, three trays, no score, goal of three lines', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                return { wave, trays, score, linesGathered, goal };
            });
            expect(s).toEqual({ wave: 1, trays: 3, score: 0, linesGathered: 0, goal: 3 });
        });

        test('the tray starts in the middle lane', async ({ page }) => {
            expect(await page.evaluate(() => { startGame(); return trayLane; })).toBe(2);
        });
    });

    // -----------------------------------------------------------------------
    // Moving the tray
    // -----------------------------------------------------------------------
    test.describe('moving the tray', () => {
        test('ArrowRight and ArrowLeft move the tray one lane', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => trayLane)).toBe(3);
            await page.keyboard.press('ArrowLeft');
            expect(await page.evaluate(() => trayLane)).toBe(2);
        });

        test('D and A move the tray as well', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('KeyD');
            expect(await page.evaluate(() => trayLane)).toBe(3);
            await page.keyboard.press('KeyA');
            expect(await page.evaluate(() => trayLane)).toBe(2);
        });

        test('the tray stops at the right-hand lane', async ({ page }) => {
            const lane = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 8; i++) moveTray(1);
                return trayLane;
            });
            expect(lane).toBe(4);
        });

        test('the tray stops at the left-hand lane', async ({ page }) => {
            const lane = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 8; i++) moveTray(-1);
                return trayLane;
            });
            expect(lane).toBe(0);
        });

        test('the tray does not move while the game is idle', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => trayLane)).toBe(2);
        });
    });

    // -----------------------------------------------------------------------
    // Catching and spilling
    // -----------------------------------------------------------------------
    test.describe('catching', () => {
        test('a basket reaching the tray is caught, keeping its kind', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                tiles.length = 0;
                tiles.push({ lane: trayLane, depth: 0.999, kind: 3, dir: 1 });
                step(0.5);
                return { tray: [...tray], trays };
            });
            expect(s.tray).toEqual([3]);
            expect(s.trays).toBe(3);
        });

        test('baskets stack on the tray in the order they were caught', async ({ page }) => {
            const stack = await page.evaluate(() => {
                startGame();
                for (const kind of [0, 1, 2]) {
                    tiles.length = 0;
                    tiles.push({ lane: trayLane, depth: 0.999, kind, dir: 1 });
                    step(0.2);
                }
                return [...tray];
            });
            expect(stack).toEqual([0, 1, 2]);
        });

        test('the tray never holds more than five baskets', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 8; i++) {
                    tiles.length = 0;
                    tiles.push({ lane: trayLane, depth: 0.999, kind: 1, dir: 1 });
                    step(0.2);
                }
                return { len: tray.length, trays };
            });
            expect(s.len).toBe(5);
            expect(s.trays).toBeLessThan(3); // the extras spilled
        });

        test('a basket in another lane spills and costs a spare tray', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                tiles.length = 0;
                tiles.push({ lane: trayLane === 0 ? 1 : 0, depth: 0.999, kind: 2, dir: 1 });
                step(0.5);
                return { tray: tray.length, trays, tiles: tiles.filter((t) => t.dir > 0).length };
            });
            expect(s.tray).toBe(0);
            expect(s.trays).toBe(2);
            expect(s.tiles).toBe(0);
        });

        test('a basket arriving at a full tray spills', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                tray.length = 0;
                tray.push(0, 0, 0, 0, 0);
                tiles.length = 0;
                tiles.push({ lane: trayLane, depth: 0.999, kind: 4, dir: 1 });
                step(0.5);
                return { tray: tray.length, trays };
            });
            expect(s.tray).toBe(5);
            expect(s.trays).toBe(2);
        });
    });

    // -----------------------------------------------------------------------
    // Setting baskets down
    // -----------------------------------------------------------------------
    test.describe('setting down', () => {
        test('set down moves the bottom basket of the stack into the storehouse', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                tray.length = 0;
                tray.push(1, 2, 3);
                trayLane = 4;
                setDown();
                return { tray: [...tray], col: [...well[4]] };
            });
            expect(s.tray).toEqual([2, 3]);
            expect(s.col).toEqual([1]);
        });

        test('baskets pile up from the bottom of the bin', async ({ page }) => {
            const col = await page.evaluate(() => {
                startGame();
                tray.length = 0;
                tray.push(0, 1, 2);
                trayLane = 1;
                setDown();
                setDown();
                return [...well[1]];
            });
            expect(col).toEqual([0, 1]);
        });

        test('Space sets a basket down while the game is running', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { tray.length = 0; tray.push(2); trayLane = 0; });
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => well[0].length)).toBe(1);
        });

        test('ArrowDown sets a basket down', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { tray.length = 0; tray.push(2); trayLane = 3; });
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => well[3].length)).toBe(1);
        });

        test('set down does nothing with an empty tray', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                setDown();
                return { well: well.map((c) => c.length), trays };
            });
            expect(s.well).toEqual([0, 0, 0, 0, 0]);
            expect(s.trays).toBe(3);
        });

        test('a full bin refuses the basket and costs nothing', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                trayLane = 2;
                well[2] = [0, 1, 0, 1, 0];
                tray.length = 0;
                tray.push(2);
                setDown();
                return { col: well[2].length, tray: tray.length, trays };
            });
            expect(s).toEqual({ col: 5, tray: 1, trays: 3 });
        });
    });

    // -----------------------------------------------------------------------
    // Throwing back
    // -----------------------------------------------------------------------
    test.describe('throwing back', () => {
        test('throw back takes the basket from the top of the stack', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                tray.length = 0;
                tray.push(1, 2, 3);
                throwBack();
                return { tray: [...tray], up: tiles.filter((t) => t.dir < 0).length };
            });
            expect(s.tray).toEqual([1, 2]);
            expect(s.up).toBe(1);
        });

        test('ArrowUp throws a basket back', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { tray.length = 0; tray.push(1, 2); });
            await page.keyboard.press('ArrowUp');
            expect(await page.evaluate(() => tray.length)).toBe(1);
        });

        test('a thrown-back basket leaves play without costing a tray', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                tray.length = 0;
                tray.push(1);
                throwBack();
                // Step until the thrown basket has left, clearing anything new
                // that the chute drops so only the throw-back is measured.
                for (let i = 0; i < 60 && tiles.some((t) => t.dir < 0); i++) {
                    step(0.1);
                    for (let j = tiles.length - 1; j >= 0; j--) {
                        if (tiles[j].dir > 0) tiles.splice(j, 1);
                    }
                }
                return { up: tiles.filter((t) => t.dir < 0).length, trays };
            });
            expect(s.up).toBe(0);
            expect(s.trays).toBe(3);
        });

        test('throw back does nothing with an empty tray', async ({ page }) => {
            const n = await page.evaluate(() => {
                startGame();
                tiles.length = 0;
                throwBack();
                return tiles.length;
            });
            expect(n).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // findLines — the rules of the storehouse, checked directly
    // -----------------------------------------------------------------------
    test.describe('finding lines', () => {
        test('three of a kind across the bottom row is a line', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[2], [2], [2], [], []]));
            expect(lines).toHaveLength(1);
            expect(lines[0].len).toBe(3);
            expect(lines[0].dir).toBe('across');
            expect(lines[0].kind).toBe(2);
        });

        test('three of a kind up one bin is a line', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[], [1, 1, 1], [], [], []]));
            expect(lines).toHaveLength(1);
            expect(lines[0].dir).toBe('up');
            expect(lines[0].len).toBe(3);
        });

        test('three of a kind on the slant is a line', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[4], [0, 4], [0, 0, 4], [], []]));
            const slants = lines.filter((l) => l.dir === 'slant');
            expect(slants).toHaveLength(1);
            expect(slants[0].len).toBe(3);
            expect(slants[0].kind).toBe(4);
        });

        test('a backward slant counts too', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[1, 1, 3], [1, 3], [3], [], []]));
            expect(lines.some((l) => l.dir === 'slant' && l.kind === 3 && l.len === 3)).toBe(true);
        });

        test('four in a row is one line of four, not two of three', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[2], [2], [2], [2], []]));
            expect(lines).toHaveLength(1);
            expect(lines[0].len).toBe(4);
        });

        test('five in a row is one line of five', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[3], [3], [3], [3], [3]]));
            expect(lines).toHaveLength(1);
            expect(lines[0].len).toBe(5);
        });

        test('two of a kind is not a line', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[1], [1], [2], [], []]));
            expect(lines).toEqual([]);
        });

        test('an empty storehouse holds no lines', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[], [], [], [], []]));
            expect(lines).toEqual([]);
        });

        test('empty bins never join a line', async ({ page }) => {
            // Two columns of one, a gap, then another: nothing lines up.
            const lines = await page.evaluate(() => findLines([[1], [1], [], [1], [1]]));
            expect(lines).toEqual([]);
        });

        test('a line reports the cells it covers', async ({ page }) => {
            const line = await page.evaluate(() => findLines([[2], [2], [2], [], []])[0]);
            expect(line.cells).toEqual([
                { c: 0, r: 0 },
                { c: 1, r: 0 },
                { c: 2, r: 0 },
            ]);
        });

        test('two separate lines are both found', async ({ page }) => {
            const lines = await page.evaluate(() => findLines([[0, 1, 1, 1], [0], [0], [], []]));
            expect(lines).toHaveLength(2);
            expect(lines.map((l) => l.dir).sort()).toEqual(['across', 'up']);
        });
    });

    // -----------------------------------------------------------------------
    // collapse + scoring
    // -----------------------------------------------------------------------
    test.describe('settling and scoring', () => {
        test('collapse closes the gaps left by gathered baskets', async ({ page }) => {
            const out = await page.evaluate(() => collapse([[1, null, 2], [null], [], [null, null], [3]]));
            expect(out).toEqual([[1, 2], [], [], [], [3]]);
        });

        test('a line across is worth 50', async ({ page }) => {
            expect(await page.evaluate(() => lineScore(3, 'across', 1))).toBe(50);
        });

        test('a line up is worth double', async ({ page }) => {
            expect(await page.evaluate(() => lineScore(3, 'up', 1))).toBe(100);
        });

        test('a slanted line is worth triple', async ({ page }) => {
            expect(await page.evaluate(() => lineScore(3, 'slant', 1))).toBe(150);
        });

        test('longer lines are worth more', async ({ page }) => {
            const s = await page.evaluate(() => [lineScore(4, 'across', 1), lineScore(5, 'across', 1)]);
            expect(s).toEqual([150, 400]);
        });

        test('each link of a chain is worth more', async ({ page }) => {
            const s = await page.evaluate(() => [lineScore(3, 'across', 2), lineScore(3, 'across', 3)]);
            expect(s).toEqual([100, 150]);
        });
    });

    // -----------------------------------------------------------------------
    // Gathering in
    // -----------------------------------------------------------------------
    test.describe('gathering in', () => {
        test('setting down the third of a kind gathers the line and scores', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                well[0] = [2];
                well[1] = [2];
                trayLane = 2;
                tray.length = 0;
                tray.push(2);
                setDown();
                return { well: well.map((c) => c.length), score, lines: linesGathered };
            });
            expect(s.well).toEqual([0, 0, 0, 0, 0]);
            expect(s.score).toBe(50);
            expect(s.lines).toBe(1);
        });

        test('baskets above a gathered line settle down', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                well[0] = [2, 4];
                well[1] = [2, 0];
                trayLane = 2;
                tray.length = 0;
                tray.push(2);
                setDown();
                return well.map((c) => [...c]);
            });
            expect(s[0]).toEqual([4]);
            expect(s[1]).toEqual([0]);
            expect(s[2]).toEqual([]);
        });

        test('a settling that makes a fresh line chains for more', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                // Lane 0 holds figs-grapes-figs-figs; the grapes at row 1 are
                // part of an across line that a third bunch completes. Gathering
                // it drops the figs above into a line of their own.
                well[0] = [3, 1, 3, 3];
                well[1] = [0, 1];
                well[2] = [4];
                trayLane = 2;
                tray.length = 0;
                tray.push(1);
                const before = findLines(well).length;
                setDown();
                return { before, score, lines: linesGathered, well: well.map((c) => [...c]) };
            });
            expect(s.before).toBe(0);
            expect(s.lines).toBe(2);
            // 50 for the across line of grapes, then 50 x 2 (up) x 2 (chain) for the figs.
            expect(s.score).toBe(250);
            expect(s.well[0]).toEqual([]);
        });

        test('the HUD score and goal update when a line is gathered', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                well[0] = [2];
                well[1] = [2];
                trayLane = 2;
                tray.length = 0;
                tray.push(2);
                setDown();
            });
            await expect(page.locator('#score')).toHaveText('50');
            await expect(page.locator('#goal')).toHaveText('1 / 3');
        });
    });

    // -----------------------------------------------------------------------
    // Waves
    // -----------------------------------------------------------------------
    test.describe('waves', () => {
        test('each wave asks for one more line', async ({ page }) => {
            const goals = await page.evaluate(() => [1, 2, 3, 4].map(goalFor));
            expect(goals).toEqual([3, 4, 5, 6]);
        });

        test('baskets fall faster and thicker each wave', async ({ page }) => {
            const s = await page.evaluate(() => ({
                speeds: [1, 2, 5].map(fallSpeed),
                gaps: [1, 2, 5].map(spawnInterval),
            }));
            expect(s.speeds[1]).toBeGreaterThan(s.speeds[0]);
            expect(s.speeds[2]).toBeGreaterThan(s.speeds[1]);
            expect(s.gaps[1]).toBeLessThan(s.gaps[0]);
            expect(s.gaps[2]).toBeLessThan(s.gaps[1]);
        });

        test('the gap between baskets never shrinks below a floor', async ({ page }) => {
            expect(await page.evaluate(() => spawnInterval(99))).toBeGreaterThan(0.3);
        });

        test('meeting the goal starts the next wave with a bonus', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                linesGathered = goal - 1;
                score = 0;
                well[0] = [2];
                well[1] = [2];
                trayLane = 2;
                tray.length = 0;
                tray.push(2);
                setDown();
                return { wave, score, lines: linesGathered, goal, well: well.map((c) => c.length), tray: tray.length, tiles: tiles.length };
            });
            expect(s.wave).toBe(2);
            expect(s.score).toBe(150); // 50 for the line + 100 wave bonus
            expect(s.lines).toBe(0);
            expect(s.goal).toBe(4);
            expect(s.well).toEqual([0, 0, 0, 0, 0]);
            expect(s.tray).toBe(0);
            expect(s.tiles).toBe(0);
        });

        test('the HUD shows the new wave', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                linesGathered = goal - 1;
                well[0] = [2];
                well[1] = [2];
                trayLane = 2;
                tray.length = 0;
                tray.push(2);
                setDown();
            });
            await expect(page.locator('#wave')).toHaveText('2');
            await expect(page.locator('#goal')).toHaveText('0 / 4');
        });
    });

    // -----------------------------------------------------------------------
    // Spilling out of trays
    // -----------------------------------------------------------------------
    test.describe('game over', () => {
        test('spilling three baskets ends the game', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const other = trayLane === 0 ? 1 : 0;
                for (let i = 0; i < 3; i++) {
                    tiles.length = 0;
                    tiles.push({ lane: other, depth: 0.999, kind: 1, dir: 1 });
                    step(0.2);
                }
                return { state, trays };
            });
            expect(s.trays).toBe(0);
            expect(s.state).toBe('over');
        });

        test('the overlay reports the end of the harvest and the score', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                score = 320;
                trays = 1;
                const other = trayLane === 0 ? 1 : 0;
                tiles.length = 0;
                tiles.push({ lane: other, depth: 0.999, kind: 1, dir: 1 });
                step(0.2);
            });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-score')).toContainText('320');
        });

        test('the best score is kept after the game ends', async ({ page }) => {
            const best = await page.evaluate(() => {
                startGame();
                score = 777;
                trays = 1;
                const other = trayLane === 0 ? 1 : 0;
                tiles.length = 0;
                tiles.push({ lane: other, depth: 0.999, kind: 1, dir: 1 });
                step(0.2);
                return window.localStorage.getItem('firstfruits-best');
            });
            expect(best).toBe('777');
        });

        test('Space starts a fresh harvest after the game ends', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                trays = 1;
                const other = trayLane === 0 ? 1 : 0;
                tiles.length = 0;
                tiles.push({ lane: other, depth: 0.999, kind: 1, dir: 1 });
                step(0.2);
            });
            await page.keyboard.press('Space');
            const s = await page.evaluate(() => ({ state, trays, score }));
            expect(s).toEqual({ state: 'running', trays: 3, score: 0 });
        });

        test('nothing moves once the game is over', async ({ page }) => {
            const n = await page.evaluate(() => {
                startGame();
                trays = 1;
                const other = trayLane === 0 ? 1 : 0;
                tiles.length = 0;
                tiles.push({ lane: other, depth: 0.999, kind: 1, dir: 1 });
                step(0.2);
                tiles.push({ lane: 0, depth: 0.1, kind: 1, dir: 1 });
                const before = tiles[0].depth;
                step(1);
                return tiles[0].depth - before;
            });
            expect(n).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Pausing
    // -----------------------------------------------------------------------
    test.describe('pausing', () => {
        test('P pauses and resumes', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('KeyP');
            expect(await page.evaluate(() => state)).toBe('paused');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/paus/i);
            await page.keyboard.press('KeyP');
            expect(await page.evaluate(() => state)).toBe('running');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('baskets do not fall while paused', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                tiles.length = 0;
                tiles.push({ lane: 0, depth: 0.2, kind: 1, dir: 1 });
                togglePause();
                const before = tiles[0].depth;
                step(1);
                return tiles[0].depth - before;
            });
            expect(moved).toBe(0);
        });

        test('P does nothing before the game starts', async ({ page }) => {
            await page.keyboard.press('KeyP');
            expect(await page.evaluate(() => state)).toBe('idle');
        });
    });

    // -----------------------------------------------------------------------
    // The chute
    // -----------------------------------------------------------------------
    test.describe('the chute', () => {
        test('baskets appear over time', async ({ page }) => {
            const n = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 30; i++) step(0.1);
                return tiles.length;
            });
            expect(n).toBeGreaterThan(0);
        });

        test('a new basket starts at the top of a real lane with a real kind', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                tiles.length = 0;
                spawnTile();
                const t = tiles[0];
                return t.depth === 0 && t.dir === 1 && t.lane >= 0 && t.lane < COLS && t.kind >= 0 && t.kind < KINDS;
            });
            expect(ok).toBe(true);
        });

        test('baskets fall down the chute as time passes', async ({ page }) => {
            const d = await page.evaluate(() => {
                startGame();
                tiles.length = 0;
                tiles.push({ lane: 0, depth: 0, kind: 1, dir: 1 });
                step(0.5);
                return tiles[0].depth;
            });
            expect(d).toBeGreaterThan(0);
            expect(d).toBeLessThan(1);
        });

        test('a seeded chute always drops the same baskets', async ({ page }) => {
            const [a, b] = await page.evaluate(() => {
                const run = () => {
                    seedRng(99);
                    tiles.length = 0;
                    for (let i = 0; i < 6; i++) spawnTile();
                    return tiles.map((t) => `${t.lane}:${t.kind}`).join(',');
                };
                startGame();
                return [run(), run()];
            });
            expect(a).toBe(b);
            expect(a.split(',')).toHaveLength(6);
        });
    });

    // -----------------------------------------------------------------------
    // Playing through
    // -----------------------------------------------------------------------
    test.describe('playing through', () => {
        test('a run of frames logs no errors and leaves the game consistent', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(String(e)));
            page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
            const s = await page.evaluate(() => {
                seedRng(5);
                startGame();
                for (let i = 0; i < 400; i++) {
                    step(1 / 60);
                    if (i % 7 === 0) moveTray(i % 2 ? 1 : -1);
                    if (i % 11 === 0) setDown();
                    if (i % 97 === 0) throwBack();
                }
                return {
                    state,
                    score,
                    trays,
                    tray: tray.length,
                    cols: well.map((c) => c.length),
                    kinds: well.flat().every((k) => k >= 0 && k < KINDS),
                };
            });
            expect(errors).toEqual([]);
            expect(['running', 'over']).toContain(s.state);
            expect(s.tray).toBeLessThanOrEqual(5);
            expect(Math.max(...s.cols)).toBeLessThanOrEqual(5);
            expect(s.kinds).toBe(true);
            expect(s.score).toBeGreaterThanOrEqual(0);
        });

        test('the storehouse never ends up with a line left standing', async ({ page }) => {
            const left = await page.evaluate(() => {
                seedRng(12);
                startGame();
                for (let i = 0; i < 600; i++) {
                    step(1 / 60);
                    if (i % 5 === 0) moveTray(i % 3 ? 1 : -1);
                    if (i % 9 === 0) setDown();
                }
                return findLines(well).length;
            });
            expect(left).toBe(0);
        });

        test('the canvas keeps painting while the game runs', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.waitForTimeout(400);
            const len = await page.evaluate(() => canvas.toDataURL().length);
            expect(len).toBeGreaterThan(2000);
        });

        test('clicking the board sets a basket down', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { tray.length = 0; tray.push(1); });
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.click(box.x + box.width / 2, box.y + box.height - 40);
            expect(await page.evaluate(() => tray.length)).toBe(0);
        });
    });
});
