const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Drops a lamb right in front of the shepherd and waits for him to reach it.
// The flock is put back in the middle of the pasture first so a long run of
// lambs never walks into the hedge; row 10 is kept clear in every pasture.
async function gather(page, n = 1) {
    for (let i = 0; i < n; i++) {
        const before = await page.evaluate(() => score);
        await page.evaluate(() => {
            snake = [{ x: 9, y: 10 }, { x: 8, y: 10 }];
            dir = DIR.ArrowRight;
            pendingDir = null;
            food = { x: 10, y: 10 };
        });
        await page.waitForFunction((b) => score > b || state !== 'running', before, { timeout: 4000 });
    }
}

// Sends the shepherd straight into the hedge on the right-hand edge.
async function walkIntoTheEdge(page) {
    const before = await page.evaluate(() => lives);
    await page.evaluate(() => {
        snake = [{ x: COLS - 1, y: 10 }, { x: COLS - 2, y: 10 }];
        dir = DIR.ArrowRight;
        pendingDir = null;
    });
    await page.waitForFunction((b) => lives < b, before, { timeout: 4000 });
}

test.describe('Lost Sheep', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Lost Sheep', async ({ page }) => {
            await expect(page).toHaveTitle('Lost Sheep');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts to press a key', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('Press an arrow key');
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('canvas is 500×500', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toHaveAttribute('width', '500');
            await expect(canvas).toHaveAttribute('height', '500');
        });

        test('snake starts with 3 segments', async ({ page }) => {
            const len = await page.evaluate(() => snake.length);
            expect(len).toBe(3);
        });

        test('the shepherd starts with three searches', async ({ page }) => {
            expect(await page.evaluate(() => lives)).toBe(3);
            await expect(page.locator('#lives')).toHaveText('3');
        });
    });

    // -----------------------------------------------------------------------
    // The twelve pastures
    // -----------------------------------------------------------------------
    test.describe('the twelve pastures', () => {
        test('there are twelve pastures', async ({ page }) => {
            expect(await page.evaluate(() => PASTURES.length)).toBe(12);
        });

        test('every pasture is named, has a reference, a quota and a speed', async ({ page }) => {
            const bad = await page.evaluate(() =>
                PASTURES.filter((p) =>
                    !p.name || !p.ref || !(p.quota > 0) || !(p.tickMs > 0) || !Array.isArray(p.walls)
                ).map((p) => p.name || '(unnamed)')
            );
            expect(bad).toEqual([]);
        });

        test('the quota rises and the flock quickens as the pastures go on', async ({ page }) => {
            const { quotas, ticks } = await page.evaluate(() => ({
                quotas: PASTURES.map((p) => p.quota),
                ticks: PASTURES.map((p) => p.tickMs),
            }));
            for (let i = 1; i < quotas.length; i++) {
                expect(quotas[i]).toBeGreaterThanOrEqual(quotas[i - 1]);
                expect(ticks[i]).toBeLessThanOrEqual(ticks[i - 1]);
            }
            expect(quotas[11]).toBeGreaterThan(quotas[0]);
            expect(ticks[11]).toBeLessThan(ticks[0]);
        });

        test('later pastures are hedged with stone walls', async ({ page }) => {
            const walled = await page.evaluate(() => PASTURES.filter((p) => p.walls.length > 0).length);
            expect(walled).toBeGreaterThanOrEqual(10);
        });

        test('no pasture walls the shepherd in where he starts', async ({ page }) => {
            const blocked = await page.evaluate(() =>
                PASTURES.filter((p) =>
                    wallCells(p.walls).some((c) => c.y === 10 && c.x >= 8 && c.x <= 15)
                ).map((p) => p.name)
            );
            expect(blocked).toEqual([]);
        });

        test('the HUD names the first pasture and its reference', async ({ page }) => {
            await expect(page.locator('#pasture-count')).toContainText('Pasture 1 of 12');
            const first = await page.evaluate(() => PASTURES[0]);
            await expect(page.locator('#pasture-name')).toHaveText(first.name);
            await expect(page.locator('#pasture-ref')).toContainText(first.ref);
        });

        test('the HUD counts the lambs gathered against the quota', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            const quota = await page.evaluate(() => PASTURES[0].quota);
            await expect(page.locator('#gathered')).toHaveText(`0 / ${quota}`);
            await gather(page, 1);
            await expect(page.locator('#gathered')).toHaveText(`1 / ${quota}`);
        });

        test('gathering the quota clears the pasture', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await gather(page, await page.evaluate(() => PASTURES[0].quota));
            expect(await page.evaluate(() => state)).toBe('cleared');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Gathered');
        });

        test('clearing a pasture pays a bonus', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            const quota = await page.evaluate(() => PASTURES[0].quota);
            await gather(page, quota - 1);
            const before = await page.evaluate(() => score);
            await gather(page, 1);
            const after = await page.evaluate(() => score);
            expect(after - before).toBeGreaterThan(LAMB_POINTS);
        });

        test('the next pasture starts with a fresh flock and an empty count', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await gather(page, await page.evaluate(() => PASTURES[0].quota));
            await page.keyboard.press('ArrowRight');
            await expect(page.locator('#pasture-count')).toContainText('Pasture 2 of 12');
            const second = await page.evaluate(() => PASTURES[1]);
            await expect(page.locator('#pasture-name')).toHaveText(second.name);
            await expect(page.locator('#gathered')).toHaveText(`0 / ${second.quota}`);
            expect(await page.evaluate(() => snake.length)).toBe(3);
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the walls of the current pasture are loaded into play', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => setPasture(6));
            const inPlay = await page.evaluate(() => walls.length);
            const expected = await page.evaluate(() => wallCells(PASTURES[5].walls).length);
            expect(inPlay).toBe(expected);
            expect(inPlay).toBeGreaterThan(0);
        });

        test('clearing the twelfth pasture wins the game', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => setPasture(12));
            await gather(page, await page.evaluate(() => PASTURES[11].quota));
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay-title')).toContainText('Home');
        });

        test('the furthest pasture reached is remembered', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await gather(page, await page.evaluate(() => PASTURES[0].quota));
            await page.keyboard.press('ArrowRight');
            await expect.poll(() => page.evaluate(() => Number(localStorage.getItem('sheep-pasture')))).toBeGreaterThanOrEqual(2);
            await page.reload();
            await expect(page.locator('#overlay-sub')).toContainText('Press an arrow key');
            await expect(page.locator('#furthest')).toContainText('2');
        });
    });

    // -----------------------------------------------------------------------
    // Stone walls
    // -----------------------------------------------------------------------
    test.describe('stone walls', () => {
        test('walking into a wall costs a search', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => {
                setPasture(4);
                // Stand the shepherd one step to the left of a wall cell.
                const w = walls[0];
                snake = [{ x: w.x - 1, y: w.y }, { x: w.x - 2, y: w.y }];
                dir = DIR.ArrowRight;
                pendingDir = null;
            });
            await page.waitForFunction(() => lives === 2, null, { timeout: 4000 });
            expect(await page.evaluate(() => state)).toBe('lost');
        });

        test('a lamb never rests on a wall or in the flock', async ({ page }) => {
            const clash = await page.evaluate(() => {
                let bad = 0;
                for (let p = 1; p <= PASTURES.length; p++) {
                    setPasture(p);
                    for (let i = 0; i < 200; i++) {
                        const c = randomCell();
                        if (walls.some((w) => w.x === c.x && w.y === c.y)) bad++;
                        if (snake.some((s) => s.x === c.x && s.y === c.y)) bad++;
                    }
                }
                return bad;
            });
            expect(clash).toBe(0);
        });

        test('a lamb always rests where the shepherd can reach it', async ({ page }) => {
            const unreachable = await page.evaluate(() => {
                let bad = 0;
                for (let p = 1; p <= PASTURES.length; p++) {
                    setPasture(p);
                    const canReach = reachableCells();
                    for (let i = 0; i < 60; i++) {
                        const c = randomCell();
                        if (!canReach.has(c.y * COLS + c.x)) bad++;
                    }
                }
                return bad;
            });
            expect(unreachable).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('arrow key dismisses overlay', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('WASD key dismisses overlay', async ({ page }) => {
            await page.keyboard.press('d');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start Game button dismisses overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('game state is running after start', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('a new game always begins in the first pasture', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => setPasture(7));
            await page.evaluate(() => endGame());
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => pasture)).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Snake movement
    // -----------------------------------------------------------------------
    test.describe('snake movement', () => {
        test('snake head moves right after ArrowRight', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            const startX = await page.evaluate(() => snake[0].x);
            await page.waitForTimeout(500); // ≥3 ticks at 150 ms
            const endX = await page.evaluate(() => snake[0].x);
            expect(endX).toBeGreaterThan(startX);
        });

        test('snake head moves down after ArrowDown', async ({ page }) => {
            await page.keyboard.press('ArrowDown');
            const startY = await page.evaluate(() => snake[0].y);
            await page.waitForTimeout(500);
            const endY = await page.evaluate(() => snake[0].y);
            expect(endY).toBeGreaterThan(startY);
        });

        test('direction reversal is ignored', async ({ page }) => {
            // Start moving right, immediately press left — should keep going right
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowLeft');
            await page.waitForTimeout(200);
            const dx = await page.evaluate(() => dir.x);
            expect(dx).toBe(1); // still moving right
        });
    });

    // -----------------------------------------------------------------------
    // Eating food
    // -----------------------------------------------------------------------
    test.describe('eating food', () => {
        test('score increments when food is eaten', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            // Place food one step ahead of the snake's head
            await page.evaluate(() => {
                food = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
            });
            await page.waitForTimeout(200);
            const score = parseInt(await page.locator('#score').textContent());
            expect(score).toBeGreaterThanOrEqual(1);
        });

        test('a lamb is worth ten points', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await gather(page, 1);
            expect(await page.evaluate(() => score)).toBe(LAMB_POINTS);
        });

        test('snake grows when food is eaten', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            const initialLength = await page.evaluate(() => snake.length);
            await page.evaluate(() => {
                food = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
            });
            await page.waitForTimeout(200);
            const newLength = await page.evaluate(() => snake.length);
            expect(newLength).toBeGreaterThan(initialLength);
        });

        test('score display updates in the DOM', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => {
                food = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
            });
            await page.waitForTimeout(200);
            await expect(page.locator('#score')).not.toHaveText('0');
        });
    });

    // -----------------------------------------------------------------------
    // Pause / resume
    // -----------------------------------------------------------------------
    test.describe('pause and resume', () => {
        test('P key pauses a running game', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('p');
            const s = await page.evaluate(() => state);
            expect(s).toBe('paused');
        });

        test('pause overlay shows "Paused"', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Paused');
        });

        test('P key resumes a paused game', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('p');
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('Resume button resumes a paused game', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('p');
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('snake does not move while paused', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('p');
            const headBefore = await page.evaluate(() => ({ ...snake[0] }));
            await page.waitForTimeout(400);
            const headAfter = await page.evaluate(() => ({ ...snake[0] }));
            expect(headAfter).toEqual(headBefore);
        });
    });

    // -----------------------------------------------------------------------
    // Searches and game over
    // -----------------------------------------------------------------------
    test.describe('searches and game over', () => {
        test('hitting the pasture edge costs a search, not the game', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await walkIntoTheEdge(page);
            expect(await page.evaluate(() => lives)).toBe(2);
            expect(await page.evaluate(() => state)).toBe('lost');
            await expect(page.locator('#lives')).toHaveText('2');
            await expect(page.locator('#overlay-title')).toContainText('Slipped Away');
        });

        test('a lost search starts the same pasture over', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => setPasture(3));
            await gather(page, 2);
            await walkIntoTheEdge(page);
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => pasture)).toBe(3);
            expect(await page.evaluate(() => gathered)).toBe(0);
            expect(await page.evaluate(() => snake.length)).toBe(3);
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('points from an unfinished pasture are not kept', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await gather(page, 2);
            expect(await page.evaluate(() => score)).toBe(2 * LAMB_POINTS);
            await walkIntoTheEdge(page);
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => score)).toBe(0);
        });

        test('losing all three searches ends the game', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            for (let i = 0; i < 2; i++) {
                await walkIntoTheEdge(page);
                await page.keyboard.press('ArrowRight');
            }
            await walkIntoTheEdge(page);
            expect(await page.evaluate(() => lives)).toBe(0);
            expect(await page.evaluate(() => state)).toBe('over');
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
        });

        test('game over overlay is shown', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
        });

        test('game over score element shows points', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            // Eat one food item so score > 0
            await page.evaluate(() => {
                food = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
            });
            await page.waitForTimeout(200);
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
            await expect(page.locator('#overlay-score')).toContainText('pts');
        });

        test('Play Again button is visible after game over', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => endGame());
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('arrow key after game over restarts with score 0', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => endGame());
            await page.keyboard.press('ArrowRight');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#lives')).toHaveText('3');
        });

        test('best score updates on game over if score is higher', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            // Eat 3 food items
            for (let i = 0; i < 3; i++) {
                await page.evaluate(() => {
                    food = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
                });
                await page.waitForTimeout(200);
            }
            await page.evaluate(() => endGame());
            const best = parseInt(await page.locator('#best').textContent());
            expect(best).toBeGreaterThanOrEqual(3);
        });

        test('best score persists to localStorage', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => {
                food = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
            });
            await page.waitForTimeout(200);
            await page.evaluate(() => endGame());
            const stored = await page.evaluate(() => localStorage.getItem('snake-best'));
            expect(parseInt(stored)).toBeGreaterThanOrEqual(1);
        });
    });

    // -----------------------------------------------------------------------
    // Restarting a pasture
    // -----------------------------------------------------------------------
    test.describe('restarting a pasture', () => {
        test('R starts the current pasture over without spending a search', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            await page.evaluate(() => setPasture(5));
            await gather(page, 1);
            await page.keyboard.press('r');
            await page.waitForFunction(() => gathered === 0, null, { timeout: 2000 });
            expect(await page.evaluate(() => pasture)).toBe(5);
            expect(await page.evaluate(() => lives)).toBe(3);
            expect(await page.evaluate(() => snake.length)).toBe(3);
            expect(await page.evaluate(() => state)).toBe('running');
        });
    });

    // -----------------------------------------------------------------------
    // A pasture that fits the screen
    // -----------------------------------------------------------------------
    test.describe('fitting the screen', () => {
        const sizes = [
            { width: 1280, height: 800 },
            { width: 1024, height: 640 },
            { width: 800, height: 600 },
            { width: 420, height: 740 },
        ];

        for (const size of sizes) {
            test(`the whole pasture is on screen at ${size.width}×${size.height}`, async ({ page }) => {
                await page.setViewportSize(size);
                await page.goto(GAME_URL);
                const m = await page.evaluate(() => {
                    const r = document.querySelector('#canvas').getBoundingClientRect();
                    return {
                        scrollW: document.documentElement.scrollWidth,
                        scrollH: document.documentElement.scrollHeight,
                        innerW: window.innerWidth,
                        innerH: window.innerHeight,
                        left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width,
                    };
                });
                expect(m.scrollW, 'no sideways scrolling').toBeLessThanOrEqual(m.innerW + 1);
                expect(m.scrollH, 'no vertical scrolling').toBeLessThanOrEqual(m.innerH + 1);
                expect(m.left).toBeGreaterThanOrEqual(-1);
                expect(m.right).toBeLessThanOrEqual(m.innerW + 1);
                expect(m.bottom).toBeLessThanOrEqual(m.innerH + 1);
                expect(m.width, 'the pasture is square').toBeGreaterThan(200);
            });
        }

        test('the pasture is drawn square whatever its size on screen', async ({ page }) => {
            await page.setViewportSize({ width: 1024, height: 640 });
            await page.goto(GAME_URL);
            const r = await page.locator('#canvas').boundingBox();
            expect(Math.abs(r.width - r.height)).toBeLessThanOrEqual(2);
        });
    });
});

// Points a single lamb is worth. Mirrored from the game so the tests read as
// the game does; the game is the source of truth and is checked against it.
const LAMB_POINTS = 10;

test('the game and the tests agree on what a lamb is worth', async ({ page }) => {
    await page.goto(GAME_URL);
    expect(await page.evaluate(() => LAMB_POINTS)).toBe(LAMB_POINTS);
});
