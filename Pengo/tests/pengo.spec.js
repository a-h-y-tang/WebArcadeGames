const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Benaiah\'s Snowy Day', () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            try { localStorage.removeItem('pengo-best'); } catch (e) {}
        });
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('the page has the game\'s own name', async ({ page }) => {
            await expect(page).toHaveTitle("Benaiah's Snowy Day");
        });

        test('the canvas is square', async ({ page }) => {
            const r = await page.evaluate(() => canvas.width === canvas.height && canvas.width >= 13 * 16);
            expect(r).toBe(true);
        });

        test('the field is 13 rows by 13 columns', async ({ page }) => {
            const dims = await page.evaluate(() => ({ rows: grid.length, cols: grid[0].length }));
            expect(dims).toEqual({ rows: 13, cols: 13 });
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('the start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('score, lives and level start at 0 / 3 / 1', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#lives')).toHaveText('3');
            await expect(page.locator('#level')).toHaveText('1');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('the Start button begins play with Benaiah and enemies', async ({ page }) => {
            await page.locator('#btn-start').click();
            const res = await page.evaluate(() => ({
                state,
                hasPlayer: !!player,
                enemies: enemies.filter(e => e.alive).length,
                hasBlocks: grid.flat().some(v => v === SNOW),
            }));
            expect(res.state).toBe('playing');
            expect(res.hasPlayer).toBe(true);
            expect(res.enemies).toBeGreaterThan(0);
            expect(res.hasBlocks).toBe(true);
        });

        test('an arrow key dismisses the overlay and starts play', async ({ page }) => {
            await page.keyboard.press('ArrowUp');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => state)).toBe('playing');
        });
    });

    // -----------------------------------------------------------------------
    // Movement and pushing
    // -----------------------------------------------------------------------
    test.describe('movement', () => {
        test('Benaiah steps into an empty cell', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [];
                player.r = 6; player.c = 6;
                const moved = movePlayer(-1, 0); // up
                return { moved, r: player.r, c: player.c };
            });
            expect(res.moved).toBe(true);
            expect(res).toMatchObject({ r: 5, c: 6 });
        });

        test('Benaiah cannot walk off the field (wall)', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [];
                player.r = 0; player.c = 6;
                const moved = movePlayer(-1, 0); // into the top wall
                return { moved, r: player.r };
            });
            expect(res.moved).toBe(false);
            expect(res.r).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Pushing / sliding blocks
    // -----------------------------------------------------------------------
    test.describe('pushing blocks', () => {
        test('pushing a snow block slides it to the far wall', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [];
                grid[6][6] = SNOW;
                player.r = 6; player.c = 7;
                const moved = movePlayer(0, -1); // push left
                return {
                    moved,
                    atWall: grid[6][0], oldCell: grid[6][6],
                    pr: player.r, pc: player.c,
                };
            });
            expect(res.moved).toBe(true);
            expect(res.atWall).toBe(1);   // SNOW slid to column 0
            expect(res.oldCell).toBe(0);  // vacated
            expect(res).toMatchObject({ pr: 6, pc: 6 });
        });

        test('a snow block with no room to slide breaks', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [];
                grid[6][0] = SNOW;         // already against the left wall
                player.r = 6; player.c = 1;
                const moved = movePlayer(0, -1); // push left into the wall
                return { moved, cell: grid[6][0], pc: player.c };
            });
            expect(res.moved).toBe(false);
            expect(res.cell).toBe(0);   // snow broke and vanished
            expect(res.pc).toBe(1);     // Benaiah stayed put
        });

        test('a shield stone with no room to slide does not break', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [];
                grid[6][0] = SHIELD;     // against the left wall
                player.r = 6; player.c = 1;
                const moved = movePlayer(0, -1);
                return { moved, cell: grid[6][0], pc: player.c };
            });
            expect(res.moved).toBe(false);
            expect(res.cell).toBe(2);   // shield survives
            expect(res.pc).toBe(1);
        });

        test('pushBlock stops a slide against another block', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [];
                grid[6][6] = SNOW;
                grid[6][2] = SNOW;   // a wall for the slide
                player.r = 6; player.c = 7;
                movePlayer(0, -1); // push the (6,6) block left
                return { rest: grid[6][3], vacated: grid[6][6], blocker: grid[6][2] };
            });
            expect(res.rest).toBe(1);     // block came to rest just right of the blocker
            expect(res.vacated).toBe(0);
            expect(res.blocker).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Crushing enemies with a sliding block
    // -----------------------------------------------------------------------
    test.describe('burying', () => {
        test('a sliding block buries a lion in its path', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                grid[6][6] = SNOW;
                // Two enemies so clearing one does not complete the level.
                enemies = [{ r: 6, c: 3, alive: true }, { r: 0, c: 0, alive: true }];
                player.r = 6; player.c = 7;
                const before = score;
                movePlayer(0, -1); // slide the block left across the enemy at (6,3)
                return {
                    victimAlive: enemies[0].alive,
                    survivorAlive: enemies[1].alive,
                    scoreUp: score > before,
                    rest: grid[6][0],
                };
            });
            expect(res.victimAlive).toBe(false);
            expect(res.survivorAlive).toBe(true);
            expect(res.scoreUp).toBe(true);
            expect(res.rest).toBe(1);   // block slid on through to the wall
        });
    });

    // -----------------------------------------------------------------------
    // Enemies
    // -----------------------------------------------------------------------
    test.describe('enemies', () => {
        test('enemyAt reports a living lion at a cell', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                enemies = [{ r: 4, c: 5, alive: true }];
                return { hit: enemyAt(4, 5), miss: enemyAt(0, 0) };
            });
            expect(res.hit).toBe(0);   // index of the enemy
            expect(res.miss).toBe(-1);
        });

        test('enemyStep moves a lion closer to Benaiah', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [{ r: 1, c: 1, alive: true }];
                player.r = 8; player.c = 8;
                const before = Math.abs(1 - 8) + Math.abs(1 - 8);
                enemyStep();
                const after = Math.abs(enemies[0].r - 8) + Math.abs(enemies[0].c - 8);
                return { before, after };
            });
            expect(res.after).toBeLessThan(res.before);
        });

        test('a lion cannot step into a block', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [{ r: 1, c: 1, alive: true }];
                player.r = 1; player.c = 8;      // straight to the right
                grid[1][2] = SNOW;                // block the straight way
                enemyStep();
                return { r: enemies[0].r, c: enemies[0].c, block: grid[1][2] };
            });
            expect(res.block).toBe(1);
            expect([res.r, res.c]).not.toEqual([1, 2]);
            expect(res.c).toBe(1); // it goes round, by the row above or below
        });

        test('a lion stepping onto Benaiah costs a life', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                const before = lives;
                enemies = [{ r: 5, c: 4, alive: true }];
                player.r = 5; player.c = 5;      // enemy is one step to the left
                enemyStep();
                return { before, after: lives };
            });
            expect(res.after).toBe(res.before - 1);
        });

        test('walking onto a lion costs a life', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                const before = lives;
                enemies = [{ r: 5, c: 6, alive: true }];
                player.r = 5; player.c = 5;
                movePlayer(0, 1); // step right onto the enemy
                return { before, after: lives };
            });
            expect(res.after).toBe(res.before - 1);
        });
    });

    // -----------------------------------------------------------------------
    // Diamonds
    // -----------------------------------------------------------------------
    test.describe('shield stones', () => {
        test('shieldsAligned is true for three in a consecutive row', async ({ page }) => {
            const aligned = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                grid[5][4] = SHIELD; grid[5][5] = SHIELD; grid[5][6] = SHIELD;
                return shieldsAligned();
            });
            expect(aligned).toBe(true);
        });

        test('shieldsAligned is false when they are scattered', async ({ page }) => {
            const aligned = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                grid[5][4] = SHIELD; grid[5][6] = SHIELD; grid[8][4] = SHIELD;
                return shieldsAligned();
            });
            expect(aligned).toBe(false);
        });

        test('sliding the last shield stone into line awards a bonus', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [];
                grid[5][4] = SHIELD; grid[5][5] = SHIELD; grid[5][7] = SHIELD;
                player.r = 5; player.c = 8;
                const before = score;
                movePlayer(0, -1); // push (5,7) shield left; it rests at (5,6) → aligned
                return {
                    aligned: shieldsAligned(),
                    scoreUp: score - before,
                };
            });
            expect(res.aligned).toBe(true);
            expect(res.scoreUp).toBeGreaterThanOrEqual(500);
        });
    });

    // -----------------------------------------------------------------------
    // Level clear and game over
    // -----------------------------------------------------------------------
    test.describe('progression', () => {
        test('burying the last lion clears the level and advances', async ({ page }) => {
            const res = await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                grid[6][6] = SNOW;
                enemies = [{ r: 6, c: 3, alive: true }];
                player.r = 6; player.c = 7;
                const beforeLevel = level;
                movePlayer(0, -1); // crush the only enemy
                return { beforeLevel, afterLevel: level, cleared: enemies.filter(e => e.alive).length };
            });
            expect(res.afterLevel).toBe(res.beforeLevel + 1);
        });

        test('losing the last life ends the game and shows the overlay', async ({ page }) => {
            await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                lives = 1;
                score = 250;
                enemies = [{ r: 5, c: 4, alive: true }];
                player.r = 5; player.c = 5;
                enemyStep(); // enemy walks onto Benaiah → last life lost
            });
            expect(await page.evaluate(() => state)).toBe('over');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay')).toContainText(/over/i);
        });

        test('a new best score is persisted on game over', async ({ page }) => {
            await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                lives = 1;
                score = 777;
                enemies = [{ r: 5, c: 4, alive: true }];
                player.r = 5; player.c = 5;
                enemyStep();
            });
            const stored = await page.evaluate(() => Number(localStorage.getItem('pengo-best')));
            expect(stored).toBe(777);
        });
    });

    // -----------------------------------------------------------------------
    // Reset
    // -----------------------------------------------------------------------
    test.describe('reset', () => {
        test('pressing R restarts to a fresh playing game', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                score = 999; lives = 1; level = 5;
            });
            await page.keyboard.press('r');
            const res = await page.evaluate(() => ({ score, lives, level, state }));
            expect(res).toMatchObject({ score: 0, lives: 3, level: 1, state: 'playing' });
        });
    });

    // -----------------------------------------------------------------------
    // Keyboard input
    // -----------------------------------------------------------------------
    test.describe('input', () => {
        test('ArrowRight moves Benaiah right into empty space', async ({ page }) => {
            await page.evaluate(() => {
                startGame(); stopLoop();
                grid = grid.map(row => row.map(() => EMPTY));
                enemies = [];
                player.r = 6; player.c = 6;
            });
            await page.keyboard.press('ArrowRight');
            const c = await page.evaluate(() => player.c);
            expect(c).toBe(7);
        });
    });

    // Clears the field and puts Benaiah, and any lions, where a test wants them.
    const setup = (page, o) => page.evaluate((o) => {
        startGame(); stopLoop();
        calm = 0;
        grid = grid.map(row => row.map(() => EMPTY));
        for (const [r, c, t] of o.blocks || []) grid[r][c] = t;
        enemies = (o.lions || []).map(([r, c, digger]) => ({ r, c, alive: true, digger: !!digger }));
        player.r = o.at[0]; player.c = o.at[1];
    }, o);

    // -----------------------------------------------------------------------
    // Twelve stages
    // -----------------------------------------------------------------------
    test.describe('stages', () => {
        test('there are twelve, each with its own name, verse and map', async ({ page }) => {
            const r = await page.evaluate(() => ({
                n: STAGES.length,
                names: new Set(STAGES.map(s => s.name)).size,
                maps: new Set(STAGES.map(s => s.half.join())).size,
                refs: STAGES.every(s => /^(1|2) (Samuel|Kings) \d+:\d+$/.test(s.ref)),
            }));
            expect(r).toEqual({ n: 12, names: 12, maps: 12, refs: true });
        });

        test('every map is sound: 13 by 13, three scattered shields, lions kept at a distance', async ({ page }) => {
            const r = await page.evaluate(() => STAGES.map((s, i) => {
                buildLevel(i + 1);
                // Everywhere Benaiah could get to by breaking snow, but not rock.
                const seen = new Set([player.r + ',' + player.c]), q = [[player.r, player.c]];
                while (q.length) {
                    const [a, b] = q.pop();
                    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                        const k = (a + dr) + ',' + (b + dc);
                        if (!inBounds(a + dr, b + dc) || seen.has(k) || grid[a + dr][b + dc] === ROCK) continue;
                        seen.add(k); q.push([a + dr, b + dc]);
                    }
                }
                return {
                    size: grid.length === 13 && grid.every(x => x.length === 13),
                    shields: grid.flat().filter(t => t === SHIELD).length,
                    aligned: shieldsAligned(),
                    snow: grid.flat().filter(t => t === SNOW).length >= 30,
                    far: Math.min(...enemies.map(e => Math.abs(e.r - player.r) + Math.abs(e.c - player.c))) >= 6,
                    reach: enemies.every(e => seen.has(e.r + ',' + e.c) && grid[e.r][e.c] === EMPTY),
                    stand: grid[player.r][player.c] === EMPTY,
                };
            }));
            for (const s of r) expect(s).toEqual({ size: true, shields: 3, aligned: false, snow: true, far: true, reach: true, stand: true });
        });

        test('later stages have more lions, and quicker ones', async ({ page }) => {
            const r = await page.evaluate(() => [1, 12].map(n => { buildLevel(n); return [enemies.length, enemyInterval]; }));
            expect(r[1][0]).toBeGreaterThan(r[0][0]);
            expect(r[1][1]).toBeLessThan(r[0][1]);
        });

        test('clearing a stage shows it, then moves on to the next map', async ({ page }) => {
            await setup(page, { at: [6, 7], blocks: [[6, 6, 1]], lions: [[6, 3]] });
            await page.evaluate(() => movePlayer(0, -1));
            expect(await page.evaluate(() => [state, level, score])).toEqual(['cleared', 2, 100 + 200]);
            await page.evaluate(() => { for (let i = 0; i < 30; i++) update(50); });
            expect(await page.evaluate(() => [state, enemies.every(e => e.alive), calm > 0])).toEqual(['playing', true, true]);
            await expect(page.locator('#banner')).toContainText('En-gedi');
        });

        test('the furthest stage is remembered and can be picked with the arrows', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('pengo-stage', '4'));
            await page.reload();
            await expect(page.locator('#pick-name')).toContainText('4');
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#pick-name')).toContainText('3');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => [state, level])).toEqual(['playing', 3]);
        });

        test('a stage not yet reached cannot be picked, but the open field can', async ({ page }) => {
            await page.locator('#btn-next').click();
            await expect(page.locator('#pick-name')).toContainText('Open Field');
            await page.locator('#btn-next').click();
            await expect(page.locator('#pick-name')).toContainText('Kabzeel');
        });

        test('clearing the twelfth stage wins the game', async ({ page }) => {
            await setup(page, { at: [6, 7], blocks: [[6, 6, 1]], lions: [[6, 3]] });
            await page.evaluate(() => { level = 12; movePlayer(0, -1); for (let i = 0; i < 30; i++) update(50); });
            expect(await page.evaluate(() => [state, level])).toEqual(['won', 12]);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('the open field never ends', async ({ page }) => {
            const r = await page.evaluate(() => {
                pick = STAGES.length; startGame(); stopLoop();
                level = 30; enemies = [enemies[0]]; enemies[0].alive = false;
                completeLevel(); for (let i = 0; i < 30; i++) update(50);
                return [state, level, enemies.length, enemyInterval >= 200];
            });
            expect(r).toEqual(['playing', 31, 6, true]);
        });

        test('after a game over, R tries the same stage again', async ({ page }) => {
            await page.evaluate(() => { localStorage.setItem('pengo-stage', '5'); });
            await page.reload();
            await page.evaluate(() => { startGame(); stopLoop(); lives = 1; loseLife(); });
            await page.keyboard.press('r');
            expect(await page.evaluate(() => [state, level, lives, score])).toEqual(['playing', 5, 3, 0]);
        });
    });

    // -----------------------------------------------------------------------
    // Rocks, diggers, shields and falling snow
    // -----------------------------------------------------------------------
    test.describe('the pit', () => {
        test('a rock neither slides nor breaks, and stops a sliding block', async ({ page }) => {
            await setup(page, { at: [6, 7], blocks: [[6, 6, 1], [6, 2, 3], [5, 7, 3]] });
            const r = await page.evaluate(() => [movePlayer(-1, 0), grid[5][7], movePlayer(0, -1), grid[6][3], grid[6][2]]);
            expect(r).toEqual([false, 3, true, 1, 3]);
        });

        test('a digging lion claws through snow, a plain one does not', async ({ page }) => {
            const walls = [[0, 1, 1], [1, 0, 1]];
            await setup(page, { at: [0, 6], blocks: walls, lions: [[0, 0, true]] });
            const dug = await page.evaluate(() => { enemyStep(); return [grid[0][1], enemies[0].c]; });
            expect(dug).toEqual([0, 0]); // the digging takes the whole turn
            await setup(page, { at: [0, 6], blocks: walls, lions: [[0, 0, false]] });
            const kept = await page.evaluate(() => { for (let i = 0; i < 9; i++) enemyStep(); return [grid[0][1], grid[1][0], enemies[0].r, enemies[0].c]; });
            expect(kept).toEqual([1, 1, 0, 0]);
        });

        test('a lion finds its way round a wall', async ({ page }) => {
            const wall = [];
            for (let c = 0; c < 12; c++) wall.push([6, c, 3]);
            await setup(page, { at: [8, 0], blocks: wall, lions: [[4, 0]] });
            const caught = await page.evaluate(() => { for (let i = 0; i < 60 && lives === 3; i++) enemyStep(); return lives; });
            expect(caught).toBe(2);
        });

        test('two lions in one slide are worth more than two slides', async ({ page }) => {
            await setup(page, { at: [6, 9], blocks: [[6, 8, 1]], lions: [[6, 5], [6, 3], [0, 0]] });
            expect(await page.evaluate(() => { movePlayer(0, -1); return score; })).toBe(300);
        });

        test('lining up the shields holds the lions still for a while', async ({ page }) => {
            await setup(page, { at: [5, 8], blocks: [[5, 4, 2], [5, 5, 2], [5, 7, 2]], lions: [[0, 0]] });
            const r = await page.evaluate(() => {
                movePlayer(0, -1);
                const held = calm;
                for (let i = 0; i < 20; i++) update(100);
                const during = enemies[0].r + enemies[0].c;
                for (let i = 0; i < 40; i++) update(100);
                return { held, during, after: enemies[0].r + enemies[0].c };
            });
            expect(r.held).toBeGreaterThanOrEqual(3000);
            expect(r.during).toBe(0);
            expect(r.after).toBeGreaterThan(0);
        });

        test('new snow falls when the blocks run low, so a stage can always be finished', async ({ page }) => {
            await setup(page, { at: [12, 12], lions: [[0, 0]] });
            const r = await page.evaluate(() => {
                calm = 1e9; // only the weather
                for (let i = 0; i < 900; i++) update(50);
                return { n: grid.flat().filter(t => t === SNOW).length, onLion: grid[0][0], near: grid[12][11] + grid[11][12] };
            });
            expect(r.n).toBeGreaterThanOrEqual(8);
            expect(r.n).toBeLessThan(20);
            expect(r.onLion).toBe(0);
            expect(r.near).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Bugs found while polishing: see DESIGN.md
    // -----------------------------------------------------------------------
    test.describe('regressions', () => {
        test('lions already buried stay buried when a life is lost', async ({ page }) => {
            const alive = await page.evaluate(() => {
                startGame(); stopLoop();
                enemies[0].alive = false;
                loseLife();
                return enemies.map(e => e.alive);
            });
            expect(alive[0]).toBe(false);
            expect(alive.slice(1).every(Boolean)).toBe(true);
        });

        test('nobody comes back inside a block that slid onto their starting place', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame(); stopLoop();
                grid[playerStart.r][playerStart.c] = SNOW;
                for (const s of enemySpawns) grid[s.r][s.c] = SNOW;
                loseLife();
                const all = [player, ...enemies];
                return { free: all.every(p => grid[p.r][p.c] === EMPTY), apart: new Set(all.map(p => p.r + ',' + p.c)).size === all.length };
            });
            expect(r).toEqual({ free: true, apart: true });
        });

        test('there is a moment of peace after losing a life', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame(); stopLoop(); calm = 0; loseLife();
                const before = JSON.stringify(enemies.map(e => [e.r, e.c]));
                for (let i = 0; i < 10; i++) update(100);
                return before === JSON.stringify(enemies.map(e => [e.r, e.c]));
            });
            expect(r).toBe(true);
        });

        test('the first stage is worth its own number, not the next one', async ({ page }) => {
            await setup(page, { at: [6, 7], blocks: [[6, 6, 1]], lions: [[6, 3]] });
            expect(await page.evaluate(() => { score = 0; movePlayer(0, -1); return score; })).toBe(300);
        });

        test('a long gap between frames is one short step, not a hundred', async ({ page }) => {
            await setup(page, { at: [12, 12], lions: [[0, 0]] });
            const d = await page.evaluate(() => { update(60000); return enemies[0].r + enemies[0].c; });
            expect(d).toBeLessThanOrEqual(1);
        });

        test('hiding the page pauses', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
                return state;
            });
            expect(s).toBe('paused');
        });

        test('tapping pause over and over does not hold the lions back', async ({ page }) => {
            await setup(page, { at: [12, 12], lions: [[0, 0]] });
            const d = await page.evaluate(() => {
                for (let i = 0; i < 20; i++) { update(90); togglePause(); togglePause(); stopLoop(); }
                return enemies[0].r + enemies[0].c;
            });
            expect(d).toBeGreaterThan(0);
        });

        test('the button on the pause screen resumes, and does not start again', async ({ page }) => {
            await page.evaluate(() => { startGame(); score = 60; });
            await page.keyboard.press('p');
            await expect(page.locator('#btn-start')).toHaveText('Resume');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [state, score])).toEqual(['playing', 60]);
        });

        test('browser shortcuts are left alone', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame(); stopLoop(); score = 50;
                const taken = ['r', 'p', 's', 'd'].map(key => {
                    const e = new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true });
                    document.body.dispatchEvent(e);
                    return e.defaultPrevented;
                });
                return { taken, state, score };
            });
            expect(r).toEqual({ taken: [false, false, false, false], state: 'playing', score: 50 });
        });

        test('holding P pauses once and holding R restarts once', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame();
                const key = (key, repeat) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, repeat, bubbles: true }));
                key('p', false); key('p', true);
                const paused = state;
                startGame(); score = 70; key('r', true);
                return [paused, score];
            });
            expect(r).toEqual(['paused', 70]);
        });

        test('an arrow still held at the end does not skip the game over screen', async ({ page }) => {
            await page.evaluate(() => { startGame(); lives = 1; loseLife(); });
            await page.keyboard.press('ArrowUp');
            expect(await page.evaluate(() => state)).toBe('over');
            await page.waitForTimeout(700);
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('the best score is saved as it is made, not only at game over', async ({ page }) => {
            await setup(page, { at: [6, 7], blocks: [[6, 6, 1]], lions: [[6, 3], [0, 0]] });
            await page.evaluate(() => movePlayer(0, -1));
            expect(await page.evaluate(() => localStorage.getItem('pengo-best'))).toBe('100');
            await expect(page.locator('#best')).toHaveText('100');
        });
    });

    // -----------------------------------------------------------------------
    // Holding a key
    // -----------------------------------------------------------------------
    test.describe('holding a direction', () => {
        test('walks on at the game\'s own pace, and stops on release', async ({ page }) => {
            await setup(page, { at: [6, 0] });
            await page.keyboard.down('ArrowRight');
            await page.evaluate(() => { for (let i = 0; i < 12; i++) update(50); });
            const c = await page.evaluate(() => player.c);
            expect(c).toBeGreaterThan(2);
            expect(c).toBeLessThan(8);
            await page.keyboard.up('ArrowRight');
            await page.evaluate(() => { for (let i = 0; i < 12; i++) update(50); });
            expect(await page.evaluate(() => player.c)).toBe(c);
        });

        test('pushes a block once, and never goes on to break it', async ({ page }) => {
            await setup(page, { at: [6, 9], blocks: [[6, 2, 1]] });
            await page.keyboard.down('ArrowLeft');
            await page.evaluate(() => { for (let i = 0; i < 60; i++) update(50); });
            expect(await page.evaluate(() => [grid[6][0], player.c, score])).toEqual([1, 2, 0]);
        });

        test('losing the window lets go of the key', async ({ page }) => {
            await setup(page, { at: [6, 0] });
            await page.keyboard.down('ArrowRight');
            const r = await page.evaluate(() => { window.dispatchEvent(new Event('blur')); return held; });
            expect(r).toBeNull();
        });
    });

    // -----------------------------------------------------------------------
    // Any screen
    // -----------------------------------------------------------------------
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [700, 420], [400, 700]]) {
        test(`everything fits a ${w} by ${h} window`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(100);
            const r = await page.evaluate(() => {
                const inside = (el) => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; };
                const b = canvas.getBoundingClientRect();
                const ob = overlay.getBoundingClientRect();
                return {
                    fits: [canvas, document.getElementById('hud')].every(inside),
                    text: [...overlay.children].every(el => { const x = el.getBoundingClientRect(); return x.top >= ob.top - 1 && x.bottom <= ob.bottom + 1; }),
                    share: b.height / Math.min(innerHeight, innerWidth),
                    sharp: Math.abs(canvas.width / b.width / devicePixelRatio - 1) < 0.03,
                };
            });
            expect(r).toMatchObject({ fits: true, text: true, sharp: true });
            expect(r.share).toBeGreaterThan(0.62);
        });
    }

    test('it still works when the browser blocks storage', async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => state)).toBe('playing');
        expect(errors).toEqual([]);
    });
});
