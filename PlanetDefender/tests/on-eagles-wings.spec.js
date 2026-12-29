const { test, expect } = require('@playwright/test');
const { SETTLE, open } = require('./helpers');

// Advance the simulation deterministically: `frames` calls to step(dt). The
// requestAnimationFrame loop is switched off in beforeEach (autoStep = false),
// so these are the only calls to step() that happen during a spec.
const advance = (page, frames, dt = 1 / 60) =>
    page.evaluate(([f, d]) => {
        for (let i = 0; i < f; i++) step(d);
    }, [frames, dt]);

// Chromium can acknowledge a synthetic key event before the page's listener has
// run, so every press is confirmed against the game state before the simulation
// is advanced.
const hold = async (page, key) => {
    await page.keyboard.down(key);
    await page.waitForFunction((k) => heldKeys.has(k), key);
};

const release = async (page, key) => {
    await page.keyboard.up(key);
    await page.waitForFunction((k) => !heldKeys.has(k), key);
};

// Start a run with nothing random happening: no camp kites, no falcons, no
// bird fire, and camp-completion switched off so an empty field does not end
// the camp mid-spec. Specs opt back into whichever piece they are about.
const startEmpty = (page) =>
    page.evaluate(() => {
        startGame(1);
        spawnEnabled = false;
        thornsEnabled = false;
        campActive = false;
        birds.length = 0;
        thorns.length = 0;
    });

test.describe('On Eagles’ Wings', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await page.evaluate(() => setSeed(12345));
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is On Eagles’ Wings', async ({ page }) => {
            await expect(page).toHaveTitle('On Eagles’ Wings');
        });

        test('the desktop view is 800 by 480 units, backed by whole device pixels', async ({ page }) => {
            const r = await page.evaluate(() => ({ viewW, VIEW_H, ratio: canvas.width / canvas.height }));
            expect(r.viewW).toBe(800);
            expect(r.VIEW_H).toBe(480);
            expect(r.ratio).toBeCloseTo(800 / 480, 1);
        });

        test('start overlay is visible and prompts the player', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-help')).toContainText(/space/i);
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('HUD shows starting score, camp, lives and winds', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#lives')).toHaveText('3');
            await expect(page.locator('#winds')).toHaveText('3');
        });

        test('the land starts with ten lambs on the ground', async ({ page }) => {
            const humans = await page.evaluate(() =>
                lambs.map((h) => ({ state: h.state, dy: Math.abs(h.y - GROUND_Y) }))
            );
            expect(humans).toHaveLength(10);
            expect(humans.every((h) => h.state === 'ground')).toBe(true);
            expect(humans.every((h) => h.dy < 20)).toBe(true);
        });

        test('lambs are spread around the land, not stacked', async ({ page }) => {
            const xs = await page.evaluate(() => lambs.map((h) => h.x));
            expect(new Set(xs.map(Math.round)).size).toBe(10);
            expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(500);
        });

        test('nothing moves before the game starts', async ({ page }) => {
            const before = await page.evaluate(() => ({ x: eagle.x, y: eagle.y }));
            await advance(page, 60);
            const after = await page.evaluate(() => ({ x: eagle.x, y: eagle.y }));
            expect(after).toEqual(before);
        });
    });

    // -----------------------------------------------------------------------
    // Starting a run
    // -----------------------------------------------------------------------
    test.describe('starting', () => {
        test('Space starts the game and hides the overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('playing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('a fresh camp spawns kites around the land', async ({ page }) => {
            await page.evaluate(() => startGame(1));
            const kites = await page.evaluate(() =>
                birds.filter((e) => e.type === 'kite').length
            );
            expect(kites).toBe(5); // min(4 + camp, 12) with camp === 1
        });

        test('camp kites start in the upper part of the play area', async ({ page }) => {
            await page.evaluate(() => startGame(1));
            const ys = await page.evaluate(() =>
                birds.filter((e) => e.type === 'kite').map((e) => e.y)
            );
            const bounds = await page.evaluate(() => ({ top: VIEW_TOP, ground: GROUND_Y }));
            expect(ys.every((y) => y > bounds.top && y < bounds.ground * 0.75)).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Ship movement
    // -----------------------------------------------------------------------
    test.describe('eagle', () => {
        test('thrusting right builds rightward velocity and faces right', async ({ page }) => {
            await startEmpty(page);
            await hold(page, 'ArrowRight');
            await advance(page, 20);
            const s = await page.evaluate(() => ({ vx: eagle.vx, facing: eagle.facing }));
            await release(page, 'ArrowRight');
            expect(s.vx).toBeGreaterThan(50);
            expect(s.facing).toBe(1);
        });

        test('thrusting left builds leftward velocity and faces left', async ({ page }) => {
            await startEmpty(page);
            await hold(page, 'ArrowLeft');
            await advance(page, 20);
            const s = await page.evaluate(() => ({ vx: eagle.vx, facing: eagle.facing }));
            await release(page, 'ArrowLeft');
            expect(s.vx).toBeLessThan(-50);
            expect(s.facing).toBe(-1);
        });

        test('A and D thrust like the arrow keys', async ({ page }) => {
            await startEmpty(page);
            await hold(page, 'd');
            await advance(page, 20);
            const right = await page.evaluate(() => eagle.vx);
            await release(page, 'd');
            expect(right).toBeGreaterThan(50);

            await hold(page, 'a');
            await advance(page, 60);
            const left = await page.evaluate(() => eagle.vx);
            await release(page, 'a');
            expect(left).toBeLessThan(0);
        });

        test('the eagle coasts and slows when thrust is released', async ({ page }) => {
            await startEmpty(page);
            await hold(page, 'ArrowRight');
            await advance(page, 30);
            await release(page, 'ArrowRight');
            const moving = await page.evaluate(() => eagle.vx);
            await advance(page, 10);
            const coasting = await page.evaluate(() => eagle.vx);
            expect(coasting).toBeGreaterThan(0);
            expect(coasting).toBeLessThan(moving);
        });

        test('horizontal speed is capped', async ({ page }) => {
            await startEmpty(page);
            await hold(page, 'ArrowRight');
            await advance(page, 600);
            const s = await page.evaluate(() => ({ vx: eagle.vx, cap: MAX_VX }));
            await release(page, 'ArrowRight');
            expect(s.vx).toBeLessThanOrEqual(s.cap + 0.001);
        });

        test('up and down thrust move the eagle vertically', async ({ page }) => {
            await startEmpty(page);
            const y0 = await page.evaluate(() => eagle.y);
            await hold(page, 'ArrowUp');
            await advance(page, 30);
            await release(page, 'ArrowUp');
            const up = await page.evaluate(() => eagle.y);
            expect(up).toBeLessThan(y0);

            await hold(page, 'ArrowDown');
            await advance(page, 60);
            await release(page, 'ArrowDown');
            expect(await page.evaluate(() => eagle.y)).toBeGreaterThan(up);
        });

        test('the eagle is clamped inside the play area', async ({ page }) => {
            await startEmpty(page);
            await hold(page, 'ArrowUp');
            await advance(page, 400);
            await release(page, 'ArrowUp');
            const top = await page.evaluate(() => ({ y: eagle.y, min: EAGLE_MIN_Y }));
            expect(top.y).toBeGreaterThanOrEqual(top.min - 0.001);

            await hold(page, 'ArrowDown');
            await advance(page, 600);
            await release(page, 'ArrowDown');
            const bottom = await page.evaluate(() => ({ y: eagle.y, max: EAGLE_MAX_Y }));
            expect(bottom.y).toBeLessThanOrEqual(bottom.max + 0.001);
        });

        test('the eagle wraps around the land', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                eagle.x = WORLD_W - 10;
                eagle.vx = 400;
            });
            await advance(page, 10);
            const x = await page.evaluate(() => eagle.x);
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThan(200);
        });

        test('wrapDX returns the shortest signed distance', async ({ page }) => {
            const d = await page.evaluate(() => ({
                across: wrapDX(WORLD_W - 20, 20),
                back: wrapDX(20, WORLD_W - 20),
                near: wrapDX(100, 160),
            }));
            expect(d.across).toBeCloseTo(40, 5);
            expect(d.back).toBeCloseTo(-40, 5);
            expect(d.near).toBeCloseTo(60, 5);
        });

        test('worldToScreen maps the eagle near the middle of the canvas', async ({ page }) => {
            await startEmpty(page);
            await advance(page, 60);
            const sx = await page.evaluate(() => worldToScreen(eagle.x));
            expect(sx).toBeGreaterThan(0);
            expect(sx).toBeLessThan(800);
        });
    });

    // -----------------------------------------------------------------------
    // Shooting
    // -----------------------------------------------------------------------
    test.describe('gust', () => {
        test('Space fires a gust in the direction the eagle faces', async ({ page }) => {
            await startEmpty(page);
            await page.keyboard.press('Space');
            const b = await page.evaluate(() => gusts.map((x) => ({ vx: x.vx, y: x.y })));
            expect(b).toHaveLength(1);
            expect(b[0].vx).toBeGreaterThan(0);
        });

        test('firing while facing left sends the gust left', async ({ page }) => {
            await startEmpty(page);
            await hold(page, 'ArrowLeft');
            await advance(page, 5);
            await release(page, 'ArrowLeft');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => gusts[0].vx)).toBeLessThan(0);
        });

        test('there is a cooldown between shots', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => gust());
            await page.evaluate(() => gust());
            expect(await page.evaluate(() => gusts.length)).toBe(1);
            await advance(page, 20);
            await page.evaluate(() => gust());
            expect(await page.evaluate(() => gusts.length)).toBe(2);
        });

        test('gusts travel and then expire', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => gust());
            const x0 = await page.evaluate(() => gusts[0].x);
            await advance(page, 3);
            expect(await page.evaluate(() => gusts[0].x)).toBeGreaterThan(x0);
            await advance(page, 120);
            expect(await page.evaluate(() => gusts.length)).toBe(0);
        });

        test('no gusts are fired while idle', async ({ page }) => {
            await page.evaluate(() => gust());
            expect(await page.evaluate(() => gusts.length)).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Enemies
    // -----------------------------------------------------------------------
    test.describe('birds', () => {
        test('a gust destroys a kite and scores 150', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                eagle.x = 400;
                eagle.y = 200;
                eagle.vx = 0;
                eagle.facing = 1;
                spawnKite(500, 200);
            });
            await page.evaluate(() => gust());
            await advance(page, 30);
            const r = await page.evaluate(() => ({ birds: birds.length, score }));
            expect(r.birds).toBe(0);
            expect(r.score).toBe(150);
        });

        test('a kite descends toward the nearest lamb', async ({ page }) => {
            await startEmpty(page);
            const start = await page.evaluate(() => {
                lambs.length = 0;
                lambs.push(makeLamb(1000));
                spawnKite(1200, 150);
                return { x: birds[0].x, y: birds[0].y };
            });
            await advance(page, 60);
            const now = await page.evaluate(() => ({ x: birds[0].x, y: birds[0].y }));
            expect(now.y).toBeGreaterThan(start.y);
            expect(now.x).toBeLessThan(start.x);
        });

        test('a kite grabs a lamb and lifts it away', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                lambs.push(makeLamb(1000));
                spawnKite(1000, 300);
            });
            await advance(page, 120);
            const grabbed = await page.evaluate(() => ({
                lamb: lambs[0].state,
                kite: birds[0].state,
                dx: Math.abs(wrapDX(lambs[0].x, birds[0].x)),
            }));
            expect(grabbed.lamb).toBe('carried');
            expect(grabbed.kite).toBe('lift');
            expect(grabbed.dx).toBeLessThan(4);

            const y0 = await page.evaluate(() => birds[0].y);
            await advance(page, 30);
            const after = await page.evaluate(() => ({ y: birds[0].y, hy: lambs[0].y }));
            expect(after.y).toBeLessThan(y0);
            expect(after.hy).toBeGreaterThan(after.y); // lamb dangles below
        });

        test('a kite that escapes becomes a vulture and the lamb is lost', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                lambs.push(makeLamb(1000));
                const l = spawnKite(1000, 300);
                l.state = 'lift';
                l.carrying = lambs[0];
                lambs[0].state = 'carried';
                lambs[0].carrier = l;
            });
            await advance(page, 300);
            const r = await page.evaluate(() => ({
                types: birds.map((e) => e.type),
                lambs: lambs.length,
            }));
            expect(r.types).toEqual(['vulture']);
            expect(r.lambs).toBe(0);
        });

        test('shooting a carrier drops the lamb', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                lambs.push(makeLamb(1000));
                const l = spawnKite(500, 200);
                l.state = 'lift';
                l.carrying = lambs[0];
                lambs[0].state = 'carried';
                lambs[0].carrier = l;
                lambs[0].x = 500;
                lambs[0].y = 220;
                eagle.x = 400;
                eagle.y = 200;
                eagle.vx = 0;
                eagle.facing = 1;
            });
            await page.evaluate(() => gust());
            await advance(page, 30);
            const r = await page.evaluate(() => ({
                birds: birds.length,
                state: lambs[0].state,
            }));
            expect(r.birds).toBe(0);
            expect(r.state).toBe('falling');
        });

        test('a vulture closes in on the eagle', async ({ page }) => {
            await startEmpty(page);
            const d0 = await page.evaluate(() => {
                eagle.x = 400;
                eagle.y = 300;
                spawnVulture(700, 150);
                return Math.hypot(wrapDX(birds[0].x, eagle.x), eagle.y - birds[0].y);
            });
            await advance(page, 60);
            const d1 = await page.evaluate(() =>
                Math.hypot(wrapDX(birds[0].x, eagle.x), eagle.y - birds[0].y)
            );
            expect(d1).toBeLessThan(d0);
        });

        test('birds do not spawn falcons while spawning is disabled', async ({ page }) => {
            await startEmpty(page);
            await advance(page, 60 * 40);
            expect(await page.evaluate(() => birds.length)).toBe(0);
        });

        test('a falcon appears once a camp drags on', async ({ page }) => {
            await page.evaluate(() => {
                startGame(1);
                thornsEnabled = false;
                lambs.length = 0;   // nothing to abduct, so the kite just loiters
                birds.length = 0;
                spawnKite(100, GROUND_Y - 40); // keeps the camp alive
                eagle.x = 1600;
                eagle.y = EAGLE_MIN_Y;
            });
            // Stop just after the threshold: a falcon homes in fast enough to
            // ram the eagle (and vanish with it) within a couple of seconds.
            await advance(page, 60 * (await page.evaluate(() => CAMPS[0].falconAfter)) + 30);
            const types = await page.evaluate(() => birds.map((e) => e.type));
            expect(types).toContain('falcon');
        });
    });

    // -----------------------------------------------------------------------
    // Rescue
    // -----------------------------------------------------------------------
    test.describe('rescue', () => {
        test('flying into a falling lamb catches it and scores', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                const h = makeLamb(600);
                h.state = 'falling';
                h.y = 200;
                h.vy = 0;
                h.releaseY = 200;
                lambs.push(h);
                eagle.x = 600;
                eagle.y = 200;
                eagle.vx = 0;
                eagle.vy = 0;
            });
            await advance(page, 5);
            const r = await page.evaluate(() => ({ state: lambs[0].state, score }));
            expect(r.state).toBe('held');
            expect(r.score).toBe(500);
        });

        test('a held lamb follows the eagle', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                const h = makeLamb(600);
                h.state = 'held';
                lambs.push(h);
                eagle.held = h;
                eagle.x = 600;
                eagle.y = 200;
            });
            await hold(page, 'ArrowRight');
            await advance(page, 30);
            await release(page, 'ArrowRight');
            const r = await page.evaluate(() => ({
                dx: Math.abs(wrapDX(lambs[0].x, eagle.x)),
                below: lambs[0].y > eagle.y,
            }));
            expect(r.dx).toBeLessThan(4);
            expect(r.below).toBe(true);
        });

        test('carrying a lamb to the surface sets it down safely', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                const h = makeLamb(600);
                h.state = 'held';
                lambs.push(h);
                eagle.held = h;
                eagle.x = 600;
                eagle.y = 200;
                score = 0;
            });
            await hold(page, 'ArrowDown');
            await advance(page, 240);
            await release(page, 'ArrowDown');
            const r = await page.evaluate(() => ({
                state: lambs[0].state,
                held: eagle.held,
                score,
                y: lambs[0].y,
            }));
            expect(r.state).toBe('ground');
            expect(r.held).toBe(null);
            expect(r.score).toBe(500);
            expect(Math.abs(r.y - (await page.evaluate(() => GROUND_Y)))).toBeLessThan(20);
        });

        test('a lamb dropped from high up dies on impact', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                const h = makeLamb(600);
                h.state = 'falling';
                h.y = VIEW_TOP + 20;
                h.releaseY = VIEW_TOP + 20;
                h.vy = 0;
                lambs.push(h);
            });
            await advance(page, 240);
            expect(await page.evaluate(() => lambs.length)).toBe(0);
        });

        test('a lamb dropped from just above the ground survives', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                const h = makeLamb(600);
                h.state = 'falling';
                h.y = GROUND_Y - 40;
                h.releaseY = GROUND_Y - 40;
                h.vy = 0;
                lambs.push(h);
            });
            await advance(page, 120);
            const r = await page.evaluate(() => ({ n: lambs.length, state: lambs[0]?.state }));
            expect(r.n).toBe(1);
            expect(r.state).toBe('ground');
        });

        test('losing the last lamb destroys the land and mutates the kites', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                const h = makeLamb(600);
                h.state = 'falling';
                h.y = VIEW_TOP + 20;
                h.releaseY = VIEW_TOP + 20;
                h.vy = 0;
                lambs.push(h);
                spawnKite(1500, 200);
                spawnKite(2000, 200);
            });
            await advance(page, 240);
            const r = await page.evaluate(() => ({
                destroyed: scattered,
                types: birds.map((e) => e.type),
            }));
            expect(r.destroyed).toBe(true);
            expect(r.types).toEqual(['vulture', 'vulture']);
        });
    });

    // -----------------------------------------------------------------------
    // Smart winds
    // -----------------------------------------------------------------------
    test.describe('great wind', () => {
        test('B clears the birds on screen and spends a great wind', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                eagle.x = 400;
                camX = 0;
                spawnVulture(380, 200);
                spawnVulture(420, 300);
            });
            await page.keyboard.press('b');
            const r = await page.evaluate(() => ({ birds: birds.length, winds: winds, score }));
            expect(r.birds).toBe(0);
            expect(r.winds).toBe(2);
            expect(r.score).toBe(300);
        });

        test('a great wind leaves off-screen birds alone', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                eagle.x = 400;
                camX = 0;
                spawnVulture(400, 200);
                spawnVulture(2000, 200);
            });
            await page.evaluate(() => greatWind());
            expect(await page.evaluate(() => birds.length)).toBe(1);
        });

        test('winds cannot be used when none are left', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                winds = 0;
                eagle.x = 400;
                camX = 0;
                spawnVulture(400, 200);
                greatWind();
            });
            const r = await page.evaluate(() => ({ birds: birds.length, winds: winds }));
            expect(r.birds).toBe(1);
            expect(r.winds).toBe(0);
        });

        test('the great wind count is shown in the HUD', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => greatWind());
            await expect(page.locator('#winds')).toHaveText('2');
        });
    });

    // -----------------------------------------------------------------------
    // Damage, lives and game over
    // -----------------------------------------------------------------------
    test.describe('damage', () => {
        test('touching an bird costs a life', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                eagle.x = 400;
                eagle.y = 200;
                spawnVulture(402, 201);
            });
            await advance(page, 2);
            const r = await page.evaluate(() => ({ lives, state }));
            expect(r.lives).toBe(2);
            expect(r.state).toBe('dying');
        });

        test('an bird gust costs a life', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                eagle.x = 400;
                eagle.y = 200;
                thorns.push({ x: 404, y: 201, vx: 0, vy: 0, life: 3 });
            });
            await advance(page, 2);
            expect(await page.evaluate(() => lives)).toBe(2);
        });

        test('the eagle respawns after the death pause', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                eagle.x = 400;
                eagle.y = 200;
                spawnVulture(402, 201);
            });
            await advance(page, 2);
            await advance(page, 180);
            const r = await page.evaluate(() => ({ state, vx: eagle.vx, vy: eagle.vy }));
            expect(r.state).toBe('playing');
            expect(r.vx).toBe(0);
            expect(r.vy).toBe(0);
        });

        test('a held lamb is dropped when the eagle dies', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lambs.length = 0;
                const h = makeLamb(400);
                h.state = 'held';
                lambs.push(h);
                eagle.held = h;
                eagle.x = 400;
                eagle.y = 200;
                spawnVulture(402, 201);
            });
            await advance(page, 2);
            const r = await page.evaluate(() => ({ state: lambs[0].state, held: eagle.held }));
            expect(r.state).toBe('falling');
            expect(r.held).toBe(null);
        });

        test('losing the last life ends the game', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                lives = 1;
                eagle.x = 400;
                eagle.y = 200;
                spawnVulture(402, 201);
            });
            await advance(page, 2);
            expect(await page.evaluate(() => state)).toBe('over');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/over/i);
        });

        test('the best score is kept in localStorage', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                score = 4200;
                lives = 1;
                eagle.x = 400;
                eagle.y = 200;
                spawnVulture(402, 201);
            });
            await advance(page, 2);
            const best = await page.evaluate(() =>
                parseInt(localStorage.getItem('planet-defender-best') || '0', 10)
            );
            expect(best).toBe(4200);
            await expect(page.locator('#best')).toHaveText('4200');
        });

        test('an extra life is awarded every 10000 points', async ({ page }) => {
            await startEmpty(page);
            const after = await page.evaluate(() => {
                award(EXTRA_LIFE_EVERY);
                return lives;
            });
            expect(after).toBe(4);
            await expect(page.locator('#lives')).toHaveText('4');
        });
    });

    // -----------------------------------------------------------------------
    // Waves
    // -----------------------------------------------------------------------
    test.describe('camps', () => {
        test('clearing every kite finishes the camp and pays a bonus', async ({ page }) => {
            await page.evaluate(() => {
                startGame(1);
                spawnEnabled = false;
                thornsEnabled = false;
                birds.length = 0;
                score = 0;
            });
            await advance(page, 2);
            const r = await page.evaluate(() => ({ state, score, expected: CAMP_BONUS * camp * lambs.length }));
            expect(r.state).toBe('cleared');
            expect(r.score).toBe(r.expected);
            expect(r.score).toBeGreaterThan(0);
        });

        test('the next camp starts with more kites and another great wind', async ({ page }) => {
            await page.evaluate(() => {
                startGame(1);
                spawnEnabled = false;
                thornsEnabled = false;
                birds.length = 0;
            });
            await page.evaluate(() => { step(1 / 60); nextCamp(); });
            const r = await page.evaluate(() => ({
                state,
                camp,
                kites: birds.filter((e) => e.type === 'kite').length,
                winds: winds,
            }));
            expect(r.state).toBe('playing');
            expect(r.camp).toBe(2);
            expect(r.kites).toBe(6);
            expect(r.winds).toBe(4);
        });

        test('surviving lambs carry over to the next camp', async ({ page }) => {
            await page.evaluate(() => {
                startGame(1);
                spawnEnabled = false;
                thornsEnabled = false;
                birds.length = 0;
                lambs.length = 3;
            });
            await page.evaluate(() => { step(1 / 60); nextCamp(); });
            expect(await page.evaluate(() => lambs.length)).toBe(5); // and two strays come back
        });

        test('a destroyed land is restocked for the next camp', async ({ page }) => {
            await page.evaluate(() => {
                startGame(1);
                spawnEnabled = false;
                thornsEnabled = false;
                birds.length = 0;
                lambs.length = 0;
                scattered = true;
            });
            await page.evaluate(() => { step(1 / 60); nextCamp(); });
            const r = await page.evaluate(() => ({ n: lambs.length, destroyed: scattered }));
            expect(r.n).toBe(10);
            expect(r.destroyed).toBe(false);
        });

        test('the HUD camp counter updates', async ({ page }) => {
            await page.evaluate(() => {
                startGame(1);
                spawnEnabled = false;
                thornsEnabled = false;
                birds.length = 0;
            });
            await page.evaluate(() => { step(1 / 60); nextCamp(); });
            await expect(page.locator('#level')).toHaveText('2/12');
        });
    });

    // -----------------------------------------------------------------------
    // Pause and restart
    // -----------------------------------------------------------------------
    test.describe('pause and restart', () => {
        test('P pauses and resumes', async ({ page }) => {
            await startEmpty(page);
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('nothing moves while paused', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                eagle.vx = 200;
                pauseGame();
            });
            const x0 = await page.evaluate(() => eagle.x);
            await advance(page, 60);
            expect(await page.evaluate(() => eagle.x)).toBe(x0);
        });

        test('Space restarts after a game over', async ({ page }) => {
            await startEmpty(page);
            await page.evaluate(() => {
                score = 900;
                lives = 1;
                eagle.x = 400;
                eagle.y = 200;
                spawnVulture(402, 201);
            });
            await advance(page, 2);
            await page.waitForTimeout(SETTLE);
            await page.keyboard.press('Enter'); // signs the score
            await page.keyboard.press('Space');
            const r = await page.evaluate(() => ({ state, score, lives, camp, n: lambs.length }));
            expect(r.state).toBe('playing');
            expect(r.score).toBe(0);
            expect(r.lives).toBe(3);
            expect(r.camp).toBe(1);
            expect(r.n).toBe(10);
        });
    });

    // -----------------------------------------------------------------------
    // Scanner
    // -----------------------------------------------------------------------
    test.describe('map', () => {
        test('mapX maps the whole land across the canvas', async ({ page }) => {
            const r = await page.evaluate(() => ({
                left: mapX(0),
                right: mapX(WORLD_W - 1),
                w: viewW,
            }));
            expect(r.left).toBeGreaterThanOrEqual(0);
            expect(r.right).toBeLessThanOrEqual(r.w);
            expect(r.right - r.left).toBeGreaterThan(r.w * 0.8);
        });

        test('a full minute of play stays consistent and throws nothing', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            const summary = await page.evaluate(() => {
                startGame(1);
                for (let i = 0; i < 60 * 60; i++) {
                    step(1 / 60);
                    draw();
                }
                return {
                    state,
                    score,
                    camp,
                    lambs: lambs.map((h) => h.state),
                    birds: birds.map((e) => e.type),
                    offWorld: [...birds, ...lambs, ...gusts].filter(
                        (o) => o.x < 0 || o.x >= WORLD_W
                    ).length,
                };
            });
            expect(errors).toEqual([]);
            expect(summary.score).toBeGreaterThanOrEqual(0);
            expect(summary.camp).toBeGreaterThanOrEqual(1);
            expect(summary.offWorld).toBe(0);
            expect(
                summary.lambs.every((s) =>
                    ['ground', 'carried', 'falling', 'held'].includes(s)
                )
            ).toBe(true);
            expect(
                summary.birds.every((t) => ['kite', 'vulture', 'falcon'].includes(t))
            ).toBe(true);
            expect(['playing', 'dying', 'cleared', 'over']).toContain(summary.state);
        });

        test('the canvas is actually painted', async ({ page }) => {
            await startEmpty(page);
            await advance(page, 5);
            const painted = await page.evaluate(() => {
                draw();
                const d = ctx.getImageData(0, 0, viewW, VIEW_H).data;
                for (let i = 0; i < d.length; i += 4) {
                    if (d[i] || d[i + 1] || d[i + 2]) return true;
                }
                return false;
            });
            expect(painted).toBe(true);
        });
    });
});
