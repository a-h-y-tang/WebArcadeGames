const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Walls of Jericho', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Walls of Jericho', async ({ page }) => {
            await expect(page).toHaveTitle('Walls of Jericho');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts to press a key', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('Press');
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('lives start at 3', async ({ page }) => {
            await expect(page.locator('#lives')).toHaveText('3');
        });

        test('level starts at 1', async ({ page }) => {
            await expect(page.locator('#level')).toHaveText('1');
        });

        test('the field is a 500×500 square, whatever its size on screen', async ({ page }) => {
            expect(await page.evaluate(() => [WIDTH, HEIGHT])).toEqual([500, 500]);
            const box = await page.locator('#canvas').boundingBox();
            expect(Math.abs(box.width - box.height)).toBeLessThan(1);
        });

        test('state is idle before starting', async ({ page }) => {
            const s = await page.evaluate(() => state);
            expect(s).toBe('idle');
        });

        test('bricks are built as a full grid', async ({ page }) => {
            const info = await page.evaluate(() => ({
                total: bricks.length,
                alive: bricks.filter(b => b.alive).length,
                rows: BRICK_ROWS,
                cols: BRICK_COLS,
            }));
            expect(info.total).toBe(info.rows * info.cols);
            expect(info.alive).toBe(info.rows * info.cols);
        });

        test('paddle is centered horizontally', async ({ page }) => {
            const centered = await page.evaluate(
                () => Math.abs((paddle.x + PADDLE_W / 2) - WIDTH / 2) < 1
            );
            expect(centered).toBe(true);
        });

        test('ball rests above the paddle before launch', async ({ page }) => {
            const resting = await page.evaluate(() => ball.vy === 0 && ball.vx === 0);
            expect(resting).toBe(true);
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

        test('Space dismisses overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start button dismisses overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('state is running after start', async ({ page }) => {
            await page.keyboard.press('Space');
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('ball is launched (has upward velocity) after start', async ({ page }) => {
            await page.keyboard.press('Space');
            const vy = await page.evaluate(() => ball.vy);
            expect(vy).toBeLessThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // Paddle movement
    // -----------------------------------------------------------------------
    test.describe('paddle movement', () => {
        test('ArrowRight moves the paddle right', async ({ page }) => {
            await page.keyboard.press('Space');
            const startX = await page.evaluate(() => paddle.x);
            await page.keyboard.down('ArrowRight');
            await page.waitForTimeout(200);
            await page.keyboard.up('ArrowRight');
            const endX = await page.evaluate(() => paddle.x);
            expect(endX).toBeGreaterThan(startX);
        });

        test('ArrowLeft moves the paddle left', async ({ page }) => {
            await page.keyboard.press('Space');
            const startX = await page.evaluate(() => paddle.x);
            await page.keyboard.down('ArrowLeft');
            await page.waitForTimeout(200);
            await page.keyboard.up('ArrowLeft');
            const endX = await page.evaluate(() => paddle.x);
            expect(endX).toBeLessThan(startX);
        });

        test('paddle is clamped to the right edge', async ({ page }) => {
            await page.evaluate(() => movePaddleTo(WIDTH + 500));
            const ok = await page.evaluate(() => paddle.x + PADDLE_W <= WIDTH + 0.001);
            expect(ok).toBe(true);
            const atEdge = await page.evaluate(
                () => Math.abs(paddle.x - (WIDTH - PADDLE_W)) < 0.001
            );
            expect(atEdge).toBe(true);
        });

        test('paddle is clamped to the left edge', async ({ page }) => {
            await page.evaluate(() => movePaddleTo(-500));
            const x = await page.evaluate(() => paddle.x);
            expect(x).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Ball physics
    // -----------------------------------------------------------------------
    test.describe('ball physics', () => {
        test('ball position advances when running', async ({ page }) => {
            await page.keyboard.press('Space');
            const before = await page.evaluate(() => ({ x: ball.x, y: ball.y }));
            await page.evaluate(() => step(50));
            const after = await page.evaluate(() => ({ x: ball.x, y: ball.y }));
            expect(after.y).not.toBe(before.y);
        });

        test('ball reflects off the left wall', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                ball.x = BALL_R + 1;
                ball.y = HEIGHT / 2;
                ball.vx = -0.3;
                ball.vy = -0.3;
                step(20);
            });
            const vx = await page.evaluate(() => ball.vx);
            expect(vx).toBeGreaterThan(0);
        });

        test('ball reflects off the right wall', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                ball.x = WIDTH - BALL_R - 1;
                ball.y = HEIGHT / 2;
                ball.vx = 0.3;
                ball.vy = -0.3;
                step(20);
            });
            const vx = await page.evaluate(() => ball.vx);
            expect(vx).toBeLessThan(0);
        });

        test('ball reflects off the top wall', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                ball.x = WIDTH / 2;
                ball.y = BALL_R + 1;
                ball.vx = 0.1;
                ball.vy = -0.3;
                step(20);
            });
            const vy = await page.evaluate(() => ball.vy);
            expect(vy).toBeGreaterThan(0);
        });

        test('ball bounces up off the paddle', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                // Clear all bricks so the ball can't hit one on the way.
                bricks.forEach(b => (b.alive = false));
                paddle.x = WIDTH / 2 - PADDLE_W / 2;
                ball.x = WIDTH / 2;
                ball.y = paddle.y - BALL_R - 1;
                ball.vx = 0;
                ball.vy = 0.3; // moving down toward the paddle
                step(20);
            });
            const vy = await page.evaluate(() => ball.vy);
            expect(vy).toBeLessThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // Bricks
    // -----------------------------------------------------------------------
    test.describe('breaking bricks', () => {
        test('hitting a brick destroys it', async ({ page }) => {
            await page.keyboard.press('Space');
            const aliveBefore = await page.evaluate(() => bricks.filter(b => b.alive).length);
            await page.evaluate(() => {
                const b = bricks.find(br => br.alive);
                ball.x = b.x + b.w / 2;
                ball.y = b.y + b.h / 2;
                ball.vx = 0;
                ball.vy = -0.3;
                step(1);
            });
            const aliveAfter = await page.evaluate(() => bricks.filter(b => b.alive).length);
            expect(aliveAfter).toBe(aliveBefore - 1);
        });

        test('score increases when a brick is destroyed', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                const b = bricks.find(br => br.alive);
                ball.x = b.x + b.w / 2;
                ball.y = b.y + b.h / 2;
                ball.vx = 0;
                ball.vy = -0.3;
                step(1);
            });
            const score = parseInt(await page.locator('#score').textContent());
            expect(score).toBeGreaterThan(0);
        });

        test('ball reflects after hitting a brick', async ({ page }) => {
            await page.keyboard.press('Space');
            const vy = await page.evaluate(() => {
                const b = bricks.find(br => br.alive);
                ball.x = b.x + b.w / 2;
                ball.y = b.y + b.h / 2;
                ball.vx = 0;
                ball.vy = -0.3; // heading up into the brick
                step(1);
                return ball.vy;
            });
            expect(vy).toBeGreaterThan(0); // now heading back down
        });

        test('clearing all bricks advances to the next level', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                bricks.forEach(b => (b.alive = false));
                // knock out the very last brick via a hit to trigger the check
                bricks[0].alive = true;
                const b = bricks[0];
                ball.x = b.x + b.w / 2;
                ball.y = b.y + b.h / 2;
                ball.vx = 0;
                ball.vy = -0.3;
                step(1);
            });
            await expect(page.locator('#level')).toHaveText('2');
            const [alive, drawn] = await page.evaluate(() => [
                bricks.filter(b => b.alive).length,
                CIRCUITS[1].map.join('').replace(/\./g, '').length,
            ]);
            expect(alive).toBe(drawn);
        });
    });

    // -----------------------------------------------------------------------
    // Lives
    // -----------------------------------------------------------------------
    test.describe('lives', () => {
        test('ball falling below the paddle costs a life', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                ball.x = WIDTH / 2;
                ball.y = HEIGHT + 50; // already below the field
                ball.vx = 0.1;
                ball.vy = 0.3;
                step(1);
            });
            await expect(page.locator('#lives')).toHaveText('2');
        });

        test('ball is re-served on the paddle after losing a life', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                ball.x = WIDTH / 2;
                ball.y = HEIGHT + 50;
                ball.vx = 0.1;
                ball.vy = 0.3;
                step(1);
            });
            const onPaddle = await page.evaluate(() => ball.y < HEIGHT && ball.vy < 0);
            expect(onPaddle).toBe(true);
        });

        test('losing the last life ends the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                lives = 1;
                ball.x = WIDTH / 2;
                ball.y = HEIGHT + 50;
                ball.vx = 0;
                ball.vy = 0.3;
                step(1);
            });
            const s = await page.evaluate(() => state);
            expect(s).toBe('over');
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

        test('ball does not move while paused', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            const before = await page.evaluate(() => ({ x: ball.x, y: ball.y }));
            await page.evaluate(() => step(100));
            const after = await page.evaluate(() => ({ x: ball.x, y: ball.y }));
            expect(after).toEqual(before);
        });
    });

    // -----------------------------------------------------------------------
    // Game over
    // -----------------------------------------------------------------------
    test.describe('game over', () => {
        test('game over overlay is shown', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
        });

        test('game over score shows points', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay-score')).toContainText('pts');
        });

        test('Play Again button is shown after game over', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('restarting resets score and lives', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                score = 42;
                lives = 1;
                endGame();
            });
            await page.keyboard.press('Space');
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#lives')).toHaveText('3');
            await expect(page.locator('#level')).toHaveText('1');
        });

        test('best score updates on game over if higher', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                score = 55;
                endGame();
            });
            const best = parseInt(await page.locator('#best').textContent());
            expect(best).toBeGreaterThanOrEqual(55);
        });

        test('best score persists to localStorage', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                score = 77;
                endGame();
            });
            const stored = await page.evaluate(() => localStorage.getItem('breakout-best'));
            expect(parseInt(stored)).toBeGreaterThanOrEqual(77);
        });
    });

    // -----------------------------------------------------------------------
    // Thirteen circuits
    // -----------------------------------------------------------------------
    test.describe('circuits', () => {
        // Knock out everything but one plain stone, then hit that one.
        const clearCircuit = (page) => page.evaluate(() => {
            const stones = bricks.filter(b => b.alive && !b.house);
            stones.forEach(b => (b.alive = false));
            const b = stones[0];
            b.alive = true;
            b.hits = 1;
            b.gift = null;
            hold = 0;
            ball.x = b.x + b.w / 2;
            ball.y = b.y + b.h / 2;
            ball.vx = 0;
            ball.vy = -0.3;
            step(1);
        });

        test('six days once, and seven times on the seventh day', async ({ page }) => {
            const days = await page.evaluate(() => CIRCUITS.map((c, i) => dayLabel(i + 1)));
            expect(days).toHaveLength(13);
            expect(days[0]).toBe('Day 1');
            expect(days[5]).toBe('Day 6');
            expect(days[6]).toBe('Day 7, round 1');
            expect(days[12]).toBe('Day 7, round 7');
        });

        test('every circuit is well formed and no two are alike', async ({ page }) => {
            const all = await page.evaluate(() => CIRCUITS);
            expect(new Set(all.map(c => c.map.join('/'))).size).toBe(13);
            expect(new Set(all.map(c => c.name)).size).toBe(13);
            for (const c of all) {
                expect(c.ref).toMatch(/^(Joshua|Deuteronomy) \d+:\d+$/);
                expect(c.map.length).toBeLessThanOrEqual(9);
                for (const row of c.map) expect(row).toMatch(/^[.123wslR]{9}$/);
                expect(c.map.join('')).toMatch(/[123wsl]/);
                expect(c.map.join('').split('R').length).toBeLessThanOrEqual(2); // Rahab had one house
            }
        });

        test('the blast gets faster, but stays playable', async ({ page }) => {
            const v = await page.evaluate(() => CIRCUITS.map((c, i) => speedForLevel(i + 1)));
            for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThan(v[i - 1]);
            expect(v[12]).toBeLessThan(0.55);
        });

        test('the next circuit waits on the trumpet before it is served', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearCircuit(page);
            const r = await page.evaluate(() => {
                const y = ball.y;
                step(50);
                const held = ball.y === y;
                movePaddleTo(0);
                const follows = Math.abs(ball.x - (paddle.x + paddle.w / 2)) < 0.01;
                for (let i = 0; i < 60; i++) step(20);
                return { held, follows, gone: ball.y < y };
            });
            expect(r).toEqual({ held: true, follows: true, gone: true });
        });

        test('Space serves at once', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearCircuit(page);
            expect(await page.evaluate(() => hold)).toBeGreaterThan(0);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => hold)).toBe(0);
        });

        test('clearing the thirteenth wins', async ({ page }) => {
            await page.evaluate(() => startGame(13));
            await clearCircuit(page);
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toHaveText('The Wall Fell Flat');
            await expect(page.locator('#level')).toHaveText('13');
        });

        test('lives left over are worth points at the end', async ({ page }) => {
            await page.evaluate(() => { startGame(13); lives = 2; });
            await clearCircuit(page);
            expect(await page.evaluate(() => score)).toBeGreaterThanOrEqual(1000);
        });

        test('a circuit you have reached can be chosen, even after a reload', async ({ page }) => {
            await expect(page.locator('#picker')).toBeHidden();
            await page.keyboard.press('Space');
            await clearCircuit(page);
            await page.reload();
            await expect(page.locator('#picker')).toBeVisible();
            await expect(page.locator('#pick-name')).toContainText('Day 2');
            await expect(page.locator('#btn-next')).toBeDisabled();
            await expect(page.locator('#level')).toHaveText('2');
            await page.locator('#btn-prev').click();
            await expect(page.locator('#pick-name')).toContainText('Day 1');
            await expect(page.locator('#level')).toHaveText('1'); // the wall behind the menu is the one chosen
            await page.locator('#btn-next').click();
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2');
        });

        test('after a loss, Play Again starts from the same circuit', async ({ page }) => {
            await page.evaluate(() => { startGame(1); nextLevel(); nextLevel(); endGame(); });
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('3');
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('junk in saved progress is ignored', async ({ page }) => {
            for (const junk of ['banana', '-4', '999']) {
                await page.evaluate((j) => localStorage.setItem('jericho-reached', j), junk);
                await page.reload();
                const r = await page.evaluate(() => reached);
                expect(r).toBeGreaterThanOrEqual(1);
                expect(r).toBeLessThanOrEqual(13);
            }
        });
    });

    // -----------------------------------------------------------------------
    // Stones, Rahab's house, gifts and the shout
    // -----------------------------------------------------------------------
    test.describe('stones and gifts', () => {
        // One stone in the middle of an empty field, hit from below.
        const oneStone = (page, props) => page.evaluate((props) => {
            startGame(1);
            bricks = [
                { x: 200, y: 200, w: 48, h: 20, alive: true, hits: 1, maxHits: 1, points: 10, color: '#aaa', gift: null, house: false, ...props },
                { x: 24, y: 50, w: 48, h: 20, alive: true, hits: 1, maxHits: 1, points: 10, color: '#aaa', gift: null, house: false },
            ];
            window.hitIt = () => {
                ball.x = 224; ball.y = 229; ball.vx = 0; ball.vy = -0.3;
                step(20);
            };
        }, props);

        test('a squared stone takes two hits', async ({ page }) => {
            await oneStone(page, { hits: 2, maxHits: 2 });
            const r = await page.evaluate(() => {
                hitIt(); const a = bricks[0].alive, s = score, v = ball.vy;
                hitIt(); return [a, s, v > 0, bricks[0].alive, score > 0];
            });
            expect(r).toEqual([true, 0, true, false, true]);
        });

        test("Rahab's house never falls and is not needed to finish", async ({ page }) => {
            await oneStone(page, { house: true });
            const r = await page.evaluate(() => {
                for (let i = 0; i < 5; i++) hitIt();
                const stands = bricks[0].alive, down = ball.vy > 0;
                const b = bricks[1];
                ball.x = b.x + b.w / 2; ball.y = b.y + b.h + 9; ball.vx = 0; ball.vy = -0.3;
                step(20);
                return { stands, down, level };
            });
            expect(r).toEqual({ stands: true, down: true, level: 2 });
        });

        test('a gift falls from its stone and is caught on the trumpet', async ({ page }) => {
            const catchGift = async (gift) => {
                await oneStone(page, { gift });
                return page.evaluate(() => {
                    hitIt();
                    const fell = gifts.length;
                    movePaddleTo(224 - paddle.w / 2);
                    for (let i = 0; i < 400 && gifts.length; i++) {
                        ball.x = 400; ball.y = 300; ball.vx = 0; ball.vy = 0;
                        step(16);
                    }
                    return { fell, w: paddle.w, slow: slowMs > 0, lives, right: paddle.x + paddle.w <= WIDTH };
                });
            };
            expect(await catchGift('w')).toEqual({ fell: 1, w: 135, slow: false, lives: 3, right: true });
            expect(await catchGift('s')).toEqual({ fell: 1, w: 90, slow: true, lives: 3, right: true });
            expect(await catchGift('l')).toEqual({ fell: 1, w: 90, slow: false, lives: 4, right: true });
            await expect(page.locator('#lives')).toHaveText('4');
        });

        test('a missed gift is gone and costs nothing', async ({ page }) => {
            await oneStone(page, { gift: 'w' });
            const r = await page.evaluate(() => {
                hitIt();
                movePaddleTo(WIDTH);
                for (let i = 0; i < 400; i++) { ball.x = 60; ball.y = 300; ball.vx = 0; ball.vy = 0; step(16); }
                return [gifts.length, paddle.w, lives];
            });
            expect(r).toEqual([0, 90, 3]);
        });

        test('gifts wear off, and a lost life clears them', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame(1);
                applyGift('w'); applyGift('s');
                const on = [paddle.w, slowMs > 0];
                movePaddleTo(WIDTH);
                for (let i = 0; i < 1000; i++) { ball.x = 60; ball.y = 350; ball.vx = 0; ball.vy = 0; step(20); quietMs = 0; }
                const off = [paddle.w, slowMs];
                applyGift('w'); loseLife();
                return { on, off, after: paddle.w };
            });
            expect(r).toEqual({ on: [135, true], off: [90, 0], after: 90 });
        });

        test('Quiet March really slows the blast', async ({ page }) => {
            const [normal, slow] = await page.evaluate(() => {
                startGame(1); bricks.forEach(b => (b.alive = false));
                const run = () => { ball.x = 250; ball.y = 400; ball.vx = 0; ball.vy = -0.3; step(100); return 400 - ball.y; };
                const a = run(); applyGift('s'); return [a, run()];
            });
            expect(slow).toBeLessThan(normal * 0.85);
            expect(slow).toBeGreaterThan(normal * 0.5);
        });

        test('when nothing falls for a while, the people shout and a stone falls', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame(1);
                const n = bricks.filter(b => b.alive).length;
                quietMs = SHOUT_MS - 1;
                ball.x = 250; ball.y = 350; ball.vx = 0; ball.vy = -0.3;
                step(5);
                return { fell: n - bricks.filter(b => b.alive).length, quietMs, score, tilted: Math.abs(ball.vx) > 0.05 };
            });
            expect(r).toEqual({ fell: 1, quietMs: 0, score: 0, tilted: true });
        });

        test('a shout can fell the last stone', async ({ page }) => {
            const l = await page.evaluate(() => {
                startGame(1);
                bricks.forEach((b, i) => (b.alive = i === 0));
                quietMs = SHOUT_MS - 1;
                ball.x = 250; ball.y = 350; ball.vx = 0; ball.vy = -0.3;
                step(5);
                return level;
            });
            expect(l).toBe(2);
        });
    });

    // -----------------------------------------------------------------------
    // Bugs found while polishing
    // -----------------------------------------------------------------------
    test.describe('regressions', () => {
        test('Space during play does not restart after clicking Start', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 120; });
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [score, state])).toEqual([120, 'running']);
        });

        test('a fast blast on a slow frame does not pass through the trumpet', async ({ page }) => {
            const vy = await page.evaluate(() => {
                startGame(1); bricks.forEach(b => (b.alive = false));
                movePaddleTo(205);
                ball.x = 250; ball.y = paddle.y - BALL_R - 1; ball.vx = 0; ball.vy = 0.8;
                step(50);
                return ball.vy;
            });
            expect(vy).toBeLessThan(0);
        });

        test('a blast on the seam between two stones turns back', async ({ page }) => {
            const vys = await page.evaluate(() => {
                const out = [];
                for (const off of [-3, 0, 3]) for (const dt of [8, 16, 30]) {
                    startGame(1);
                    const low = Math.max(...bricks.map(b => b.y));
                    const row = bricks.filter(b => b.y === low);
                    ball.x = row[4].x - 2 + off;
                    ball.y = low + 20 + BALL_R + 1;
                    ball.vx = 0; ball.vy = -0.3;
                    for (let t = 0; t < 90; t += dt) step(dt);
                    out.push(ball.vy > 0 && bricks.filter(b => !b.alive).length === 1);
                }
                return out;
            });
            expect(vys).toEqual(Array(9).fill(true));
        });

        test('the very tip of the trumpet still catches the blast', async ({ page }) => {
            const vy = await page.evaluate(() => {
                startGame(1); bricks.forEach(b => (b.alive = false));
                movePaddleTo(200);
                ball.x = 200 - 4; ball.y = paddle.y - BALL_R - 1; ball.vx = 0; ball.vy = 0.3;
                step(20);
                return ball.vy;
            });
            expect(vy).toBeLessThan(0);
        });

        test('a held arrow does not skip the Game Over screen', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.down('ArrowLeft');
            await page.evaluate(() => endGame());
            await page.keyboard.down('ArrowLeft'); // auto-repeat
            await page.keyboard.up('ArrowLeft');
            await page.keyboard.press('ArrowRight'); // still steering
            expect(await page.evaluate(() => state)).toBe('over');
            await page.waitForTimeout(700);
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the trumpet stops when Shift changes the letter', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame(1);
                const k = (t, key) => document.body.dispatchEvent(new KeyboardEvent(t, { key, bubbles: true }));
                k('keydown', 'd'); k('keyup', 'D');
                const x = paddle.x;
                updatePaddleFromKeys(100);
                return paddle.x - x;
            });
            expect(moved).toBe(0);
        });

        test('losing the window pauses and lets go of the keys', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.down('ArrowRight');
            await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            expect(await page.evaluate(() => state)).toBe('paused');
            const moved = await page.evaluate(() => {
                resumeGame();
                const x = paddle.x; updatePaddleFromKeys(100); return paddle.x - x;
            });
            expect(moved).toBe(0);
        });

        test('holding P does not flicker, and Space resumes', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.down('p');
            await page.keyboard.down('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            await page.keyboard.up('p');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the trumpet follows the mouse beyond the edge of the field', async ({ page }) => {
            await page.keyboard.press('Space');
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width / 2, box.y + 200);
            await page.mouse.move(box.x + box.width + 40, box.y + 200);
            expect(await page.evaluate(() => paddle.x)).toBe(410);
        });

        test('the best score is kept if the page is closed mid-game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => addScore(90));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('90');
        });

        test('plays when browser storage is blocked', async ({ page }) => {
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.reload();
            await page.keyboard.press('Space');
            await page.evaluate(() => { addScore(10); endGame(); });
            await expect(page.locator('#best')).toHaveText('10');
            expect(errors).toEqual([]);
        });
    });

    // -----------------------------------------------------------------------
    // Every circuit can be finished
    // -----------------------------------------------------------------------
    test('a steady player can clear all thirteen circuits', async ({ page }) => {
        test.setTimeout(60_000);
        const r = await page.evaluate(() => {
            const out = [];
            for (let n = 1; n <= 13; n++) {
                startGame(n);
                state = 'running';
                let t = 0, aim = 0;
                while (level === n && state === 'running' && t < 600_000) {
                    aim = Math.sin(t / 1700) * 0.8; // catch it off-centre, a different way each time
                    if (ball.vy > 0) movePaddleTo(ball.x - paddle.w / 2 - aim * paddle.w / 2);
                    step(16);
                    t += 16;
                }
                out.push({ n, done: level > n || state === 'won', lives });
            }
            state = 'paused';
            return out;
        });
        for (const c of r) {
            expect(c.done, `circuit ${c.n}`).toBe(true);
            expect(c.lives, `circuit ${c.n}`).toBeGreaterThanOrEqual(3);
        }
    });

    // -----------------------------------------------------------------------
    // Any size of window
    // -----------------------------------------------------------------------
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [768, 1024], [360, 640]]) {
        test(`fits a ${w}×${h} window without scrolling`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(150);
            const r = await page.evaluate(() => {
                const c = canvas.getBoundingClientRect();
                const d = document.documentElement;
                return { c: [c.left, c.top, innerWidth - c.right, innerHeight - c.bottom], size: c.width, sw: d.scrollWidth, sh: d.scrollHeight };
            });
            for (const gap of r.c) expect(gap).toBeGreaterThanOrEqual(0);
            expect(r.sw).toBeLessThanOrEqual(w);
            expect(r.sh).toBeLessThanOrEqual(h);
            expect(r.size).toBeGreaterThan(Math.min(w, h) * 0.65);
            // Even long scores stay on one line.
            const hud = await page.evaluate(() => {
                scoreEl.textContent = bestEl.textContent = '88888';
                levelEl.textContent = '13';
                return new Set([...document.querySelectorAll('#hud > span')].map(s => s.offsetTop)).size;
            });
            expect(hud).toBe(1);
        });
    }
});
