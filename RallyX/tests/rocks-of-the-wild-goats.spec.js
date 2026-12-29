const { test, expect } = require('@playwright/test');
const { SETTLE, open } = require('./helpers');

test.describe('Rocks of the Wild Goats', () => {
    test.beforeEach(async ({ page }) => {
        // Test-only helper: drive the runner over every friend still on the board.
        await page.addInitScript(() => {
            // Find an open tile whose neighbour in `open` is clear and whose
            // neighbour in `blocked` (optional) is a wall, so the running tests
            // work whatever maze the generator produced.
            window.findTile = (open, blocked) => {
                for (let y = 1; y < ROWS - 1; y++) {
                    for (let x = 1; x < COLS - 1; x++) {
                        if (isWall(x, y)) continue;
                        if (isWall(x + open[0], y + open[1])) continue;
                        if (blocked && !isWall(x + blocked[0], y + blocked[1])) continue;
                        return [x, y];
                    }
                }
                throw new Error('no tile matching ' + JSON.stringify([open, blocked]));
            };
            // Find a tile whose neighbour in `dir` is open but the tile beyond
            // that is a wall — a corridor the runner can drive into and then run
            // out of.
            window.findDeadEnd = (dir) => {
                for (let y = 1; y < ROWS - 1; y++) {
                    for (let x = 1; x < COLS - 1; x++) {
                        if (isWall(x, y)) continue;
                        if (isWall(x + dir[0], y + dir[1])) continue;
                        if (!isWall(x + dir[0] * 2, y + dir[1] * 2)) continue;
                        return [x, y];
                    }
                }
                throw new Error('no dead end along ' + JSON.stringify(dir));
            };
            window.gatherAll = () => {
                const remaining = friends.length;
                for (let i = 0; i < remaining; i++) {
                    const f = friends[0];
                    placeRunnerAt(Math.floor(f.x / TILE), Math.floor(f.y / TILE));
                    step(0.016);
                }
            };
        });
        await open(page);
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Rocks of the Wild Goats', async ({ page }) => {
            await expect(page).toHaveTitle('Rocks of the Wild Goats');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts the player to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText(/space|start/i);
        });

        test('score starts at 0 and lives at 3', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#lives')).toHaveText('3');
        });

        test('level starts at 1', async ({ page }) => {
            await expect(page.locator('#level')).toHaveText('1/12');
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('stepping while idle does nothing', async ({ page }) => {
            const moved = await page.evaluate(() => {
                const before = { x: runner.x, y: runner.y, grain };
                for (let i = 0; i < 30; i++) step(0.016);
                return runner.x !== before.x || runner.y !== before.y || grain !== before.grain;
            });
            expect(moved).toBe(false);
        });

        test('best score loads from localStorage', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('rally-x-best', '4200'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('4200');
        });
    });

    // -----------------------------------------------------------------------
    // The maze
    // -----------------------------------------------------------------------
    test.describe('maze', () => {
        test('the world is bigger than the viewport', async ({ page }) => {
            const g = await page.evaluate(() => ({ ww: WORLD_W, wh: WORLD_H, vw: viewW, vh: viewH }));
            expect(g.ww).toBeGreaterThan(g.vw);
            expect(g.wh).toBeGreaterThan(g.vh);
        });

        test('the maze is walled all the way around', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                for (let c = 0; c < COLS; c++) {
                    if (!isWall(c, 0) || !isWall(c, ROWS - 1)) return false;
                }
                for (let r = 0; r < ROWS; r++) {
                    if (!isWall(0, r) || !isWall(COLS - 1, r)) return false;
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('tiles outside the grid count as walls', async ({ page }) => {
            const ok = await page.evaluate(() => isWall(-1, 5) && isWall(5, -1) && isWall(COLS, 5) && isWall(5, ROWS));
            expect(ok).toBe(true);
        });

        test('the runner starts on an open tile', async ({ page }) => {
            const open = await page.evaluate(() => {
                startGame();
                return !isWall(Math.floor(runner.x / TILE), Math.floor(runner.y / TILE));
            });
            expect(open).toBe(true);
        });

        test('every friend is reachable from the start', async ({ page }) => {
            const unreachable = await page.evaluate(() => {
                startGame();
                const start = [Math.floor(runner.x / TILE), Math.floor(runner.y / TILE)];
                const seen = new Set([start.join(',')]);
                const queue = [start];
                while (queue.length) {
                    const [cx, cy] = queue.shift();
                    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                        const nx = cx + dx, ny = cy + dy, key = nx + ',' + ny;
                        if (isWall(nx, ny) || seen.has(key)) continue;
                        seen.add(key);
                        queue.push([nx, ny]);
                    }
                }
                return friends.filter((f) => !seen.has(Math.floor(f.x / TILE) + ',' + Math.floor(f.y / TILE))).length;
            });
            expect(unreachable).toBe(0);
        });

        test('the same level always generates the same maze', async ({ page }) => {
            const same = await page.evaluate(() => {
                startGame();
                const a = maze.map((row) => row.join('')).join('|');
                startGame();
                const b = maze.map((row) => row.join('')).join('|');
                return a === b;
            });
            expect(same).toBe(true);
        });

        test('a different level generates a different maze', async ({ page }) => {
            const different = await page.evaluate(() => {
                startGame();
                const a = maze.map((row) => row.join('')).join('|');
                level = 2;
                buildLevel();
                const b = maze.map((row) => row.join('')).join('|');
                return a !== b;
            });
            expect(different).toBe(true);
        });

        test('the maze has loops, not just dead ends', async ({ page }) => {
            const { nodes, edges } = await page.evaluate(() => {
                startGame();
                let nodes = 0, edges = 0;
                for (let y = 0; y < ROWS; y++) {
                    for (let x = 0; x < COLS; x++) {
                        if (isWall(x, y)) continue;
                        nodes++;
                        if (!isWall(x + 1, y)) edges++;
                        if (!isWall(x, y + 1)) edges++;
                    }
                }
                return { nodes, edges };
            });
            // A tree (a perfect maze) has exactly nodes - 1 edges; anything more
            // means the carving step opened real loops to drive around.
            expect(edges).toBeGreaterThan(nodes - 1);
        });
    });

    // -----------------------------------------------------------------------
    // Starting a game
    // -----------------------------------------------------------------------
    test.describe('starting', () => {
        test('Space starts the game', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('playing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the Start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('a fresh game resets score, lives, level and grain', async ({ page }) => {
            const s = await page.evaluate(() => {
                score = 999; lives = 1; level = 4; grain = 3;
                startGame();
                return { score, lives, level, grain, max: GRAIN_MAX, start: START_LIVES };
            });
            expect(s.score).toBe(0);
            expect(s.lives).toBe(s.start);
            expect(s.level).toBe(1);
            expect(s.grain).toBe(s.max);
        });

        test('a fresh level places all the friends', async ({ page }) => {
            const n = await page.evaluate(() => {
                startGame();
                return { friends: friends.length, want: PLACES[level - 1].friends };
            });
            expect(n.friends).toBe(n.want);
        });

        test('exactly one friend is the singer friend', async ({ page }) => {
            const singers = await page.evaluate(() => {
                startGame();
                return friends.filter((f) => f.singer).length;
            });
            expect(singers).toBe(1);
        });

        test('no friend sits on top of the runner', async ({ page }) => {
            const minDist = await page.evaluate(() => {
                startGame();
                return Math.min(...friends.map((f) => Math.hypot(f.x - runner.x, f.y - runner.y))) / TILE;
            });
            expect(minDist).toBeGreaterThanOrEqual(4);
        });

        test('searchers are on the board and on open tiles', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                return {
                    count: searchers.length,
                    allOpen: searchers.every((e) => !isWall(Math.floor(e.x / TILE), Math.floor(e.y / TILE))),
                };
            });
            expect(s.count).toBeGreaterThanOrEqual(2);
            expect(s.allOpen).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Running
    // -----------------------------------------------------------------------
    test.describe('running', () => {
        test('the runner runs in the direction it faces', async ({ page }) => {
            const d = await page.evaluate(() => {
                startGame();
                placeRunnerAt(...findTile([1, 0]));
                setDirection(1, 0);
                const before = runner.x;
                for (let i = 0; i < 10; i++) step(0.016);
                return runner.x - before;
            });
            expect(d).toBeGreaterThan(0);
        });

        test('the runner turns when the new direction is open', async ({ page }) => {
            const dy = await page.evaluate(() => {
                startGame();
                placeRunnerAt(...findTile([0, 1]));
                setDirection(0, 1);
                const before = runner.y;
                for (let i = 0; i < 10; i++) step(0.016);
                return runner.y - before;
            });
            expect(dy).toBeGreaterThan(0);
        });

        for (const [name, dir] of [
            ['left', [-1, 0]],
            ['right', [1, 0]],
            ['up', [0, -1]],
            ['down', [0, 1]],
        ]) {
            test(`the runner will not turn ${name} into a wall`, async ({ page }) => {
                const s = await page.evaluate((dir) => {
                    startGame();
                    // A tile that is open the other way but walled off in `dir`.
                    const across = dir[0] === 0 ? [1, 0] : [0, 1];
                    const [cx, cy] = findTile(across, dir);
                    placeRunnerAt(cx, cy);
                    setDirection(dir[0], dir[1]);
                    for (let i = 0; i < 60; i++) step(0.016);
                    return {
                        tile: [Math.floor(runner.x / TILE), Math.floor(runner.y / TILE)],
                        want: [cx, cy],
                    };
                }, dir);
                // The runner coasts to the middle of its tile and stays there.
                expect(s.tile).toEqual(s.want);
            });

            test(`a runner running ${name} stops where the corridor ends`, async ({ page }) => {
                const s = await page.evaluate((dir) => {
                    // A tile whose neighbour is open but the tile beyond is a wall,
                    // so the runner has to be running when the corridor runs out.
                    startGame();
                    const [cx, cy] = findDeadEnd(dir);
                    placeRunnerAt(cx, cy);
                    setDirection(dir[0], dir[1]);
                    for (let i = 0; i < 60; i++) step(0.016);
                    return {
                        tile: [Math.floor(runner.x / TILE), Math.floor(runner.y / TILE)],
                        want: [cx + dir[0], cy + dir[1]],
                    };
                }, dir);
                expect(s.tile).toEqual(s.want);
            });
        }

        test('a turn into a wall is queued until it becomes possible', async ({ page }) => {
            const turned = await page.evaluate(() => {
                startGame();
                placeRunnerAt(...findTile([1, 0], [0, -1]));     // open right, wall above
                setDirection(1, 0);
                for (let i = 0; i < 5; i++) step(0.016);
                setDirection(0, -1);                          // up is a wall: impossible
                for (let i = 0; i < 5; i++) step(0.016);
                return { dir: { ...runner.dir }, next: { ...runner.nextDir } };
            });
            expect(turned.dir).toEqual({ x: 1, y: 0 });
            expect(turned.next).toEqual({ x: 0, y: -1 });
        });

        test('the runner never leaves the world', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
                for (let i = 0; i < 600; i++) {
                    if (i % 20 === 0) setDirection(...dirs[(i / 20) % 4]);
                    step(0.016);
                    if (runner.x < 0 || runner.y < 0 || runner.x > WORLD_W || runner.y > WORLD_H) return false;
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('the runner never ends a step inside a wall', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
                for (let i = 0; i < 900; i++) {
                    if (i % 13 === 0) setDirection(...dirs[(i / 13 | 0) % 4]);
                    step(0.016);
                    if (isWall(Math.floor(runner.x / TILE), Math.floor(runner.y / TILE))) return false;
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('arrow keys steer the runner', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => ({ ...runner.nextDir }))).toEqual({ x: 0, y: 1 });
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => ({ ...runner.nextDir }))).toEqual({ x: 1, y: 0 });
        });

        test('WASD steers the runner', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.press('s');
            expect(await page.evaluate(() => ({ ...runner.nextDir }))).toEqual({ x: 0, y: 1 });
            await page.keyboard.press('d');
            expect(await page.evaluate(() => ({ ...runner.nextDir }))).toEqual({ x: 1, y: 0 });
        });
    });

    // -----------------------------------------------------------------------
    // Camera / map
    // -----------------------------------------------------------------------
    test.describe('camera', () => {
        test('the camera keeps the runner on screen', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                placeRunnerAt(COLS - 2, ROWS - 2);
                setDirection(-1, 0);
                for (let i = 0; i < 200; i++) {
                    step(0.016);
                    const sx = runner.x - camera.x, sy = runner.y - camera.y;
                    if (sx < 0 || sy < 0 || sx > viewW || sy > viewH) return false;
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('the camera never shows outside the world', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                placeRunnerAt(1, 1);
                for (let i = 0; i < 30; i++) step(0.016);
                if (camera.x < 0 || camera.y < 0) return false;
                placeRunnerAt(COLS - 2, ROWS - 2);
                for (let i = 0; i < 30; i++) step(0.016);
                return camera.x + viewW <= WORLD_W && camera.y + viewH <= WORLD_H;
            });
            expect(ok).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Friends & scoring
    // -----------------------------------------------------------------------
    test.describe('friends', () => {
        test('reaching a friend gathers him and scores', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const f = friends.find((x) => !x.singer);
                placeRunnerAt(Math.floor(f.x / TILE), Math.floor(f.y / TILE));
                step(0.016);
                return { score, left: friends.length, points: FRIEND_POINTS };
            });
            expect(s.score).toBe(s.points);
            expect(s.left).toBe(7);
        });

        test('the friend counter in the HUD counts down', async ({ page }) => {
            await expect(page.locator('#friends')).toHaveText('8');
            await page.evaluate(() => {
                startGame();
                const f = friends.find((x) => !x.singer);
                placeRunnerAt(Math.floor(f.x / TILE), Math.floor(f.y / TILE));
                step(0.016);
            });
            await expect(page.locator('#friends')).toHaveText('7');
        });

        test('the singer friend doubles every friend collected after it', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const singer = friends.find((x) => x.singer);
                placeRunnerAt(Math.floor(singer.x / TILE), Math.floor(singer.y / TILE));
                step(0.016);
                const afterSinger = score;
                const next = friends.find((x) => !x.singer);
                placeRunnerAt(Math.floor(next.x / TILE), Math.floor(next.y / TILE));
                step(0.016);
                return { afterSinger, afterNext: score, points: FRIEND_POINTS };
            });
            expect(s.afterSinger).toBe(s.points);
            expect(s.afterNext - s.afterSinger).toBe(s.points * 2);
        });

        test('friends collected before the singer one score single', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const plain = friends.filter((x) => !x.singer).slice(0, 2);
                for (const f of plain) {
                    placeRunnerAt(Math.floor(f.x / TILE), Math.floor(f.y / TILE));
                    step(0.016);
                }
                return { score, points: FRIEND_POINTS };
            });
            expect(s.score).toBe(s.points * 2);
        });

        test('collecting every friend advances to the next level', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                gatherAll();
                nextPlace();
                return { level, friends: friends.length, grain, max: GRAIN_MAX, want: PLACES[level - 1].friends };
            });
            expect(s.level).toBe(2);
            expect(s.friends).toBe(s.want);
            expect(s.grain).toBe(s.max);
        });

        test('clearing a level awards a bonus for the grain left in the bag', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                grain = 20;
                gatherAll();
                const lean = score;
                startGame();
                grain = 80;
                gatherAll();
                return { lean, rich: score };
            });
            expect(s.rich).toBeGreaterThan(s.lean);
        });

        test('the level counter in the HUD updates', async ({ page }) => {
            await page.evaluate(() => { startGame(); gatherAll(); nextPlace(); });
            await expect(page.locator('#level')).toHaveText('2/12');
        });
    });

    // -----------------------------------------------------------------------
    // Grain
    // -----------------------------------------------------------------------
    test.describe('grain', () => {
        test('grain runs down on the way', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const before = grain;
                for (let i = 0; i < 60; i++) step(0.016);
                return { before, after: grain };
            });
            expect(s.after).toBeLessThan(s.before);
        });

        test('the grain gauge reflects the bag', async ({ page }) => {
            await page.evaluate(() => { startGame(); grain = GRAIN_MAX / 2; step(0); });
            const width = await page.locator('#grain-bar').evaluate((el) => el.style.width);
            expect(parseFloat(width)).toBeGreaterThan(45);
            expect(parseFloat(width)).toBeLessThan(55);
        });

        test('a low bag friends the gauge as low', async ({ page }) => {
            await page.evaluate(() => { startGame(); grain = 10; step(0); });
            await expect(page.locator('#grain-bar')).toHaveClass(/low/);
        });

        test('a full bag is not flagged low', async ({ page }) => {
            await page.evaluate(() => { startGame(); step(0); });
            await expect(page.locator('#grain-bar')).not.toHaveClass(/low/);
        });

        test('running out of grain costs a life', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                grain = 0.01;
                const before = lives;
                for (let i = 0; i < 5; i++) step(0.016);
                return { before, after: lives, grain };
            });
            expect(s.after).toBe(s.before - 1);
            expect(s.grain).toBeGreaterThan(0);
        });

        test('grain never goes negative', async ({ page }) => {
            const f = await page.evaluate(() => {
                startGame();
                grain = 0.001;
                for (let i = 0; i < 30; i++) step(0.016);
                return grain;
            });
            expect(f).toBeGreaterThanOrEqual(0);
        });
    });

    // -----------------------------------------------------------------------
    // Wild goats
    // -----------------------------------------------------------------------
    test.describe('wild goats', () => {
        test('scattering grain calls the goats and costs grain', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const before = grain;
                scatterGrain();
                return { herds: herds.length, spent: before - grain, cost: SCATTER_COST };
            });
            expect(s.herds).toBe(1);
            expect(s.spent).toBeCloseTo(s.cost, 5);
        });

        test('goats come behind the runner', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                placeRunnerAt(...findTile([1, 0]));
                setDirection(1, 0);
                for (let i = 0; i < 4; i++) step(0.016);
                scatterGrain();
                return { herdX: herds[0].x, runnerX: runner.x };
            });
            expect(s.herdX).toBeLessThan(s.runnerX);
        });

        test('grain cannot be scattered without enough grain', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                grain = SCATTER_COST - 1;
                scatterGrain();
                return { herds: herds.length, grain };
            });
            expect(s.herds).toBe(0);
            expect(s.grain).toBe(await page.evaluate(() => SCATTER_COST - 1));
        });

        test('Space scatters grain in play', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => herds.length)).toBe(1);
        });

        test('the goats wander off', async ({ page }) => {
            const left = await page.evaluate(() => {
                startGame();
                scatterGrain();
                const steps = Math.ceil(HERD_LIFE / 0.016) + 5;
                for (let i = 0; i < steps; i++) step(0.016);
                return herds.length;
            });
            expect(left).toBe(0);
        });

        test('a searcher who meets the goats is held up', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const e = searchers[0];
                herds.push({ x: e.x, y: e.y, life: HERD_LIFE });
                step(0.016);
                return { held: e.held, time: HELD_TIME };
            });
            expect(s.held).toBeGreaterThan(0);
            expect(s.held).toBeLessThanOrEqual(s.time);
        });

        test('a searcher does not move', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                const e = searchers[0];
                e.held = HELD_TIME;
                const before = { x: e.x, y: e.y };
                for (let i = 0; i < 30; i++) step(0.016);
                return e.x !== before.x || e.y !== before.y;
            });
            expect(moved).toBe(false);
        });

        test('a searcher recovers', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const e = searchers[0];
                e.held = 0.05;
                for (let i = 0; i < 10; i++) step(0.016);
                return e.held;
            });
            expect(s).toBe(0);
        });

        test('a searcher held up by goats cannot catch the runner', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const e = searchers[0];
                e.held = HELD_TIME;
                e.x = runner.x;
                e.y = runner.y;
                const before = lives;
                step(0.016);
                return { before, after: lives };
            });
            expect(s.after).toBe(s.before);
        });
    });

    // -----------------------------------------------------------------------
    // Searchers
    // -----------------------------------------------------------------------
    test.describe('searchers', () => {
        test('a searcher closes on the player', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const e = searchers[0];
                const dist = () => Math.hypot(e.x - runner.x, e.y - runner.y);
                const before = dist();
                for (let i = 0; i < 180; i++) step(0.016);
                return { before, after: dist() };
            });
            expect(s.after).toBeLessThan(s.before);
        });

        test('searchers stay out of the walls', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 400; i++) {
                    step(0.016);
                    for (const e of searchers) {
                        if (isWall(Math.floor(e.x / TILE), Math.floor(e.y / TILE))) return false;
                    }
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('searchers stay inside the world', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 400; i++) {
                    step(0.016);
                    for (const e of searchers) {
                        if (e.x < 0 || e.y < 0 || e.x > WORLD_W || e.y > WORLD_H) return false;
                    }
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('being caught costs a life', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const before = lives;
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
                return { before, after: lives };
            });
            expect(s.after).toBe(s.before - 1);
        });

        test('being caught sends everyone back to their starting tiles', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                const start = { x: runner.x, y: runner.y };
                placeRunnerAt(COLS - 2, ROWS - 2);
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
                return { start, now: { x: runner.x, y: runner.y } };
            });
            expect(s.now).toEqual(s.start);
        });

        test('being caught keeps the friends already collected', async ({ page }) => {
            const left = await page.evaluate(() => {
                startGame();
                const f = friends[0];
                placeRunnerAt(Math.floor(f.x / TILE), Math.floor(f.y / TILE));
                step(0.016);
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
                return friends.length;
            });
            expect(left).toBe(7);
        });

        test('the HUD shows the remaining lives', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
            });
            await expect(page.locator('#lives')).toHaveText('2');
        });
    });

    // -----------------------------------------------------------------------
    // Game over
    // -----------------------------------------------------------------------
    test.describe('game over', () => {
        test('losing the last life ends the game', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                lives = 1;
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
                return { state, lives };
            });
            expect(s.lives).toBe(0);
            expect(s.state).toBe('over');
        });

        test('the overlay announces the game over and the score', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                score = 1500;
                lives = 1;
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
            });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/game over/i);
            await expect(page.locator('#overlay-score')).toContainText('1500');
            await expect(page.locator('#btn-start')).toHaveText('Try Again');
        });

        test('nothing moves once the game is over', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                lives = 1;
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
                const before = { x: runner.x, y: runner.y, e: searchers[0].x };
                for (let i = 0; i < 30; i++) step(0.016);
                return runner.x !== before.x || runner.y !== before.y || searchers[0].x !== before.e;
            });
            expect(moved).toBe(false);
        });

        test('the best score is kept and stored', async ({ page }) => {
            const stored = await page.evaluate(() => {
                startGame();
                score = 2600;
                lives = 1;
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
                return window.localStorage.getItem('rally-x-best');
            });
            expect(parseInt(stored, 10)).toBe(2600);
            await expect(page.locator('#best')).toHaveText('2600');
        });

        test('a lower score does not replace the best', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('rally-x-best', '9000'));
            await page.reload();
            await page.evaluate(() => {
                startGame();
                score = 100;
                lives = 1;
                searchers[0].x = runner.x;
                searchers[0].y = runner.y;
                step(0.016);
            });
            await expect(page.locator('#best')).toHaveText('9000');
        });

        test('Space restarts after a game over', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame(); });
            await page.waitForTimeout(SETTLE);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => ({ state, score, lives }))).toEqual(
                await page.evaluate(() => ({ state: 'playing', score: 0, lives: START_LIVES })),
            );
        });
    });

    // -----------------------------------------------------------------------
    // Pause
    // -----------------------------------------------------------------------
    test.describe('pause', () => {
        test('P pauses and resumes', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('pausing freezes the runner and the grain', async ({ page }) => {
            const changed = await page.evaluate(() => {
                startGame();
                setDirection(1, 0);
                pauseGame();
                const before = { x: runner.x, y: runner.y, grain };
                for (let i = 0; i < 20; i++) step(0.016);
                return runner.x !== before.x || runner.y !== before.y || grain !== before.grain;
            });
            expect(changed).toBe(false);
        });

        test('the overlay explains the pause', async ({ page }) => {
            await page.evaluate(() => { startGame(); pauseGame(); });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/paused/i);
        });

        test('pausing is ignored before the game starts', async ({ page }) => {
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('grain cannot be scattered while paused', async ({ page }) => {
            const herds = await page.evaluate(() => {
                startGame();
                pauseGame();
                scatterGrain();
                return herds.length;
            });
            expect(herds).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Rendering
    // -----------------------------------------------------------------------
    test.describe('rendering', () => {
        test('the game draws something on the canvas', async ({ page }) => {
            const painted = await page.evaluate(() => {
                startGame();
                draw();
                const ctx = document.getElementById('canvas').getContext('2d');
                const data = ctx.getImageData(0, 0, 300, 300).data;
                const seen = new Set();
                for (let i = 0; i < data.length; i += 4) {
                    seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
                    if (seen.size > 3) return true;
                }
                return false;
            });
            expect(painted).toBe(true);
        });

        test('the map draws the whole map', async ({ page }) => {
            const painted = await page.evaluate(() => {
                startGame();
                draw();
                const ctx = document.getElementById('map').getContext('2d');
                const data = ctx.getImageData(0, 0, 180, 180).data;
                const seen = new Set();
                for (let i = 0; i < data.length; i += 4) {
                    seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
                    if (seen.size > 2) return true;
                }
                return false;
            });
            expect(painted).toBe(true);
        });

        test('the animation loop runs without errors', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.evaluate(() => { startGame(); autoStep = true; });
            await page.waitForTimeout(500);
            expect(errors).toEqual([]);
            expect(await page.evaluate(() => state)).not.toBe('idle');
        });
    });
});
