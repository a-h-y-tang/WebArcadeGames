const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Manna Catch', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Manna Catch', async ({ page }) => {
            await expect(page).toHaveTitle('Manna Catch');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts the player to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText(/space|start/i);
        });

        test('score and best start at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('canvas keeps the 600x400 shape', async ({ page }) => {
            const box = await page.locator('#canvas').boundingBox();
            expect(box.width / box.height).toBeCloseTo(1.5, 1);
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('no bombs before starting', async ({ page }) => {
            expect(await page.evaluate(() => bombs.length)).toBe(0);
        });

        test('best score loads from localStorage', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('kaboom-best', '873'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('873');
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting', () => {
        test('Space starts the game', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('game starts on wave 1 with 3 buckets', async ({ page }) => {
            const s = await page.evaluate(() => { startGame(); return { wave, buckets, score }; });
            expect(s.wave).toBe(1);
            expect(s.buckets).toBe(3);
            expect(s.score).toBe(0);
        });

        test('bomber starts within the play field', async ({ page }) => {
            const inBounds = await page.evaluate(() => {
                startGame();
                return bomber.x >= 0 && bomber.x <= CANVAS_W;
            });
            expect(inBounds).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Player movement
    // -----------------------------------------------------------------------
    test.describe('player movement', () => {
        test('moving left decreases the paddle x', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                setPlayerX(300);
                const before = player.x;
                movePlayer(-1);
                for (let i = 0; i < 10; i++) step(0.016);
                return { before, after: player.x };
            });
            expect(after).toBeLessThan(before);
        });

        test('moving right increases the paddle x', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                setPlayerX(300);
                const before = player.x;
                movePlayer(1);
                for (let i = 0; i < 10; i++) step(0.016);
                return { before, after: player.x };
            });
            expect(after).toBeGreaterThan(before);
        });

        test('paddle cannot move off the left edge', async ({ page }) => {
            const x = await page.evaluate(() => {
                startGame();
                setPlayerX(50);
                movePlayer(-1);
                for (let i = 0; i < 300; i++) step(0.016);
                return player.x;
            });
            expect(x).toBeGreaterThanOrEqual(0);
        });

        test('paddle cannot move off the right edge', async ({ page }) => {
            const { x, w } = await page.evaluate(() => {
                startGame();
                setPlayerX(550);
                movePlayer(1);
                for (let i = 0; i < 300; i++) step(0.016);
                return { x: player.x, w: CANVAS_W };
            });
            expect(x).toBeLessThanOrEqual(w);
        });

        test('ArrowRight key moves the paddle right', async ({ page }) => {
            await page.evaluate(() => { startGame(); setPlayerX(300); });
            const before = await page.evaluate(() => player.x);
            await page.keyboard.down('ArrowRight');
            await page.evaluate(() => { for (let i = 0; i < 10; i++) step(0.016); });
            await page.keyboard.up('ArrowRight');
            const after = await page.evaluate(() => player.x);
            expect(after).toBeGreaterThan(before);
        });
    });

    // -----------------------------------------------------------------------
    // Bomb spawning & falling
    // -----------------------------------------------------------------------
    test.describe('bombs', () => {
        test('spawnBomb adds a bomb at the given position', async ({ page }) => {
            const bomb = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                spawnBomb({ x: 123, y: 50 });
                return { x: bombs[0].x, y: bombs[0].y, count: bombs.length };
            });
            expect(bomb.count).toBe(1);
            expect(bomb.x).toBe(123);
            expect(bomb.y).toBe(50);
        });

        test('bombs fall downward over time', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                spawnBomb({ x: 300, y: 50 });
                const before = bombs[0].y;
                for (let i = 0; i < 10; i++) step(0.016);
                return { before, after: bombs[0].y };
            });
            expect(after).toBeGreaterThan(before);
        });

        test('the bomber drops bombs automatically as time passes', async ({ page }) => {
            const count = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                for (let i = 0; i < 200; i++) step(0.016);
                return bombs.length;
            });
            expect(count).toBeGreaterThan(0);
        });

        test('the bomber moves and bounces off the walls', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                const start = bomber.x;
                let sawMovement = false;
                for (let i = 0; i < 400; i++) {
                    step(0.016);
                    if (Math.abs(bomber.x - start) > 1) sawMovement = true;
                    // must always stay in bounds
                    if (bomber.x < 0 || bomber.x > CANVAS_W) return { ok: false };
                }
                return { ok: true, sawMovement };
            });
            expect(moved.ok).toBe(true);
            expect(moved.sawMovement).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Catching
    // -----------------------------------------------------------------------
    test.describe('catching', () => {
        test('a bomb aligned with the paddle is caught and scores', async ({ page }) => {
            const result = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                setPlayerX(300);
                spawnBomb({ x: 300, y: catchLineY() - 5 });
                for (let i = 0; i < 10; i++) step(0.016);
                return { bombs: bombs.length, score };
            });
            expect(result.bombs).toBe(0);
            expect(result.score).toBeGreaterThan(0);
        });

        test('catching increments progress toward the wave', async ({ page }) => {
            const caught = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                setPlayerX(300);
                spawnBomb({ x: 300, y: catchLineY() - 5 });
                for (let i = 0; i < 10; i++) step(0.016);
                return caughtThisWave;
            });
            expect(caught).toBe(1);
        });

        test('a bomb worth more points in later waves', async ({ page }) => {
            const { w1, w3 } = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                setPlayerX(300);
                spawnBomb({ x: 300, y: catchLineY() - 5 });
                for (let i = 0; i < 10; i++) step(0.016);
                const w1 = score;
                // jump to wave 3 and catch another
                wave = 3;
                score = 0;
                spawnBomb({ x: 300, y: catchLineY() - 5 });
                for (let i = 0; i < 10; i++) step(0.016);
                const w3 = score;
                return { w1, w3 };
            });
            expect(w3).toBeGreaterThan(w1);
        });
    });

    // -----------------------------------------------------------------------
    // Missing
    // -----------------------------------------------------------------------
    test.describe('missing', () => {
        test('a bomb far from the paddle is missed and costs a bucket', async ({ page }) => {
            // Step only long enough for the miss to resolve; running much longer
            // would let the bomber auto-drop fresh bombs after the board clears.
            const result = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                setPlayerX(100);
                spawnBomb({ x: 500, y: catchLineY() - 5 });
                for (let i = 0; i < 60; i++) step(0.016);
                return { buckets, bombs: bombs.length };
            });
            expect(result.buckets).toBe(2);
            expect(result.bombs).toBe(0);
        });

        test('a miss detonates every bomb on screen', async ({ page }) => {
            const remaining = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                setPlayerX(100);
                // one bomb about to be missed, plus two high up
                spawnBomb({ x: 500, y: catchLineY() - 5 });
                spawnBomb({ x: 200, y: 60 });
                spawnBomb({ x: 400, y: 80 });
                for (let i = 0; i < 60; i++) step(0.016);
                return bombs.length;
            });
            expect(remaining).toBe(0);
        });

        test('a miss resets wave progress', async ({ page }) => {
            const caught = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                setPlayerX(300);
                // catch one
                spawnBomb({ x: 300, y: catchLineY() - 5 });
                for (let i = 0; i < 10; i++) step(0.016);
                // then miss one
                setPlayerX(100);
                spawnBomb({ x: 500, y: catchLineY() - 5 });
                for (let i = 0; i < 60; i++) step(0.016);
                return caughtThisWave;
            });
            expect(caught).toBe(0);
        });

        test('losing the last bucket ends the game', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                buckets = 1;
                bombs.length = 0;
                setPlayerX(100);
                spawnBomb({ x: 500, y: catchLineY() - 5 });
                for (let i = 0; i < 200; i++) step(0.016);
                return state;
            });
            expect(s).toBe('over');
        });
    });

    // -----------------------------------------------------------------------
    // Waves
    // -----------------------------------------------------------------------
    test.describe('waves', () => {
        test('catching a full group advances to the next wave', async ({ page }) => {
            const { wave, caught } = await page.evaluate(() => {
                startGame();
                setPlayerX(300);
                for (let n = 0; n < BOMBS_PER_WAVE; n++) {
                    bombs.length = 0;
                    spawnBomb({ x: 300, y: catchLineY() - 5 });
                    for (let i = 0; i < 10; i++) step(0.016);
                }
                return { wave, caught: caughtThisWave };
            });
            expect(wave).toBe(2);
            expect(caught).toBe(0);
        });

        test('clearing a wave awards a bonus bucket up to the cap', async ({ page }) => {
            const buckets = await page.evaluate(() => {
                startGame();
                buckets = 3;
                setPlayerX(300);
                for (let n = 0; n < BOMBS_PER_WAVE; n++) {
                    bombs.length = 0;
                    spawnBomb({ x: 300, y: catchLineY() - 5 });
                    for (let i = 0; i < 10; i++) step(0.016);
                }
                return buckets;
            });
            expect(buckets).toBe(4);
        });

        test('buckets never exceed the maximum', async ({ page }) => {
            const { buckets, max } = await page.evaluate(() => {
                startGame();
                buckets = MAX_BUCKETS;
                setPlayerX(300);
                for (let n = 0; n < BOMBS_PER_WAVE; n++) {
                    bombs.length = 0;
                    spawnBomb({ x: 300, y: catchLineY() - 5 });
                    for (let i = 0; i < 10; i++) step(0.016);
                }
                return { buckets, max: MAX_BUCKETS };
            });
            expect(buckets).toBe(max);
        });

        test('bombs fall faster in later waves', async ({ page }) => {
            const { slow, fast } = await page.evaluate(() => {
                startGame();
                wave = 1;
                bombs.length = 0;
                spawnBomb({ x: 50, y: 20 });
                const y0 = bombs[0].y;
                step(0.1);
                const slow = bombs[0].y - y0;
                wave = 6;
                bombs.length = 0;
                spawnBomb({ x: 50, y: 20 });
                const y1 = bombs[0].y;
                step(0.1);
                const fast = bombs[0].y - y1;
                return { slow, fast };
            });
            expect(fast).toBeGreaterThan(slow);
        });
    });

    // -----------------------------------------------------------------------
    // Scoring & best
    // -----------------------------------------------------------------------
    test.describe('scoring', () => {
        test('best score updates on game over when beaten', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                score = 456;
                updateHud();
                endGame();
            });
            await expect(page.locator('#best')).toHaveText('456');
        });

        test('best score persists to localStorage', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                score = 321;
                updateHud();
                endGame();
            });
            const stored = await page.evaluate(() => window.localStorage.getItem('kaboom-best'));
            expect(parseInt(stored, 10)).toBe(321);
        });

        test('best score is not lowered by a worse run', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('kaboom-best', '9000'));
            await page.reload();
            await page.evaluate(() => {
                startGame();
                score = 10;
                updateHud();
                endGame();
            });
            await expect(page.locator('#best')).toHaveText('9000');
        });

        test('game over shows the overlay with Play Again', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame(); });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });
    });

    // -----------------------------------------------------------------------
    // Pause & restart
    // -----------------------------------------------------------------------
    test.describe('pause and restart', () => {
        test('pausing freezes the bombs', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                spawnBomb({ x: 300, y: 50 });
                togglePause();
                const before = bombs[0].y;
                for (let i = 0; i < 10; i++) step(0.016);
                return { before, after: bombs[0].y };
            });
            expect(after).toBe(before);
        });

        test('resuming lets the bombs fall again', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                bombs.length = 0;
                spawnBomb({ x: 300, y: 50 });
                togglePause();
                togglePause();
                const before = bombs[0].y;
                for (let i = 0; i < 10; i++) step(0.016);
                return bombs[0].y > before;
            });
            expect(moved).toBe(true);
        });

        test('restart after game over resets score, wave, buckets and bombs', async ({ page }) => {
            const result = await page.evaluate(() => {
                startGame();
                score = 999;
                wave = 5;
                buckets = 1;
                spawnBomb({ x: 100, y: 100 });
                endGame();
                startGame();
                return { score, wave, buckets, bombs: bombs.length, state };
            });
            expect(result.score).toBe(0);
            expect(result.wave).toBe(1);
            expect(result.buckets).toBe(3);
            expect(result.bombs).toBe(0);
            expect(result.state).toBe('running');
        });
    });

    // -----------------------------------------------------------------------
    // Twelve mornings
    // -----------------------------------------------------------------------
    const clearMorning = (page) => page.evaluate(() => {
        const n = DAYS[wave - 1].need;
        for (let i = 0; i < n; i++) { spawnBomb({ x: player.x, y: CATCH_Y - 1 }); catchBomb(bombs.length - 1); }
    });

    test.describe('twelve mornings', () => {
        test('there are twelve named mornings, each with a verse', async ({ page }) => {
            const days = await page.evaluate(() => DAYS);
            expect(days).toHaveLength(12);
            expect(new Set(days.map((d) => d.name)).size).toBe(12);
            for (const d of days) expect(d.verse).toMatch(/Exodus \d+:\d+/);
        });

        test('the sixth morning of each week asks for a double portion', async ({ page }) => {
            const need = await page.evaluate(() => DAYS.map((d) => d.need / OMER));
            expect(need).toEqual([1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 2]);
        });

        test('each morning is quicker than the one before', async ({ page }) => {
            const days = await page.evaluate(() => DAYS);
            for (let i = 1; i < days.length; i++) {
                expect(days[i].fall).toBeGreaterThan(days[i - 1].fall);
                expect(days[i].cloud).toBeGreaterThan(days[i - 1].cloud);
                expect(days[i].every).toBeLessThan(days[i - 1].every);
            }
        });

        test('clearing a morning rests on a card until the player goes on', async ({ page }) => {
            await page.evaluate(() => startGame());
            await clearMorning(page);
            expect(await page.evaluate(() => state)).toBe('cleared');
            await expect(page.locator('#overlay-title')).toHaveText(/Morning 1 gathered/i);
            await expect(page.locator('#overlay-sub')).toContainText('An Omer Each');
            await expect(page.locator('#btn-start')).toHaveText('Next Morning');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [state, wave])).toEqual(['running', 2]);
        });

        test('flakes left in the air do not carry into the next morning', async ({ page }) => {
            const n = await page.evaluate(() => {
                startGame();
                caughtThisWave = OMER - 1;
                setPlayerX(300);
                spawnBomb({ x: 60, y: 200 });
                spawnBomb({ x: 300, y: CATCH_Y - 1 });
                step(0.05);
                return bombs.length;
            });
            expect(n).toBe(0);
        });

        test('a miss on a double-portion morning keeps the first full omer', async ({ page }) => {
            const got = await page.evaluate(() => {
                startGame(6);
                caughtThisWave = OMER + 4;
                missBomb();
                return caughtThisWave;
            });
            expect(got).toBe(10);
        });

        test('the Sabbath follows the sixth morning and mends every basket', async ({ page }) => {
            await page.evaluate(() => { startGame(6); buckets = 1; });
            await clearMorning(page);
            await expect(page.locator('#overlay-sub')).toContainText(/seventh day/i);
            expect(await page.evaluate(() => [wave, buckets])).toEqual([7, 5]);
        });

        test('gathering the twelfth morning wins and saves the best score', async ({ page }) => {
            await page.evaluate(() => startGame(12));
            await clearMorning(page);
            expect(await page.evaluate(() => [state, wave])).toEqual(['won', 12]);
            await expect(page.locator('#overlay-sub')).toContainText('Exodus 16:35');
            await expect(page.locator('#best')).toHaveText('240');
            expect(await page.evaluate(() => localStorage.getItem('kaboom-best'))).toBe('240');
        });

        test('reached mornings are saved and can be chosen', async ({ page }) => {
            await page.evaluate(() => startGame());
            await clearMorning(page);
            await page.reload();
            await expect(page.locator('#pick-name')).toHaveText('An Omer Each');
            await expect(page.locator('#btn-next')).toBeDisabled();
            await expect(page.locator('#wave')).toHaveText('2/12');
            await page.locator('#btn-prev').click();
            await expect(page.locator('#btn-prev')).toBeDisabled();
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [state, wave, score])).toEqual(['running', 2, 0]);
        });

        test('a damaged save is ignored', async ({ page }) => {
            for (const bad of ['999', '-4', 'x']) {
                await page.evaluate((v) => localStorage.setItem('manna-catch-day', v), bad);
                await page.reload();
                const u = await page.evaluate(() => unlocked);
                expect(u).toBeGreaterThanOrEqual(1);
                expect(u).toBeLessThanOrEqual(12);
            }
        });

        test('wind and sway never carry a flake out of reach', async ({ page }) => {
            const ok = await page.evaluate(() => {
                for (let d = 1; d <= DAYS.length; d++) for (const x of [22, 300, 578]) {
                    startGame(d);
                    const b = spawnBomb({ x });
                    for (let t = 0; t < 4; t += 0.05) {
                        const at = flakeXAt(b, t);
                        if (at < BOMB_R || at > CANVAS_W - BOMB_R) return false;
                    }
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('every morning can be cleared without a miss, even by slow hands', async ({ page }) => {
            const r = await page.evaluate(() => {
                const out = [];
                for (let d = 1; d <= DAYS.length; d++) {
                    startGame(d);
                    const DT = 1 / 60, SPEED = PLAYER_SPEED * 0.8;
                    let t = 0;
                    while (state === 'running' && buckets === START_BUCKETS && t < 90) {
                        const b = bombs.filter((f) => f.y < CATCH_Y).sort((p, q) => q.y - p.y)[0];
                        if (b) {
                            const goal = flakeXAt(b, b.age + (CATCH_Y - b.y) / bombSpeed());
                            const dx = goal - player.x;
                            setPlayerX(player.x + Math.sign(dx) * Math.min(Math.abs(dx), SPEED * DT));
                        }
                        step(DT);
                        t += DT;
                    }
                    out.push(state);
                }
                return out;
            });
            expect(r).toEqual([...Array(11).fill('cleared'), 'won']);
        });
    });

    // -----------------------------------------------------------------------
    // Bugs found while polishing. Each of these failed on the old code.
    // -----------------------------------------------------------------------
    test.describe('regressions', () => {
        test('a flake touching the side of the basket rim is still caught', async ({ page }) => {
            const got = await page.evaluate(() => {
                startGame();
                setPlayerX(100);
                spawnBomb({ x: 300, y: CATCH_Y - 1 });
                step(0.03);             // just past the top of the rim
                setPlayerX(300);
                step(0.02);
                return caughtThisWave;
            });
            expect(got).toBe(1);
        });

        test('Space still held from play does not skip the result', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame(); });
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('over');
            await page.waitForTimeout(600);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('Space resumes a paused game', async ({ page }) => {
            await page.evaluate(() => { startGame(); togglePause(); });
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('holding P pauses once instead of flickering', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.down('p');
            await page.keyboard.down('p');
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('Caps Lock changing mid-press does not leave the baskets running', async ({ page }) => {
            const dir = await page.evaluate(() => {
                startGame();
                dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
                dispatchEvent(new KeyboardEvent('keyup', { key: 'A' }));
                return player.dir;
            });
            expect(dir).toBe(0);
        });

        test('losing focus lets go of the keys', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.down('ArrowLeft');
            expect(await page.evaluate(() => player.dir)).toBe(-1);
            await page.evaluate(() => dispatchEvent(new Event('blur')));
            expect(await page.evaluate(() => player.dir)).toBe(0);
        });

        test('hiding the tab pauses the game', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                Object.defineProperty(document, 'hidden', { get: () => true });
                document.dispatchEvent(new Event('visibilitychange'));
                return state;
            });
            expect(s).toBe('paused');
        });

        test('the mouse cannot move the baskets while paused', async ({ page }) => {
            await page.evaluate(() => { startGame(); togglePause(); document.getElementById('overlay').style.pointerEvents = 'none'; });
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + 60, box.y + 60);
            expect(await page.evaluate(() => player.x)).toBe(300);
        });

        test('the baskets follow the mouse to the wall when it leaves the board', async ({ page }) => {
            await page.evaluate(() => startGame());
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width / 2 - 30, box.y + 60);
            await page.mouse.move(Math.max(0, box.x - 20), box.y + 60);
            expect(await page.evaluate(() => player.x)).toBe(37);
        });

        test('a nudged mouse does not cancel a held arrow key', async ({ page }) => {
            await page.evaluate(() => startGame());
            const box = await page.locator('#canvas').boundingBox();
            await page.keyboard.down('ArrowRight');
            await page.mouse.move(box.x + 100, box.y + 60);
            expect(await page.evaluate(() => player.dir)).toBe(1);
        });

        test('a key held across the start keeps moving the baskets', async ({ page }) => {
            await page.keyboard.down('ArrowRight');
            expect(await page.evaluate(() => { startGame(); return player.dir; })).toBe(1);
        });

        test('the game loads when storage is blocked', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.reload();
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
            expect(errors).toEqual([]);
        });

        test('there is sand under the baskets', async ({ page }) => {
            const [r, , b] = await page.evaluate(() => {
                startGame();
                setPlayerX(100);
                draw();
                return [...ctx.getImageData(Math.round(canvas.width * 0.6), canvas.height - 3, 1, 1).data];
            });
            expect(r).toBeLessThan(225);        // the sky down there is (243, 217, 164)
            expect(r - b).toBeGreaterThan(50);
        });
    });

    test.describe('fitting the window', () => {
        for (const [w, h] of [[1280, 720], [1920, 1080], [800, 600], [1024, 400], [360, 640]]) {
            test(`fits ${w}x${h} without scrolling`, async ({ page }) => {
                await page.setViewportSize({ width: w, height: h });
                await page.waitForTimeout(100);
                const m = await page.evaluate(() => {
                    const c = canvas.getBoundingClientRect(), d = document.documentElement;
                    return { w: c.width, h: c.height, sw: d.scrollWidth, sh: d.scrollHeight, bw: canvas.width };
                });
                expect(m.sw).toBeLessThanOrEqual(w);
                expect(m.sh).toBeLessThanOrEqual(h);
                expect(m.w / m.h).toBeCloseTo(1.5, 1);
                expect(m.bw).toBe(Math.round(m.w));
                // Uses the room it has, in one direction or the other.
                expect(m.w > w * 0.85 || m.h > h * 0.65).toBe(true);
            });
        }
    });
});
