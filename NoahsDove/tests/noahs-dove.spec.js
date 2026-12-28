const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Starts a run and freezes the render loop, so a test can step tick() itself. */
async function freeze(page) {
    await page.keyboard.press('Space');
    await page.evaluate(() => { state = 'paused'; overlay.classList.remove('visible'); });
}

/**
 * Plays with a simple pilot: flap whenever the dove nears the bottom of the
 * next gap. It steps the real tick(), so what it clears a player can clear.
 */
const PILOT = `(maxTicks, until) => {
    for (let i = 0; i < maxTicks; i++) {
        if (state === 'won' || state === 'over' || (until && until())) return i;
        const next = pipes.find(p => p.x + PIPE_W > BIRD_X - BIRD_R);
        const sill = next ? next.gapY + next.gap : floorY - 150;
        if (phase === 'ready' || bird.y + bird.vy > sill - BIRD_R - 8) flap();
        tick();
    }
    return maxTicks;
}`;

/** Replaces Math.random with a seeded generator, so a course can be repeated. */
const SEED = `(seed) => { let a = seed; Math.random = () => {
    a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;

test.describe("Noah's Dove", () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => localStorage.clear());
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test("page title is Noah's Dove", async ({ page }) => {
            await expect(page).toHaveTitle("Noah's Dove");
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText(/flap|space/i);
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('starts on the first flight with three lives', async ({ page }) => {
            await expect(page.locator('#lives')).toHaveAttribute('aria-label', '3 lives');
            await expect(page.locator('#stage')).toHaveText('1/12');
            await expect(page.locator('#stage-name')).toContainText('Genesis 8:1');
        });

        test('bird starts with zero vertical velocity', async ({ page }) => {
            const vy = await page.evaluate(() => bird.vy);
            expect(vy).toBe(0);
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
        test('Space dismisses the overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('ArrowUp dismisses the overlay', async ({ page }) => {
            await page.keyboard.press('ArrowUp');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start button dismisses the overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('clicking the start screen starts the game', async ({ page }) => {
            await page.locator('#overlay').click({ position: { x: 200, y: 120 } });
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('clicking the canvas flaps while running', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { bird.vy = 5; }); // falling
            await page.locator('#canvas').click({ position: { x: 200, y: 300 } });
            const vy = await page.evaluate(() => bird.vy);
            expect(vy).toBeLessThan(0);
        });

        test('state is running after start', async ({ page }) => {
            await page.keyboard.press('Space');
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('starting flaps the bird upward immediately', async ({ page }) => {
            await page.keyboard.press('Space');
            const vy = await page.evaluate(() => bird.vy);
            expect(vy).toBeLessThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // Physics: gravity and flapping
    // -----------------------------------------------------------------------
    test.describe('physics', () => {
        test('gravity increases downward velocity over time', async ({ page }) => {
            await page.keyboard.press('Space');
            // Zero the velocity, then let gravity act with no flapping.
            await page.evaluate(() => { bird.vy = 0; });
            const before = await page.evaluate(() => bird.vy);
            await page.waitForTimeout(200);
            const after = await page.evaluate(() => bird.vy);
            expect(after).toBeGreaterThan(before);
        });

        test('the bird falls when not flapping', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { bird.vy = 0; });
            const y0 = await page.evaluate(() => bird.y);
            await page.waitForTimeout(200);
            const y1 = await page.evaluate(() => bird.y);
            expect(y1).toBeGreaterThan(y0);
        });

        test('flapping sets an upward velocity', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { bird.vy = 5; }); // falling
            await page.keyboard.press('Space');
            const vy = await page.evaluate(() => bird.vy);
            expect(vy).toBeLessThan(0);
        });

        test('the bird cannot pass the ceiling', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { bird.y = -50; bird.vy = -20; });
            await page.waitForTimeout(120);
            const y = await page.evaluate(() => bird.y);
            expect(y).toBeGreaterThanOrEqual(0);
        });
    });

    // -----------------------------------------------------------------------
    // Pipes
    // -----------------------------------------------------------------------
    test.describe('pipes', () => {
        test('at least one pipe exists after starting', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.waitForTimeout(120);
            const count = await page.evaluate(() => pipes.length);
            expect(count).toBeGreaterThanOrEqual(1);
        });

        test('pipes scroll to the left', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.waitForTimeout(60);
            const x0 = await page.evaluate(() => pipes[0].x);
            await page.waitForTimeout(200);
            const x1 = await page.evaluate(() => pipes[0].x);
            expect(x1).toBeLessThan(x0);
        });

        test('passing a pipe increments the score', async ({ page }) => {
            await page.keyboard.press('Space');
            // Place a single unpassed pipe just to the left of the bird so its
            // right edge has already cleared the bird's x on the next tick.
            await page.evaluate(() => {
                pipes = [{ x: BIRD_X - BIRD_R - PIPE_W - 1, gapY: 200, gap: 165, passed: false }];
            });
            await page.waitForTimeout(120);
            const score = parseInt(await page.locator('#score').textContent(), 10);
            expect(score).toBeGreaterThanOrEqual(1);
        });
    });

    // -----------------------------------------------------------------------
    // Collision / game over
    // -----------------------------------------------------------------------
    test.describe('game over', () => {
        test('falling into the water on the last life ends the game', async ({ page }) => {
            await freeze(page);
            const s = await page.evaluate(() => {
                lives = 1; bird.y = HEIGHT; bird.vy = 10; tick(); return state;
            });
            expect(s).toBe('over');
        });

        test('hitting a peak on the last life ends the game', async ({ page }) => {
            await freeze(page);
            const s = await page.evaluate(() => {
                lives = 1;
                pipes = [{ x: BIRD_X - BIRD_R, gapY: HEIGHT, gap: 165, passed: false }];
                tick();
                return state;
            });
            expect(s).toBe('over');
        });

        test('game over overlay is shown', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Rest Your Wings');
        });

        test('Play Again button appears after game over', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('restarting resets the score to 0', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { score = 7; scoreEl.textContent = score; });
            await page.evaluate(() => endGame());
            await page.waitForTimeout(600);
            await page.keyboard.press('Space');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('the bird stops moving after game over', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            const y0 = await page.evaluate(() => bird.y);
            await page.waitForTimeout(200);
            const y1 = await page.evaluate(() => bird.y);
            expect(y1).toBe(y0);
        });
    });

    // -----------------------------------------------------------------------
    // Best score
    // -----------------------------------------------------------------------
    test.describe('best score', () => {
        test('best score updates on game over when the score is higher', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { score = 5; scoreEl.textContent = score; endGame(); });
            const best = parseInt(await page.locator('#best').textContent(), 10);
            expect(best).toBeGreaterThanOrEqual(5);
        });

        test('best score persists to localStorage', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { score = 4; scoreEl.textContent = score; endGame(); });
            const stored = await page.evaluate(() => localStorage.getItem('noahs-dove-best'));
            expect(parseInt(stored, 10)).toBeGreaterThanOrEqual(4);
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

        test('the bird does not move while paused', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            const y0 = await page.evaluate(() => bird.y);
            await page.waitForTimeout(200);
            const y1 = await page.evaluate(() => bird.y);
            expect(y1).toBe(y0);
        });
    });

    // -----------------------------------------------------------------------
    // Lives
    // -----------------------------------------------------------------------
    test.describe('lives', () => {
        const crash = () => {
            pipes = [{ x: BIRD_X - BIRD_R, gapY: HEIGHT, gap: 165, passed: false }];
            tick();
        };

        test('a crash costs one life and the run goes on', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(crash);
            expect(await page.evaluate(() => ({ lives, state, phase })))
                .toEqual({ lives: 2, state: 'running', phase: 'crash' });
            await expect(page.locator('#lives')).toHaveAttribute('aria-label', '2 lives');
        });

        test('flapping during the tumble is ignored', async ({ page }) => {
            await freeze(page);
            await page.evaluate(crash);
            expect(await page.evaluate(() => {
                state = 'running'; flap(); const p = phase; state = 'paused'; return p;
            })).toBe('crash');
        });

        test('after a crash the dove hovers in clear air until the next flap', async ({ page }) => {
            await freeze(page);
            await page.evaluate(crash);
            const r = await page.evaluate(() => {
                for (let i = 0; i < 200; i++) tick();
                const waiting = { phase, lives, y: bird.y, near: pipes.some(p => p.x < 400) };
                for (let i = 0; i < 100; i++) tick();
                const still = bird.y === waiting.y;
                state = 'running'; flap(); state = 'paused';
                return { ...waiting, still, after: phase, vy: bird.vy };
            });
            expect(r).toMatchObject({ phase: 'ready', lives: 2, near: false, still: true, after: 'fly' });
            expect(r.vy).toBeLessThan(0);
        });

        test('a crash keeps the score and the gates already cleared', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                gatesPassed = 6; spawned = 8; score = 9; loseLife();
                for (let i = 0; i < 200; i++) tick();
                return { score, gatesPassed, stage, next: pipes[0].index };
            });
            expect(r).toEqual({ score: 9, gatesPassed: 6, stage: 1, next: 6 });
        });
    });

    // -----------------------------------------------------------------------
    // The twelve flights
    // -----------------------------------------------------------------------
    test.describe('twelve flights', () => {
        test('there are twelve, each named from Genesis 8 in verse order', async ({ page }) => {
            const s = await page.evaluate(() => STAGES.map(({ name, ref }) => ({ name, ref })));
            expect(s).toHaveLength(12);
            expect(new Set(s.map(x => x.name)).size).toBe(12);
            const verses = s.map(x => +/^Genesis 8:(\d+)$/.exec(x.ref)[1]);
            expect(verses).toEqual([...verses].sort((a, b) => a - b));
        });

        test('flights get faster and tighter while the waters go down', async ({ page }) => {
            const s = await page.evaluate(() => STAGES.map(x => ({ ...x })));
            for (let i = 1; i < s.length; i++) {
                expect(s[i].speed).toBeGreaterThanOrEqual(s[i - 1].speed);
                expect(s[i].gap).toBeLessThanOrEqual(s[i - 1].gap);
                expect(s[i].water).toBeLessThan(s[i - 1].water);
            }
        });

        test('clearing the last gate of a flight begins the next', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                gatesPassed = STAGES[0].gates - 1;
                pipes = [{ x: BIRD_X - BIRD_R - PIPE_W - 1, gapY: 100, gap: 300, passed: false }];
                tick();
                return { stage, banner: bannerTicks > 0 };
            });
            expect(r).toEqual({ stage: 1, banner: true });
            await expect(page.locator('#stage')).toHaveText('2/12');
            await expect(page.locator('#stage-name')).toContainText('Genesis 8:2');
        });

        test('the water line sinks to the new flight\'s level', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                const before = floorY;
                gatesPassed = STAGES[0].gates; enterStage(1);
                for (let i = 0; i < 400; i++) { bird.y = 200; bird.vy = 0; pipes = []; tick(); }
                return { before, after: floorY, want: HEIGHT - STAGES[1].water };
            });
            expect(r.after).toBeGreaterThan(r.before);
            expect(r.after).toBeCloseTo(r.want, 1);
        });

        test('every gap lies between the sky and the water', async ({ page }) => {
            await freeze(page);
            const bad = await page.evaluate(() => {
                const out = [];
                for (let n = 0; n < 20; n++) {
                    pipes = []; spawned = 0;
                    while (spawned < TOTAL_GATES) {
                        spawnPipe();
                        const p = pipes[pipes.length - 1];
                        const s = STAGES[stageOf(p.index)];
                        if (p.gapY < 40 || p.gapY + p.gap > HEIGHT - s.water - 30) out.push({ ...p });
                    }
                }
                return out;
            });
            expect(bad).toEqual([]);
        });

        test('clearing the last gate wins the game', async ({ page }) => {
            await freeze(page);
            await page.evaluate(() => {
                gatesPassed = spawned = TOTAL_GATES - 1; enterStage(11);
                pipes = [{ x: BIRD_X - BIRD_R - PIPE_W - 1, gapY: 100, gap: 300, passed: false }];
                spawned = TOTAL_GATES;
                tick();
            });
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay-title')).toContainText('Dry Land');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
            test(`a simple pilot can fly all twelve without a crash (course ${seed})`, async ({ page }) => {
                await page.evaluate(`(${SEED})(${seed})`);
                await page.keyboard.press('Space');
                const r = await page.evaluate(`(() => {
                    (${PILOT})(40000);
                    return { state, lives, stage, gatesPassed };
                })()`);
                expect(r).toEqual({ state: 'won', lives: 3, stage: 11, gatesPassed: await page.evaluate(() => TOTAL_GATES) });
            });
        }
    });

    // -----------------------------------------------------------------------
    // Winds and leaves
    // -----------------------------------------------------------------------
    test.describe('winds and leaves', () => {
        test('early flights are calm and later ones have winds', async ({ page }) => {
            const g = await page.evaluate(() => STAGES.map(s => s.gust));
            expect(g.slice(0, 4)).toEqual([0, 0, 0, 0]);
            expect(g[11]).toBeGreaterThan(0);
        });

        test('a wind pushes the dove only while she is in it', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                const fall = (gust, x) => {
                    pipes = [{ x, gapY: 100, gap: 300, lead: 200, gust, passed: false }];
                    bird.y = 200; bird.vy = 0; tick(); return bird.vy;
                };
                return { calm: fall(0, 200), up: fall(-0.1, 200), down: fall(0.1, 200), away: fall(0.1, 500) };
            });
            expect(r.up).toBeLessThan(r.calm);
            expect(r.down).toBeGreaterThan(r.calm);
            expect(r.away).toBe(r.calm);
        });

        test('an olive leaf is gathered once, for one point', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                pipes = [{ x: 250, gapY: 100, gap: 300, lead: 200, passed: false, leaf: { dx: 250 - BIRD_X, y: 200, taken: false } }];
                const out = [];
                for (let i = 0; i < 2; i++) { bird.y = 200; bird.vy = 0; tick(); out.push([score, leaves]); }
                return out;
            });
            expect(r).toEqual([[1, 1], [1, 1]]);
            await expect(page.locator('#leaves')).toHaveText('1');
        });

        test('ten leaves restore a life, never past three', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                lives = 1; leaves = 9; gatherLeaf({ taken: false });
                const a = lives;
                lives = 3; leaves = 19; gatherLeaf({ taken: false });
                return [a, lives];
            });
            expect(r).toEqual([2, 3]);
        });
    });

    // -----------------------------------------------------------------------
    // Carrying on from a later flight
    // -----------------------------------------------------------------------
    test.describe('continue', () => {
        test('no continue button before a second flight is reached', async ({ page }) => {
            await expect(page.locator('#btn-continue')).toBeHidden();
        });

        test('continue begins at the furthest flight with a fresh score', async ({ page }) => {
            await freeze(page);
            await page.evaluate(() => { enterStage(4); score = 12; endGame(); });
            const btn = page.locator('#btn-continue');
            await expect(btn).toHaveText('Continue from Flight 5');
            await btn.click();
            expect(await page.evaluate(() => ({ stage, score, lives, state, first: pipes[0].index })))
                .toEqual({ stage: 4, score: 0, lives: 3, state: 'running', first: await page.evaluate(() => stageStart(4)) });
        });

        test('Start always begins at the first flight', async ({ page }) => {
            await freeze(page);
            await page.evaluate(() => { enterStage(4); endGame(); });
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => stage)).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Bugs fixed in the polishing pass
    // -----------------------------------------------------------------------
    test.describe('regressions', () => {
        test('holding Space down does not keep flapping', async ({ page }) => {
            await page.keyboard.down('Space');
            await page.evaluate(() => { bird.vy = 5; });
            await page.keyboard.down('Space'); // sent with repeat = true
            expect(await page.evaluate(() => bird.vy)).toBeGreaterThan(0);
        });

        test('a flap meant to save the dove does not skip the game over screen', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('over');
        });

        test('a gate does not score until the tail is clear of it', async ({ page }) => {
            await freeze(page);
            const n = await page.evaluate(() => {
                pipes = [{ x: BIRD_X - PIPE_W - 1, gapY: 100, gap: 300, passed: false }];
                bird.y = 200; bird.vy = 0; tick(); return score;
            });
            expect(n).toBe(0);
        });

        test('right-clicking does not flap', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { bird.vy = 5; });
            await page.locator('#canvas').click({ button: 'right' });
            expect(await page.evaluate(() => bird.vy)).toBeGreaterThan(0);
        });

        test('pausing and resuming repeatedly does not speed the game up', async ({ page }) => {
            await page.keyboard.press('Space');
            const ticks = await page.evaluate(async () => {
                for (let i = 0; i < 10; i++) { pauseGame(); resumeGame(); }
                flap();
                let n = 0; const real = tick;
                tick = () => { n++; bird.y = 200; bird.vy = 0; pipes = []; };
                await new Promise(r => setTimeout(r, 660));
                tick = real;
                return n;
            });
            expect(ticks).toBeLessThanOrEqual(36); // 660 ms of 22 ms ticks, plus slack
        });

        test('resuming waits for a flap instead of dropping the dove', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            await page.locator('#btn-start').click();
            const y0 = await page.evaluate(() => bird.y);
            await page.waitForTimeout(200);
            expect(await page.evaluate(() => ({ y: bird.y, state, phase })))
                .toEqual({ y: y0, state: 'running', phase: 'ready' });
        });

        test('hiding the tab pauses the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('a long stall is not made up by racing ahead', async ({ page }) => {
            await page.keyboard.press('Space');
            const ticks = await page.evaluate(async () => {
                let n = 0; const real = tick;
                tick = () => { n++; };
                const until = performance.now() + 1500;
                while (performance.now() < until) { /* stall */ }
                await new Promise(r => setTimeout(r, 200));
                tick = real;
                return n;
            });
            expect(ticks).toBeLessThan(25); // without the fix: about 77
        });

        test('a best score from the earlier version is kept', async ({ page }) => {
            await page.addInitScript(() => localStorage.setItem('flappy-best', '17'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('17');
        });

        test('the game still runs when storage is blocked', async ({ page }) => {
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.reload();
            await page.keyboard.press('Space');
            await page.evaluate(() => { score = 3; endGame(); });
            await expect(page.locator('#best')).toHaveText('3');
            expect(errors.filter(m => m !== 'blocked')).toEqual([]);
        });
    });

    // -----------------------------------------------------------------------
    // Fitting any screen
    // -----------------------------------------------------------------------
    test.describe('fitting the screen', () => {
        for (const [w, h] of [[320, 568], [360, 760], [768, 1024], [900, 420], [1280, 720], [1920, 1080]]) {
            test(`fits ${w}×${h} without scrolling`, async ({ page }) => {
                await page.setViewportSize({ width: w, height: h });
                await page.waitForTimeout(400);
                const r = await page.evaluate(() => {
                    const b = canvas.getBoundingClientRect();
                    const d = document.documentElement;
                    return {
                        sw: d.scrollWidth, sh: d.scrollHeight, cw: b.width, ch: b.height,
                        ratio: b.width / b.height, world: viewW / HEIGHT, viewW,
                    };
                });
                expect(r.sw).toBeLessThanOrEqual(w);
                expect(r.sh).toBeLessThanOrEqual(h);
                expect(r.ch).toBeGreaterThan(h * 0.45);
                expect(r.viewW).toBeGreaterThanOrEqual(400);
                expect(Math.abs(r.ratio - r.world)).toBeLessThan(0.02); // never stretched
            });
        }

        test('a wide window shows more sky ahead', async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 720 });
            await page.waitForTimeout(400);
            expect(await page.evaluate(() => viewW)).toBeGreaterThan(700);
        });

        test('new gates always appear beyond the edge of the view', async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 720 });
            await page.waitForTimeout(400);
            await freeze(page);
            const least = await page.evaluate(`(() => {
                let min = Infinity, seen = pipes[pipes.length - 1].index;
                (${PILOT})(3000, () => {
                    for (const p of pipes) if (p.index > seen) { seen = p.index; min = Math.min(min, p.x - viewW); }
                });
                return min;
            })()`);
            expect(least).toBeGreaterThanOrEqual(0);
        });

        test('the overlay text stays inside a small canvas', async ({ page }) => {
            await page.setViewportSize({ width: 844, height: 390 });
            await page.evaluate(() => { reached = 4; state = 'running'; endGame(); });
            await page.waitForTimeout(400);
            const r = await page.evaluate(() => ({ s: overlay.scrollHeight, c: overlay.clientHeight }));
            expect(r.s).toBeLessThanOrEqual(r.c);
        });
    });
});
