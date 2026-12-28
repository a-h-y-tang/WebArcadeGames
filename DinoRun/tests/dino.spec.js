const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Dino Run', () => {
    test.beforeEach(async ({ page }) => {
        // Each test runs in a fresh browser context, so localStorage is already
        // isolated and empty unless a test explicitly seeds it.
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Dino Run', async ({ page }) => {
            await expect(page).toHaveTitle('Dino Run');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts the player to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText(/jump|space/i);
        });

        test('score and best start at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('the canvas always shows the full 600-unit width of the world', async ({ page }) => {
            const r = await page.evaluate(() => {
                const b = canvas.getBoundingClientRect();
                return { worldW: CANVAS_W, scale: viewScale, w: b.width, h: b.height, viewH };
            });
            expect(r.worldW).toBe(600);
            expect(r.scale * 600).toBeCloseTo(r.w, 0);
            expect(r.scale * r.viewH).toBeCloseTo(r.h, 0);
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('no obstacles before starting', async ({ page }) => {
            expect(await page.evaluate(() => obstacles.length)).toBe(0);
        });

        test('dino starts grounded', async ({ page }) => {
            const grounded = await page.evaluate(() => dino.y >= GROUND_Y - 0.01);
            expect(grounded).toBe(true);
        });

        test('best score loads from localStorage', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('dino-best', '4242'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('4242');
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

        test('ArrowUp starts the game', async ({ page }) => {
            await page.keyboard.press('ArrowUp');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('Start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('running');
        });
    });

    // -----------------------------------------------------------------------
    // Jump physics
    // -----------------------------------------------------------------------
    test.describe('jumping', () => {
        test('jump lifts the dino off the ground', async ({ page }) => {
            await page.evaluate(() => { startGame(); jump(); step(0.05); });
            const y = await page.evaluate(() => dino.y);
            const groundY = await page.evaluate(() => GROUND_Y);
            expect(y).toBeLessThan(groundY);
        });

        test('gravity brings the dino back to the ground', async ({ page }) => {
            const landed = await page.evaluate(() => {
                startGame();
                nextSpawnDist = Number.MAX_VALUE; // isolate physics from obstacles
                jump();
                for (let i = 0; i < 200; i++) step(0.016);
                return dino.y >= GROUND_Y - 0.01 && dino.vy === 0;
            });
            expect(landed).toBe(true);
        });

        test('no double jump while airborne', async ({ page }) => {
            const result = await page.evaluate(() => {
                startGame();
                jump();
                step(0.1);
                const vyAfterFirst = dino.vy;
                jump(); // should be ignored mid-air
                return { vyAfterFirst, vyAfterSecond: dino.vy };
            });
            expect(result.vyAfterSecond).toBe(result.vyAfterFirst);
        });

        test('can jump again after landing', async ({ page }) => {
            const airborne = await page.evaluate(() => {
                startGame();
                nextSpawnDist = Number.MAX_VALUE; // isolate physics from obstacles
                jump();
                for (let i = 0; i < 200; i++) step(0.016); // land
                jump();
                step(0.05);
                return dino.y < GROUND_Y;
            });
            expect(airborne).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Ducking
    // -----------------------------------------------------------------------
    test.describe('ducking', () => {
        test('ducking shrinks the dino hitbox height', async ({ page }) => {
            const { standing, ducking } = await page.evaluate(() => {
                startGame();
                const standing = dinoHitbox().h;
                setDuck(true);
                const ducking = dinoHitbox().h;
                return { standing, ducking };
            });
            expect(ducking).toBeLessThan(standing);
        });

        test('releasing duck restores the hitbox height', async ({ page }) => {
            const { ducking, restored } = await page.evaluate(() => {
                startGame();
                setDuck(true);
                const ducking = dinoHitbox().h;
                setDuck(false);
                const restored = dinoHitbox().h;
                return { ducking, restored };
            });
            expect(restored).toBeGreaterThan(ducking);
        });

        test('ducking in the air makes the dino fall faster', async ({ page }) => {
            const { normalY, fastY } = await page.evaluate(() => {
                startGame();
                jump();
                step(0.2);
                const normalY = dino.y;
                // reset and repeat with duck held during descent
                startGame();
                jump();
                step(0.1);
                setDuck(true);
                step(0.1);
                const fastY = dino.y;
                setDuck(false);
                return { normalY, fastY };
            });
            expect(fastY).toBeGreaterThan(normalY);
        });
    });

    // -----------------------------------------------------------------------
    // Obstacles & scrolling
    // -----------------------------------------------------------------------
    test.describe('obstacles', () => {
        test('spawnObstacle adds an obstacle at the right edge', async ({ page }) => {
            const x = await page.evaluate(() => {
                startGame();
                obstacles.length = 0;
                spawnObstacle('cactus');
                return obstacles[0].x;
            });
            expect(x).toBeGreaterThanOrEqual(600);
        });

        test('obstacles scroll left as the world advances', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                obstacles.length = 0;
                spawnObstacle('cactus');
                const before = obstacles[0].x;
                for (let i = 0; i < 10; i++) step(0.016);
                return { before, after: obstacles[0].x };
            });
            expect(after).toBeLessThan(before);
        });

        test('obstacles that scroll off-screen are removed', async ({ page }) => {
            const count = await page.evaluate(() => {
                startGame();
                obstacles.length = 0;
                spawnObstacle('cactus');
                obstacles[0].x = -100; // already past the left edge
                step(0.016);
                return obstacles.length;
            });
            expect(count).toBe(0);
        });

        test('bird obstacles can be created at a given height', async ({ page }) => {
            const y = await page.evaluate(() => {
                startGame();
                obstacles.length = 0;
                spawnObstacle('bird', { y: 60 });
                return obstacles[0].y;
            });
            expect(y).toBe(60);
        });

        test('world speed increases with distance', async ({ page }) => {
            const { slow, fast } = await page.evaluate(() => {
                startGame();
                const slow = speed;
                for (let i = 0; i < 600; i++) step(0.016);
                return { slow, fast: speed };
            });
            expect(fast).toBeGreaterThan(slow);
        });
    });

    // -----------------------------------------------------------------------
    // Collision & game over
    // -----------------------------------------------------------------------
    test.describe('collision', () => {
        test('running into a cactus on the last life ends the game', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                lives = 1;
                obstacles.length = 0;
                // place a cactus overlapping the dino
                spawnObstacle('cactus');
                obstacles[0].x = dino.x;
                step(0.016);
                return state;
            });
            expect(s).toBe('over');
        });

        test('a high bird passes over a ducking dino without collision', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                obstacles.length = 0;
                spawnObstacle('bird', { y: 10 }); // near the top
                obstacles[0].x = dino.x;
                setDuck(true);
                step(0.016);
                return state;
            });
            expect(s).toBe('running');
        });

        test('game over shows the overlay with Play Again', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame(); });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });
    });

    // -----------------------------------------------------------------------
    // Scoring
    // -----------------------------------------------------------------------
    test.describe('scoring', () => {
        test('score increases as distance grows', async ({ page }) => {
            const score = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 300; i++) step(0.016);
                return score;
            });
            expect(score).toBeGreaterThan(0);
        });

        test('best score updates on game over when beaten', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                score = 1234;
                updateHud();
                endGame();
            });
            await expect(page.locator('#best')).toHaveText('1234');
        });

        test('best score persists to localStorage', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                score = 777;
                updateHud();
                endGame();
            });
            const stored = await page.evaluate(() => window.localStorage.getItem('dino-best'));
            expect(parseInt(stored, 10)).toBe(777);
        });

        test('best score is not lowered by a worse run', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('dino-best', '5000'));
            await page.reload();
            await page.evaluate(() => {
                startGame();
                score = 10;
                updateHud();
                endGame();
            });
            await expect(page.locator('#best')).toHaveText('5000');
        });
    });

    // -----------------------------------------------------------------------
    // Pause & restart
    // -----------------------------------------------------------------------
    test.describe('pause and restart', () => {
        test('pausing freezes the world', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                obstacles.length = 0;
                spawnObstacle('cactus');
                togglePause();
                const before = obstacles[0].x;
                for (let i = 0; i < 10; i++) step(0.016);
                return { before, after: obstacles[0].x };
            });
            expect(after).toBe(before);
        });

        test('resuming lets the world move again', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                obstacles.length = 0;
                spawnObstacle('cactus');
                togglePause();
                togglePause();
                const before = obstacles[0].x;
                for (let i = 0; i < 10; i++) step(0.016);
                return obstacles[0].x < before;
            });
            expect(moved).toBe(true);
        });

        test('restart after game over resets score and obstacles', async ({ page }) => {
            const result = await page.evaluate(() => {
                startGame();
                score = 999;
                spawnObstacle('cactus');
                endGame();
                startGame();
                return { score, obstacles: obstacles.length, state };
            });
            expect(result.score).toBe(0);
            expect(result.obstacles).toBe(0);
            expect(result.state).toBe('running');
        });
    });

    // -----------------------------------------------------------------------
    // The twelve stages
    // -----------------------------------------------------------------------
    test.describe('stages', () => {
        test('there are twelve named stages from Psalm 104, in verse order', async ({ page }) => {
            const st = await page.evaluate(() => STAGES.map((s) => ({ name: s.name, ref: s.ref })));
            expect(st).toHaveLength(12);
            expect(new Set(st.map((s) => s.name)).size).toBe(12);
            const verses = st.map((s) => Number(/^Psalm 104:(\d+)$/.exec(s.ref)[1]));
            expect(verses).toEqual([...verses].sort((a, b) => a - b));
            expect(new Set(verses).size).toBe(12);
        });

        test('each stage is faster than the last, and stays under the top speed', async ({ page }) => {
            const r = await page.evaluate(() => ({ v: STAGES.map((s) => s.speed), max: MAX_SPEED }));
            for (let i = 1; i < 12; i++) expect(r.v[i]).toBeGreaterThan(r.v[i - 1]);
            expect(r.v[11]).toBeLessThan(r.max);
        });

        test('new obstacles arrive gradually; birds wait for stage 5', async ({ page }) => {
            const r = await page.evaluate(() => ({ kinds: STAGES.map((s) => s.kinds), all: Object.keys(KINDS) }));
            expect(new Set(r.kinds[0]).size).toBe(1);
            for (const k of r.kinds.slice(0, 4).flat()) expect(['bird', 'flock']).not.toContain(k);
            expect(r.kinds[4]).toContain('bird');
            expect([...new Set(r.kinds.flat())].sort()).toEqual([...r.all].sort());
        });

        test('running a stage to its end moves on to the next', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame();
                nextSpawnDist = Infinity;
                lives = 2;
                stageDist = STAGES[0].length - 1;
                step(0.02);
                return { stage, lives, state, stageDist, unlocked, banner: bannerFor > 0 };
            });
            expect(r).toMatchObject({ stage: 1, lives: 3, state: 'running', unlocked: 1, banner: true });
            expect(r.stageDist).toBeLessThan(20);
            await expect(page.locator('#stage')).toHaveText('2/12');
        });

        test('clearing a stage never gives more than three lives', async ({ page }) => {
            expect(await page.evaluate(() => {
                startGame(); nextStage(); return lives;
            })).toBe(3);
        });

        test('clearing the twelfth stage finishes the journey', async ({ page }) => {
            await page.evaluate(() => {
                startGame(11);
                distance = 9000;
                nextSpawnDist = Infinity;
                stageDist = STAGES[11].length - 1;
                step(0.02);
            });
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#btn-start')).toHaveText('Keep Running');
            expect(await page.evaluate(() => Number(localStorage.getItem('dino-best')))).toBeGreaterThanOrEqual(900);
        });

        test('Keep Running goes round again, faster, with the score kept', async ({ page }) => {
            const before = await page.evaluate(() => {
                startGame(11); distance = 9000; nextSpawnDist = Infinity;
                stageDist = STAGES[11].length - 1; step(0.02);
                return score;
            });
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => ({ state, stage, lap, score, speed, base: STAGES[0].speed }));
            expect(r).toMatchObject({ state: 'running', stage: 0, lap: 1 });
            expect(r.score).toBeGreaterThanOrEqual(before);
            expect(r.speed).toBeGreaterThan(r.base);
        });

        test('reached stages are remembered and can be picked', async ({ page }) => {
            await expect(page.locator('#picker')).toBeHidden();
            await page.evaluate(() => { startGame(); nextStage(); nextStage(); });
            await page.reload();
            await expect(page.locator('#pick-name')).toContainText('3');
            await expect(page.locator('#btn-next')).toBeDisabled();
            await page.locator('#btn-prev').click();
            await expect(page.locator('#pick-name')).toContainText('2');
            await page.locator('#btn-start').click();
            await expect(page.locator('#stage')).toHaveText('2/12');
            expect(await page.evaluate(() => score)).toBeLessThan(60);
        });

        test('Space starts the picked stage after a mouse pick, and works the picker from the keyboard', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('dino-stage', '3'));
            await page.reload();
            await page.locator('#btn-prev').focus();
            await page.keyboard.press('Space');
            await expect(page.locator('#pick-name')).toContainText('3.');
            await page.locator('#btn-prev').click();
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => ({ state, stage }))).toEqual({ state: 'running', stage: 1 });
        });

        test('after a fall the next run offers the stage that was reached', async ({ page }) => {
            await page.evaluate(() => { startGame(); nextStage(); endGame(); });
            await expect(page.locator('#pick-name')).toContainText('2');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => ({ stage, score, lives }))).toMatchObject({ stage: 1, lives: 3 });
        });

        test('nonsense in storage does not break the stage picker', async ({ page }) => {
            for (const bad of ['99', '-4', 'abc', '2.7']) {
                await page.evaluate((v) => localStorage.setItem('dino-stage', v), bad);
                await page.reload();
                const u = await page.evaluate(() => unlocked);
                expect(Number.isInteger(u) && u >= 0 && u <= 11).toBe(true);
            }
        });

        test('every stage draws', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            const looks = await page.evaluate(() => STAGES.map((s, i) => {
                startGame(i);
                obstacles.length = 0;
                Object.keys(KINDS).forEach((k, n) => spawnObstacle(k, { x: 150 + n * 60 }));
                draw();
                return canvas.toDataURL().length > 5000 ? canvas.toDataURL() : 'blank';
            }));
            expect(new Set(looks).size).toBe(12);
            expect(looks).not.toContain('blank');
            expect(errors).toEqual([]);
        });
    });

    // -----------------------------------------------------------------------
    // Lives
    // -----------------------------------------------------------------------
    test.describe('lives', () => {
        test('a hit costs one life, clears the obstacle and gives a moment of safety', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame();
                spawnObstacle('cactus', { x: dino.x });
                step(0.016);
                const first = { state, lives, left: obstacles.length };
                spawnObstacle('cactus', { x: dino.x });
                step(0.016);
                const safe = lives;
                obstacles.length = 0;
                nextSpawnDist = Infinity;
                step(HURT_TIME);
                spawnObstacle('cactus', { x: dino.x });
                step(0.016);
                return { first, safe, later: lives };
            });
            expect(r).toEqual({ first: { state: 'running', lives: 2, left: 0 }, safe: 2, later: 1 });
        });

        test('the HUD shows the lives left', async ({ page }) => {
            await page.evaluate(() => { startGame(); lives = 2; updateHud(); });
            await expect(page.locator('#lives')).toHaveText('♥♥♡');
        });
    });

    // -----------------------------------------------------------------------
    // Fairness: a steady runner can clear everything
    // -----------------------------------------------------------------------
    test.describe('fairness', () => {
        test('there is always time to land and react between obstacles', async ({ page }) => {
            const r = await page.evaluate(() => {
                const airtime = -2 * JUMP_V / GRAVITY;
                Math.random = () => 0; // the tightest spacing there is
                const out = [];
                for (let lp = 0; lp < 4; lp++) {
                    for (let i = 0; i < 12; i++) {
                        startGame(i); lap = lp; distance = 5000; stageDist = STAGES[i].length;
                        speed = currentSpeed();
                        const o = spawnObstacle('flock');
                        scheduleNextSpawn(o);
                        out.push((nextSpawnDist - distance - o.w) / speed - airtime);
                    }
                }
                return Math.min(...out);
            });
            expect(r).toBeGreaterThan(0.25);
        });

        // Plays with the real simulation. It only knows what is on the screen.
        const bot = `(from, lp, seed) => {
            let s = seed;
            Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
            startGame(from); lap = lp;
            let hits = 0;
            for (let i = 0; i < 60 * 60 && state === 'running' && stage === from; i++) {
                const o = obstacles.find((b) => b.x + b.w > dino.x);
                let duck = false;
                if (o) {
                    const under = o.y + o.h <= GROUND_Y - DUCK_H + 2;
                    if (under) duck = o.x - dino.x - DINO_W < speed * 0.15;
                    else if (o.x + o.w / 2 - dino.x - DINO_W / 2 <= speed * 0.317) jump();
                }
                setDuck(duck);
                const before = lives;
                step(1 / 60);
                if (stage === from && lives < before) hits++;
            }
            return { hits, moved: stage !== from || state === 'won' };
        }`;
        for (const lp of [0, 1, 4]) {
            test(`a steady runner clears all twelve stages untouched (lap ${lp + 1})`, async ({ page }) => {
                const bad = await page.evaluate(({ src, lp }) => {
                    const run = eval(src);
                    const out = [];
                    for (let i = 0; i < 12; i++) {
                        for (const seed of [11, 222, 3333, 44444]) {
                            const r = run(i, lp, seed);
                            if (r.hits || !r.moved) out.push({ i, seed, ...r });
                        }
                    }
                    return out;
                }, { src: bot, lp });
                expect(bad).toEqual([]);
            });
        }

        test('standing still does not work: every stage has something to dodge', async ({ page }) => {
            const hit = await page.evaluate(() => STAGES.map((s, i) => {
                startGame(i);
                for (let n = 0; n < 60 * 12 && lives === 3; n++) step(1 / 60);
                return lives < 3;
            }));
            expect(hit).toEqual(Array(12).fill(true));
        });
    });

    // -----------------------------------------------------------------------
    // Bugs found while polishing
    // -----------------------------------------------------------------------
    test.describe('regressions', () => {
        const key = (page, k, repeat) => page.evaluate(([k, repeat]) => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: k, repeat, cancelable: true }));
        }, [k, repeat]);

        test('clouds keep coming on a long run', async ({ page }) => {
            const n = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 60 * 40; i++) { obstacles.length = 0; step(1 / 60); }
                return clouds.filter((c) => c.x > -60 && c.x < CANVAS_W + 200).length;
            });
            expect(n).toBeGreaterThan(1);
        });

        test('holding Space through a fall does not skip the result', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame(); });
            await page.waitForTimeout(700);
            await key(page, ' ', true);
            expect(await page.evaluate(() => state)).toBe('over');
            await key(page, ' ', false);
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('a late jump press does not skip the result', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame(); });
            await key(page, ' ', false);
            expect(await page.evaluate(() => state)).toBe('over');
            await expect(page.locator('#btn-start')).toBeDisabled();
            await expect(page.locator('#btn-start')).toBeEnabled();
        });

        test('a jump pressed just before landing still counts', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame();
                nextSpawnDist = Infinity;
                jump();
                step(0.58);
                const airborne = !dino.onGround;
                jump();
                step(0.12);
                return { airborne, again: !dino.onGround && dino.y < GROUND_Y - 10 };
            });
            expect(r).toEqual({ airborne: true, again: true });
        });

        test('a jump pressed early in the air is not saved up', async ({ page }) => {
            expect(await page.evaluate(() => {
                startGame(); nextSpawnDist = Infinity;
                jump(); step(0.2); jump(); step(0.6);
                return dino.onGround;
            })).toBe(true);
        });

        test('duck stays down while either duck key is held', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.down('ArrowDown');
            await page.keyboard.down('s');
            await page.keyboard.up('s');
            expect(await page.evaluate(() => dino.ducking)).toBe(true);
            await page.keyboard.up('ArrowDown');
            expect(await page.evaluate(() => dino.ducking)).toBe(false);
        });

        test('duck pressed during a pause counts on resume', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            await page.keyboard.down('ArrowDown');
            await page.keyboard.press('p');
            expect(await page.evaluate(() => dino.ducking)).toBe(true);
        });

        test('losing the window releases duck', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.down('ArrowDown');
            await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            expect(await page.evaluate(() => dino.ducking)).toBe(false);
        });

        test('hiding the tab pauses the run', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('Space resumes a paused run', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('clicking the canvas jumps', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.locator('#canvas').click({ position: { x: 200, y: 60 } });
            expect(await page.evaluate(() => dino.vy < 0 || !dino.onGround)).toBe(true);
        });

        test('the game loads and plays when storage is blocked', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.reload();
            await page.evaluate(() => { startGame(); nextStage(); endGame(); });
            expect(await page.evaluate(() => state)).toBe('over');
            expect(errors).toEqual([]);
        });
    });

    // -----------------------------------------------------------------------
    // Any screen
    // -----------------------------------------------------------------------
    test.describe('fits the window', () => {
        for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 1100], [500, 800], [360, 640], [700, 330]]) {
            test(`${w}x${h}`, async ({ page }) => {
                await page.evaluate(() => { startGame(3); endGame(); }); // the fullest overlay
                await page.setViewportSize({ width: w, height: h });
                await expect.poll(() => page.evaluate(() => {
                    const r = document.querySelector('.game').getBoundingClientRect();
                    const o = overlay;
                    return {
                        fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight + 0.5,
                        scroll: document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight,
                        overlay: o.scrollHeight <= o.clientHeight && o.scrollWidth <= o.clientWidth,
                    };
                })).toEqual({ fits: true, scroll: true, overlay: true });
                const cw = await page.evaluate(() => canvas.getBoundingClientRect().width);
                expect(cw).toBeGreaterThan(Math.min(w, 960) * 0.6);
            });
        }
    });
});
