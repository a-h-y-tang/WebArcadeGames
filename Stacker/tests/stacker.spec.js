const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Puts the game in a frozen, known state so `drop()` can be asserted exactly. */
async function freeze(page) {
    await page.locator('#btn-start').click();
    await page.evaluate(() => { state = 'paused'; });
}

test.describe('Stacker', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Stacker', async ({ page }) => {
            await expect(page).toHaveTitle('Stacker');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay explains how to drop', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('drop');
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('the world grid is 480 x 640 units', async ({ page }) => {
            const r = await page.evaluate(() => ({ w: WIDTH, h: HEIGHT }));
            expect(r).toEqual({ w: 480, h: 640 });
        });

        test('the tower starts with a single base block', async ({ page }) => {
            const n = await page.evaluate(() => tower.length);
            expect(n).toBe(1);
        });

        test('the base block is centred', async ({ page }) => {
            const r = await page.evaluate(() => ({ x: tower[0].x, w: tower[0].w, W: WIDTH }));
            expect(r.x + r.w / 2).toBeCloseTo(r.W / 2, 0);
        });

        test('nothing throws on load', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.reload();
            await page.waitForTimeout(200);
            expect(errors).toEqual([]);
        });
    });

    // -----------------------------------------------------------------------
    // Fitting the screen — the canvas is sized to the window, not fixed
    // -----------------------------------------------------------------------
    test.describe('fitting the screen', () => {
        test('the canvas keeps the 480:640 aspect ratio', async ({ page }) => {
            const r = await page.evaluate(() => ({ w: canvas.width, h: canvas.height }));
            expect(r.w / r.h).toBeCloseTo(480 / 640, 2);
        });

        test('the canvas fits inside a narrow window', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 760 });
            await page.waitForTimeout(400);
            const r = await page.evaluate(() => ({
                box: canvas.getBoundingClientRect().width,
                inner: window.innerWidth,
                scroll: document.documentElement.scrollWidth,
            }));
            expect(r.box).toBeLessThanOrEqual(r.inner);
            expect(r.scroll).toBeLessThanOrEqual(r.inner + 1);
        });

        test('the whole game fits a short window without scrolling', async ({ page }) => {
            await page.setViewportSize({ width: 900, height: 520 });
            await page.waitForTimeout(400);
            const r = await page.evaluate(() => ({
                scrollH: document.documentElement.scrollHeight,
                inner: window.innerHeight,
            }));
            expect(r.scrollH).toBeLessThanOrEqual(r.inner + 2);
        });

        test('the canvas grows again when the window grows', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 640 });
            await page.waitForTimeout(400);
            const small = await page.evaluate(() => canvas.width);
            await page.setViewportSize({ width: 1200, height: 1000 });
            await page.waitForTimeout(400);
            const big = await page.evaluate(() => canvas.width);
            expect(big).toBeGreaterThan(small);
        });

        test('the canvas is never wider than the world grid', async ({ page }) => {
            await page.setViewportSize({ width: 1600, height: 1200 });
            await page.waitForTimeout(400);
            const w = await page.evaluate(() => canvas.width);
            expect(w).toBeLessThanOrEqual(480);
        });

        test('resizing never produces a zero-sized canvas', async ({ page }) => {
            await page.setViewportSize({ width: 320, height: 300 });
            await page.waitForTimeout(400);
            const r = await page.evaluate(() => ({ w: canvas.width, h: canvas.height }));
            expect(r.w).toBeGreaterThan(0);
            expect(r.h).toBeGreaterThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('Space dismisses the overlay', async ({ page }) => {
            await page.keyboard.press(' ');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start button dismisses the overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('game state is running after start', async ({ page }) => {
            await page.keyboard.press(' ');
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('an active sliding block exists after start', async ({ page }) => {
            await page.locator('#btn-start').click();
            const ok = await page.evaluate(() => active != null && active.w > 0);
            expect(ok).toBe(true);
        });

        test('a new game starts on storey 1 with full lives', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => ({ stage, lives, LIVES }));
            expect(r.stage).toBe(0);
            expect(r.lives).toBe(r.LIVES);
        });
    });

    // -----------------------------------------------------------------------
    // The sliding block
    // -----------------------------------------------------------------------
    test.describe('sliding block', () => {
        test('the active block slides over time', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                active.x = 100; active.w = 200; active.vx = 150;
                const x0 = active.x;
                update(0.1);
                return { x0, x1: active.x };
            });
            expect(r.x1).not.toBe(r.x0);
        });

        test('the block bounces off the left wall', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                active.x = 1; active.w = 200; active.vx = -200;
                update(0.1);
                return { x: active.x, vx: active.vx };
            });
            expect(r.vx).toBeGreaterThan(0); // reversed to rightward
            expect(r.x).toBeGreaterThanOrEqual(0);
        });

        test('the block bounces off the right wall', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                active.w = 200; active.x = WIDTH - active.w - 1; active.vx = 300;
                update(0.1);
                return { x: active.x, vx: active.vx, W: WIDTH, w: active.w };
            });
            expect(r.vx).toBeLessThan(0); // reversed to leftward
            expect(r.x + r.w).toBeLessThanOrEqual(r.W + 0.001);
        });
    });

    // -----------------------------------------------------------------------
    // Dropping — the core trim logic
    // -----------------------------------------------------------------------
    test.describe('dropping', () => {
        test('a perfect drop keeps the full width', async ({ page }) => {
            await freeze(page);
            const w = await page.evaluate(() => {
                tower = [{ x: 140, w: 200 }];
                active = { x: 140, w: 200, vx: 100 }; // exactly aligned
                drop();
                return tower[tower.length - 1].w;
            });
            expect(w).toBe(200);
        });

        test('a successful drop grows the tower and scores', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                tower = [{ x: 140, w: 200 }];
                active = { x: 140, w: 200, vx: 100 };
                score = 0;
                drop();
                return { n: tower.length, score };
            });
            expect(r.n).toBe(2);
            expect(r.score).toBe(1);
        });

        test('a partial drop trims the block to the overlap width', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                tower = [{ x: 140, w: 200 }];      // spans 140..340
                active = { x: 170, w: 200, vx: 0 }; // spans 170..370, overlap 170..340 = 170
                drop();
                const top = tower[tower.length - 1];
                return { x: top.x, w: top.w };
            });
            expect(r.w).toBe(170);
            expect(r.x).toBe(170);
        });

        test('the width never exceeds the base width', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                // a narrow top; a perfect drop should regrow but never beyond BASE_W
                tower = [{ x: 200, w: 80 }];
                active = { x: 200, w: 80, vx: 0 };
                drop();
                return { w: tower[tower.length - 1].w, BASE_W };
            });
            expect(r.w).toBeGreaterThan(80);       // regrew
            expect(r.w).toBeLessThanOrEqual(r.BASE_W);
        });

        test('successive imperfect drops shrink the tower', async ({ page }) => {
            await freeze(page);
            const w = await page.evaluate(() => {
                tower = [{ x: 140, w: 200 }];
                active = { x: 180, w: 200, vx: 0 }; // offset right
                drop();
                let top = tower[tower.length - 1];
                active = { x: top.x + 20, w: top.w, vx: 0 }; // offset again
                drop();
                return tower[tower.length - 1].w;
            });
            expect(w).toBeLessThan(200);
        });

        test('a trimmed block never pokes out past the block below', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                tower = [{ x: 140, w: 200 }];
                active = { x: 60, w: 200, vx: 0 };  // hangs off to the left
                drop();
                const below = tower[tower.length - 2];
                const top = tower[tower.length - 1];
                return { belowL: below.x, belowR: below.x + below.w, topL: top.x, topR: top.x + top.w };
            });
            expect(r.topL).toBeGreaterThanOrEqual(r.belowL - 0.001);
            expect(r.topR).toBeLessThanOrEqual(r.belowR + 0.001);
        });

        test('the score display updates in the DOM after a drop', async ({ page }) => {
            await freeze(page);
            await page.evaluate(() => {
                tower = [{ x: 140, w: 200 }];
                active = { x: 140, w: 200, vx: 100 };
                score = 0;
                drop();
            });
            await expect(page.locator('#score')).toHaveText('1');
        });

        test('perfect drops in a row build a streak', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                tower = [{ x: 140, w: 200 }];
                active = { x: 140, w: 200, vx: 0 };
                drop();
                const t = tower[tower.length - 1];
                active = { x: t.x, w: t.w, vx: 0 };
                drop();
                return streak;
            });
            expect(r).toBeGreaterThanOrEqual(2);
        });

        test('the perfect window is never narrower than one frame of travel', async ({ page }) => {
            // The block only ever exists at the positions the render loop leaves
            // it at. If it moves further in a frame than the perfect window is
            // wide, a perfect drop stops being skill and becomes luck.
            await freeze(page);
            const bad = await page.evaluate(() => {
                const out = [];
                for (let i = 0; i < STAGES.length; i++) {
                    stage = i;
                    stageBlocks = STAGES[i].blocks - 1; // the fastest block of the storey
                    spawnActive();
                    const perFrame = Math.abs(active.vx) / 60;  // one frame at 60fps
                    if (perfectTol() * 2 < perFrame) out.push(STAGES[i].name);
                }
                return out;
            });
            expect(bad).toEqual([]);
        });

        test('the perfect window never shrinks below the base tolerance', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                active.vx = 0;
                return { tol: perfectTol(), PERFECT_TOL };
            });
            expect(r.tol).toBe(r.PERFECT_TOL);
        });

        test('an imperfect drop breaks the streak', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                tower = [{ x: 140, w: 200 }];
                active = { x: 140, w: 200, vx: 0 };
                drop();
                const t = tower[tower.length - 1];
                active = { x: t.x + 30, w: t.w, vx: 0 };
                drop();
                return streak;
            });
            expect(r).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Lives — a missed drop costs one, not the whole run
    // -----------------------------------------------------------------------
    test.describe('lives', () => {
        test('the game starts with three lives shown in the HUD', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => ({ lives, LIVES }));
            expect(r.LIVES).toBe(3);
            expect(r.lives).toBe(3);
            await expect(page.locator('#lives')).toContainText('3');
        });

        test('a non-overlapping drop costs a life but keeps the game running', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                lives = 3;
                tower = [{ x: 0, w: 100 }];          // spans 0..100
                active = { x: 380, w: 100, vx: 0 };  // spans 380..480, no overlap
                drop();
                return { lives, state, n: tower.length };
            });
            expect(r.lives).toBe(2);
            expect(r.state).not.toBe('over');
            expect(r.n).toBe(1); // the missed block is not added to the tower
        });

        test('a missed drop spawns a fresh block at the current top width', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                lives = 3;
                tower = [{ x: 0, w: 120 }];
                active = { x: 360, w: 120, vx: 0 };
                drop();
                return { activeW: active.w, topW: tower[tower.length - 1].w };
            });
            expect(r.activeW).toBe(r.topW);
        });

        test('a missed drop does not score', async ({ page }) => {
            await freeze(page);
            const s = await page.evaluate(() => {
                lives = 3; score = 5;
                tower = [{ x: 0, w: 100 }];
                active = { x: 380, w: 100, vx: 0 };
                drop();
                return score;
            });
            expect(s).toBe(5);
        });

        test('losing the last life ends the game', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                lives = 1;
                tower = [{ x: 0, w: 100 }];
                active = { x: 380, w: 100, vx: 0 };
                drop();
                return { lives, state };
            });
            expect(r.lives).toBe(0);
            expect(r.state).toBe('over');
        });

        test('the lives display updates in the DOM', async ({ page }) => {
            await freeze(page);
            await page.evaluate(() => {
                lives = 3;
                tower = [{ x: 0, w: 100 }];
                active = { x: 380, w: 100, vx: 0 };
                drop();
            });
            await expect(page.locator('#lives')).toContainText('2');
        });
    });

    // -----------------------------------------------------------------------
    // The twelve storeys
    // -----------------------------------------------------------------------
    test.describe('storeys', () => {
        test('there are twelve storeys', async ({ page }) => {
            const n = await page.evaluate(() => STAGES.length);
            expect(n).toBe(12);
        });

        test('every storey has a name, a block count and a speed', async ({ page }) => {
            const bad = await page.evaluate(() => STAGES
                .map((s, i) => ({ i, s }))
                .filter(({ s }) => !s.name || !(s.blocks > 0) || !(s.speed > 0))
                .map(({ i }) => i));
            expect(bad).toEqual([]);
        });

        test('storey names are all different', async ({ page }) => {
            const r = await page.evaluate(() => ({
                n: STAGES.length, unique: new Set(STAGES.map((s) => s.name)).size,
            }));
            expect(r.unique).toBe(r.n);
        });

        test('each storey slides at least as fast as the one before', async ({ page }) => {
            const bad = await page.evaluate(() => STAGES
                .map((s, i) => ({ i, s }))
                .filter(({ s, i }) => i > 0 && s.speed <= STAGES[i - 1].speed)
                .map(({ i }) => i));
            expect(bad).toEqual([]);
        });

        test('the HUD shows the storey number and name', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#stage')).toHaveText('1');
            const name = await page.evaluate(() => STAGES[0].name);
            await expect(page.locator('#stage-name')).toHaveText(name);
        });

        test('placing the storey\'s blocks advances to the next storey', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                const need = STAGES[stage].blocks;
                for (let i = 0; i < need; i++) {
                    const t = tower[tower.length - 1];
                    active = { x: t.x, w: t.w, vx: 0 }; // perfect every time
                    drop();
                }
                return { stage, stageBlocks };
            });
            expect(r.stage).toBe(1);
            expect(r.stageBlocks).toBe(0);
        });

        test('the storey name in the HUD changes when the storey does', async ({ page }) => {
            await freeze(page);
            await page.evaluate(() => {
                const need = STAGES[stage].blocks;
                for (let i = 0; i < need; i++) {
                    const t = tower[tower.length - 1];
                    active = { x: t.x, w: t.w, vx: 0 };
                    drop();
                }
            });
            const name = await page.evaluate(() => STAGES[1].name);
            await expect(page.locator('#stage-name')).toHaveText(name);
            await expect(page.locator('#stage')).toHaveText('2');
        });

        test('clearing a storey gives some width back', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                // Start narrow so the bonus has room to show.
                tower = [{ x: 200, w: 60 }];
                stage = 0; stageBlocks = STAGES[0].blocks - 1;
                active = { x: 200 + 25, w: 60, vx: 0 }; // imperfect, so no perfect-regrow
                const before = tower[tower.length - 1].w;
                drop();
                return { before, after: tower[tower.length - 1].w, stage };
            });
            expect(r.stage).toBe(1);
            expect(r.after).toBeGreaterThan(r.before - 25); // the bonus more than paid for the trim
        });

        test('a new block slides faster on a later storey', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                stage = 0; spawnActive();
                const v0 = Math.abs(active.vx);
                stage = 11; stageBlocks = 0; spawnActive();
                return { v0, v1: Math.abs(active.vx) };
            });
            expect(r.v1).toBeGreaterThan(r.v0);
        });

        test('the block slides faster as a storey goes on', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                stage = 0; stageBlocks = 0; spawnActive();
                const v0 = Math.abs(active.vx);
                stageBlocks = 3; spawnActive();
                return { v0, v1: Math.abs(active.vx) };
            });
            expect(r.v1).toBeGreaterThan(r.v0);
        });

        test('clearing the last storey wins the game', async ({ page }) => {
            await freeze(page);
            const r = await page.evaluate(() => {
                stage = STAGES.length - 1;
                stageBlocks = STAGES[stage].blocks - 1;
                const t = tower[tower.length - 1];
                active = { x: t.x, w: t.w, vx: 0 };
                drop();
                return state;
            });
            expect(r).toBe('won');
        });

        test('winning shows a win overlay, not Game Over', async ({ page }) => {
            await freeze(page);
            await page.evaluate(() => {
                stage = STAGES.length - 1;
                stageBlocks = STAGES[stage].blocks - 1;
                const t = tower[tower.length - 1];
                active = { x: t.x, w: t.w, vx: 0 };
                drop();
            });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/complete/i);
            await expect(page.locator('#overlay-title')).not.toContainText(/game over/i);
        });

        test('restarting after a win goes back to storey 1', async ({ page }) => {
            await freeze(page);
            await page.evaluate(() => {
                stage = STAGES.length - 1;
                stageBlocks = STAGES[stage].blocks - 1;
                const t = tower[tower.length - 1];
                active = { x: t.x, w: t.w, vx: 0 };
                drop();
            });
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => ({ stage, state, lives, LIVES }));
            expect(r.stage).toBe(0);
            expect(r.state).toBe('running');
            expect(r.lives).toBe(r.LIVES);
        });
    });

    // -----------------------------------------------------------------------
    // Game over & best score
    // -----------------------------------------------------------------------
    test.describe('game over', () => {
        test('game over shows the overlay with "Game Over"', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 3; endGame(); });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
        });

        test('best score rises to match a higher score on game over', async ({ page }) => {
            await page.locator('#btn-start').click();
            const b = await page.evaluate(() => { best = 0; score = 17; endGame(); return best; });
            expect(b).toBeGreaterThanOrEqual(17);
        });

        test('best score persists to localStorage', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { best = 0; score = 9; endGame(); });
            const stored = await page.evaluate(() => localStorage.getItem('stacker-best'));
            expect(parseInt(stored, 10)).toBeGreaterThanOrEqual(9);
        });

        test('ending twice does not lower or re-bank the best score', async ({ page }) => {
            await page.locator('#btn-start').click();
            const r = await page.evaluate(() => {
                best = 0; score = 12; endGame();
                score = 2; endGame();   // must be a no-op: already over
                return { best, stored: parseInt(localStorage.getItem('stacker-best'), 10) };
            });
            expect(r.best).toBe(12);
            expect(r.stored).toBe(12);
        });

        test('Play Again button is shown after game over', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 2; endGame(); });
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('restarting resets the score, lives and tower', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => {
                tower = [{ x: 0, w: 50 }, { x: 0, w: 50 }, { x: 0, w: 50 }];
                score = 42; lives = 1; stage = 5; endGame();
            });
            await page.locator('#btn-start').click();
            await expect(page.locator('#score')).toHaveText('0');
            const r = await page.evaluate(() => ({ n: tower.length, lives, stage, LIVES }));
            expect(r.n).toBe(1);
            expect(r.lives).toBe(r.LIVES);
            expect(r.stage).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Pause / resume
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

        test('the block does not slide while paused', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            const before = await page.evaluate(() => active.x);
            await page.waitForTimeout(300);
            const after = await page.evaluate(() => active.x);
            expect(after).toBe(before);
        });

        test('P does nothing once the game is over', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 1; endGame(); });
            await page.keyboard.press('p');
            const s = await page.evaluate(() => state);
            expect(s).toBe('over');
        });

        test('resuming twice does not run two loops (the block keeps one speed)', async ({ page }) => {
            await page.locator('#btn-start').click();
            // Pause, then resume twice over — once by key, once by button.
            await page.keyboard.press('p');
            await page.evaluate(() => { resumeGame(); resumeGame(); resumeGame(); });
            const speed = await page.evaluate(async () => {
                active.x = 0; active.vx = Math.abs(active.vx);
                const x0 = active.x;
                const t0 = performance.now();
                await new Promise((r) => setTimeout(r, 300));
                return { moved: active.x - x0, ms: performance.now() - t0, vx: Math.abs(active.vx) };
            });
            // With one loop the block covers vx * seconds; two loops would double it.
            const expected = speed.vx * (speed.ms / 1000);
            expect(Math.abs(speed.moved)).toBeLessThan(expected * 1.6);
        });
    });

    // -----------------------------------------------------------------------
    // Input regressions
    // -----------------------------------------------------------------------
    test.describe('input', () => {
        test('Space after clicking Start does not restart the run', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { state = 'paused'; score = 7; state = 'running'; });
            await page.keyboard.press(' ');
            await page.waitForTimeout(80);
            const r = await page.evaluate(() => ({ score, state }));
            // The Space drops a block (score may rise) but must never reset the run.
            expect(r.score).toBeGreaterThanOrEqual(7);
            expect(r.state).not.toBe('idle');
        });

        test('clicking the canvas drops a block', async ({ page }) => {
            await page.locator('#btn-start').click();
            const before = await page.evaluate(() => tower.length);
            await page.locator('#canvas').click({ position: { x: 20, y: 20 } });
            const r = await page.evaluate(() => ({ n: tower.length, state, lives }));
            expect(r.n > before || r.lives < 3).toBe(true);
        });

        test('clicking the canvas while paused does not drop', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            const before = await page.evaluate(() => tower.length);
            await page.locator('#canvas').click({ position: { x: 20, y: 20 }, force: true });
            const after = await page.evaluate(() => tower.length);
            expect(after).toBe(before);
        });

        test('Enter and ArrowDown also drop', async ({ page }) => {
            for (const key of ['Enter', 'ArrowDown']) {
                await page.goto(GAME_URL);
                await page.locator('#btn-start').click();
                await page.evaluate(() => { state = 'paused'; });
                const r = await page.evaluate((k) => {
                    state = 'running';
                    tower = [{ x: 140, w: 200 }];
                    active = { x: 140, w: 200, vx: 0 };
                    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
                    return tower.length;
                }, key);
                expect(r, `${key} drops a block`).toBeGreaterThan(1);
            }
        });
    });
});
