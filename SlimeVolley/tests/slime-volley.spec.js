const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Slime Volley', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Slime Volley', async ({ page }) => {
            await expect(page).toHaveTitle('Slime Volley');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts the player to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText(/space|start/i);
        });

        test('both scores start at 0', async ({ page }) => {
            await expect(page.locator('#score-p1')).toHaveText('0');
            await expect(page.locator('#score-p2')).toHaveText('0');
        });

        test('rally and best rally start at 0', async ({ page }) => {
            await expect(page.locator('#rally')).toHaveText('0');
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('the world is 600x400 and the canvas keeps that shape', async ({ page }) => {
            const r = await page.evaluate(() => {
                const b = canvas.getBoundingClientRect();
                return { w: CANVAS_W, h: CANVAS_H, ratio: b.width / b.height };
            });
            expect([r.w, r.h]).toEqual([600, 400]);
            expect(r.ratio).toBeCloseTo(1.5, 1);
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('stepping while idle does nothing', async ({ page }) => {
            const moved = await page.evaluate(() => {
                const before = { x: ball.x, y: ball.y };
                for (let i = 0; i < 30; i++) step(0.016);
                return ball.x !== before.x || ball.y !== before.y;
            });
            expect(moved).toBe(false);
        });

        test('best rally loads from localStorage', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('slime-volley-best', '42'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('42');
        });

        test('the net divides the court in half', async ({ page }) => {
            const geom = await page.evaluate(() => ({
                netX: NET_X, w: CANVAS_W, netTop: NET_TOP, ground: GROUND_Y,
            }));
            expect(geom.netX).toBe(geom.w / 2);
            expect(geom.netTop).toBeLessThan(geom.ground);
        });
    });

    // -----------------------------------------------------------------------
    // Starting a match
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

        test('a fresh match starts 0-0 with the player serving', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                return { scoreP1, scoreP2, server, rally };
            });
            expect(s.scoreP1).toBe(0);
            expect(s.scoreP2).toBe(0);
            expect(s.server).toBe('p1');
            expect(s.rally).toBe(0);
        });

        test('the slimes start on their own sides, on the ground', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                return { p1x: player.x, p2x: ai.x, p1y: player.y, p2y: ai.y, net: NET_X, ground: GROUND_Y };
            });
            expect(s.p1x).toBeLessThan(s.net);
            expect(s.p2x).toBeGreaterThan(s.net);
            expect(s.p1y).toBe(s.ground);
            expect(s.p2y).toBe(s.ground);
        });

        test('the serve puts the ball above the serving side, in the air', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                return { x: ball.x, y: ball.y, net: NET_X, ground: GROUND_Y };
            });
            expect(s.x).toBeLessThan(s.net);
            expect(s.y).toBeLessThan(s.ground - 100);
        });
    });

    // -----------------------------------------------------------------------
    // Player movement
    // -----------------------------------------------------------------------
    test.describe('player movement', () => {
        test('moving left decreases the slime x', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                player.x = 150;
                const before = player.x;
                movePlayer(-1);
                for (let i = 0; i < 10; i++) step(0.016);
                return { before, after: player.x };
            });
            expect(after).toBeLessThan(before);
        });

        test('moving right increases the slime x', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                player.x = 150;
                const before = player.x;
                movePlayer(1);
                for (let i = 0; i < 10; i++) step(0.016);
                return { before, after: player.x };
            });
            expect(after).toBeGreaterThan(before);
        });

        test('the player cannot walk off the left wall', async ({ page }) => {
            const x = await page.evaluate(() => {
                startGame();
                movePlayer(-1);
                for (let i = 0; i < 300; i++) step(0.016);
                return player.x;
            });
            expect(x).toBeGreaterThanOrEqual(0);
        });

        test('the player cannot cross the net', async ({ page }) => {
            const { x, limit } = await page.evaluate(() => {
                startGame();
                movePlayer(1);
                for (let i = 0; i < 300; i++) step(0.016);
                return { x: player.x, limit: NET_X - NET_W / 2 - SLIME_R };
            });
            expect(x).toBeLessThanOrEqual(limit + 0.001);
        });

        test('ArrowRight key moves the player right', async ({ page }) => {
            await page.evaluate(() => { startGame(); player.x = 150; });
            const before = await page.evaluate(() => player.x);
            await page.keyboard.down('ArrowRight');
            await page.evaluate(() => { for (let i = 0; i < 10; i++) step(0.016); });
            await page.keyboard.up('ArrowRight');
            const after = await page.evaluate(() => player.x);
            expect(after).toBeGreaterThan(before);
        });

        test('releasing the key stops the slime', async ({ page }) => {
            await page.evaluate(() => { startGame(); player.x = 150; });
            await page.keyboard.down('ArrowLeft');
            await page.evaluate(() => { for (let i = 0; i < 5; i++) step(0.016); });
            await page.keyboard.up('ArrowLeft');
            const moved = await page.evaluate(() => {
                const before = player.x;
                for (let i = 0; i < 10; i++) step(0.016);
                return player.x !== before;
            });
            expect(moved).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Jumping
    // -----------------------------------------------------------------------
    test.describe('jumping', () => {
        test('jumping lifts the slime off the ground', async ({ page }) => {
            const y = await page.evaluate(() => {
                startGame();
                jump();
                for (let i = 0; i < 6; i++) step(0.016);
                return player.y;
            });
            expect(y).toBeLessThan(400);
        });

        test('the slime falls back to the ground', async ({ page }) => {
            const { y, ground } = await page.evaluate(() => {
                startGame();
                jump();
                for (let i = 0; i < 200; i++) step(0.016);
                return { y: player.y, ground: GROUND_Y };
            });
            expect(y).toBe(ground);
        });

        test('the slime cannot double-jump in mid-air', async ({ page }) => {
            const same = await page.evaluate(() => {
                startGame();
                jump();
                for (let i = 0; i < 6; i++) step(0.016);
                const before = player.vy;
                jump();
                return player.vy === before;
            });
            expect(same).toBe(true);
        });

        test('ArrowUp jumps', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.press('ArrowUp');
            const y = await page.evaluate(() => {
                for (let i = 0; i < 6; i++) step(0.016);
                return player.y;
            });
            expect(y).toBeLessThan(400);
        });

        test('the slime never rises above the top of the canvas', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                jump();
                for (let i = 0; i < 200; i++) {
                    step(0.016);
                    if (player.y - SLIME_R < 0) return false;
                }
                return true;
            });
            expect(ok).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Ball physics
    // -----------------------------------------------------------------------
    test.describe('ball physics', () => {
        test('gravity pulls the ball downward', async ({ page }) => {
            const { before, after } = await page.evaluate(() => {
                startGame();
                setBall(150, 100, 0, 0);
                const before = ball.vy;
                for (let i = 0; i < 5; i++) step(0.016);
                return { before, after: ball.vy };
            });
            expect(after).toBeGreaterThan(before);
        });

        test('the ball bounces off the left wall', async ({ page }) => {
            const vx = await page.evaluate(() => {
                startGame();
                setBall(BALL_R + 2, 120, -300, 0);
                for (let i = 0; i < 10; i++) step(0.016);
                return ball.vx;
            });
            expect(vx).toBeGreaterThan(0);
        });

        test('the ball bounces off the right wall', async ({ page }) => {
            const vx = await page.evaluate(() => {
                startGame();
                setBall(CANVAS_W - BALL_R - 2, 120, 300, 0);
                for (let i = 0; i < 10; i++) step(0.016);
                return ball.vx;
            });
            expect(vx).toBeLessThan(0);
        });

        test('the ball bounces off the ceiling', async ({ page }) => {
            const vy = await page.evaluate(() => {
                startGame();
                setBall(150, BALL_R + 2, 0, -300);
                for (let i = 0; i < 6; i++) step(0.016);
                return ball.vy;
            });
            expect(vy).toBeGreaterThan(0);
        });

        test('the ball always stays inside the canvas', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                setBall(120, 60, 520, -260);
                for (let i = 0; i < 600; i++) {
                    step(0.016);
                    if (ball.x < 0 || ball.x > CANVAS_W || ball.y < 0) return false;
                }
                return true;
            });
            expect(ok).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // The net
    // -----------------------------------------------------------------------
    test.describe('the net', () => {
        test('a ball hitting the side of the net is turned back', async ({ page }) => {
            const vx = await page.evaluate(() => {
                startGame();
                setBall(NET_X - NET_W / 2 - BALL_R - 2, GROUND_Y - 30, 260, 0);
                for (let i = 0; i < 8; i++) step(0.016);
                return ball.vx;
            });
            expect(vx).toBeLessThan(0);
        });

        test('a ball cannot tunnel through the net', async ({ page }) => {
            const crossed = await page.evaluate(() => {
                startGame();
                setBall(120, NET_TOP + 20, 900, 0);
                for (let i = 0; i < 15; i++) {
                    step(0.016);
                    if (ball.x > NET_X + NET_W / 2) return true;
                }
                return false;
            });
            expect(crossed).toBe(false);
        });

        test('a ball dropping onto the top of the net bounces upward', async ({ page }) => {
            const vy = await page.evaluate(() => {
                startGame();
                setBall(NET_X, NET_TOP - BALL_R - 2, 0, 200);
                for (let i = 0; i < 8; i++) step(0.016);
                return ball.vy;
            });
            expect(vy).toBeLessThan(0);
        });

        test('a ball passing above the net crosses freely', async ({ page }) => {
            const x = await page.evaluate(() => {
                startGame();
                setBall(200, 40, 400, 0);
                for (let i = 0; i < 20; i++) step(0.016);
                return ball.x;
            });
            expect(x).toBeGreaterThan(300);
        });
    });

    // -----------------------------------------------------------------------
    // Hitting the ball
    // -----------------------------------------------------------------------
    test.describe('hitting the ball', () => {
        test('a ball landing on the player sends it back up', async ({ page }) => {
            const vy = await page.evaluate(() => {
                startGame();
                player.x = 150;
                setBall(150, GROUND_Y - SLIME_R - BALL_R - 2, 0, 200);
                for (let i = 0; i < 10; i++) step(0.016);
                return ball.vy;
            });
            expect(vy).toBeLessThan(0);
        });

        test('a hit increases the rally counter', async ({ page }) => {
            const rally = await page.evaluate(() => {
                startGame();
                player.x = 150;
                setBall(150, GROUND_Y - SLIME_R - BALL_R - 2, 0, 200);
                for (let i = 0; i < 10; i++) step(0.016);
                return rally;
            });
            expect(rally).toBe(1);
        });

        test('hitting the left flank of the slime pushes the ball left', async ({ page }) => {
            const vx = await page.evaluate(() => {
                startGame();
                player.x = 200;
                movePlayer(0);
                // Ball resting against the upper-left of the slime dome.
                const a = Math.PI * 0.78;
                const d = SLIME_R + BALL_R - 2;
                setBall(200 + Math.cos(a) * d, GROUND_Y - Math.sin(a) * d, 0, 60);
                for (let i = 0; i < 4; i++) step(0.016);
                return ball.vx;
            });
            expect(vx).toBeLessThan(0);
        });

        test('hitting the right flank of the slime pushes the ball right', async ({ page }) => {
            const vx = await page.evaluate(() => {
                startGame();
                player.x = 200;
                movePlayer(0);
                const a = Math.PI * 0.22;
                const d = SLIME_R + BALL_R - 2;
                setBall(200 + Math.cos(a) * d, GROUND_Y - Math.sin(a) * d, 0, 60);
                for (let i = 0; i < 4; i++) step(0.016);
                return ball.vx;
            });
            expect(vx).toBeGreaterThan(0);
        });

        test('the ball is never left overlapping the slime', async ({ page }) => {
            const gap = await page.evaluate(() => {
                startGame();
                player.x = 150;
                setBall(150, GROUND_Y - SLIME_R - BALL_R - 2, 0, 300);
                for (let i = 0; i < 10; i++) step(0.016);
                const dx = ball.x - player.x;
                const dy = ball.y - player.y;
                return Math.hypot(dx, dy) - (SLIME_R + BALL_R);
            });
            expect(gap).toBeGreaterThanOrEqual(-0.5);
        });

        test('the ball speed is capped after a hit', async ({ page }) => {
            const { speed, cap } = await page.evaluate(() => {
                startGame();
                player.x = 150;
                setBall(150, GROUND_Y - SLIME_R - BALL_R - 2, 0, 5000);
                for (let i = 0; i < 4; i++) step(0.016);
                return { speed: Math.hypot(ball.vx, ball.vy), cap: MAX_BALL_SPEED };
            });
            expect(speed).toBeLessThanOrEqual(cap + 1);
        });
    });

    // -----------------------------------------------------------------------
    // Scoring
    // -----------------------------------------------------------------------
    test.describe('scoring', () => {
        test('a ball landing on the player side scores for the opponent', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                player.x = 40;
                setBall(220, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
                return { scoreP1, scoreP2 };
            });
            expect(s.scoreP2).toBe(1);
            expect(s.scoreP1).toBe(0);
        });

        test('a ball landing on the opponent side scores for the player', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
                return { scoreP1, scoreP2 };
            });
            expect(s.scoreP1).toBe(1);
            expect(s.scoreP2).toBe(0);
        });

        test('the side that wins the point serves next', async ({ page }) => {
            const server = await page.evaluate(() => {
                startGame();
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
                return server;
            });
            expect(server).toBe('p1');
        });

        test('the ball is re-served above the winner side after a point', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                player.x = 40;
                setBall(220, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
                return { x: ball.x, y: ball.y, net: NET_X, ground: GROUND_Y };
            });
            expect(s.x).toBeGreaterThan(s.net);
            expect(s.y).toBeLessThan(s.ground - 100);
        });

        test('a point resets the rally counter', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame();
                player.x = 150;
                setBall(150, GROUND_Y - SLIME_R - BALL_R - 2, 0, 200);
                for (let i = 0; i < 10; i++) step(0.016);   // one hit
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);        // then a point
                for (let i = 0; i < 20; i++) step(0.016);
                return rally;
            });
            expect(r).toBe(0);
        });

        test('the scoreboard shows the current score', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
            });
            await expect(page.locator('#score-p1')).toHaveText('1');
            await expect(page.locator('#score-p2')).toHaveText('0');
        });
    });

    // -----------------------------------------------------------------------
    // Winning the match
    // -----------------------------------------------------------------------
    test.describe('match end', () => {
        test('reaching the winning score ends the match', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                scoreP1 = WIN_SCORE - 1;
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
                return { state, scoreP1 };
            });
            expect(s.scoreP1).toBe(await page.evaluate(() => WIN_SCORE));
            expect(s.state).toBe('over');
        });

        test('the overlay announces the winner', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                scoreP1 = WIN_SCORE - 1;
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
            });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/win|won/i);
            await expect(page.locator('#btn-start')).toHaveText('Next Rival');
        });

        test('the opponent can win too', async ({ page }) => {
            const title = await page.evaluate(() => {
                startGame();
                scoreP2 = WIN_SCORE - 1;
                player.x = 40;
                setBall(220, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
                return document.getElementById('overlay-title').textContent;
            });
            expect(title.toLowerCase()).toContain('lose');
        });

        test('the ball stops moving once the match is over', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                scoreP1 = WIN_SCORE - 1;
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
                const before = { x: ball.x, y: ball.y };
                for (let i = 0; i < 30; i++) step(0.016);
                return ball.x !== before.x || ball.y !== before.y;
            });
            expect(moved).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Best rally
    // -----------------------------------------------------------------------
    test.describe('best rally', () => {
        test('the best rally is recorded when a point ends', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                rally = 9;
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
            });
            await expect(page.locator('#best')).toHaveText('9');
        });

        test('the best rally persists to localStorage', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                rally = 12;
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
            });
            const stored = await page.evaluate(() => window.localStorage.getItem('slime-volley-best'));
            expect(parseInt(stored, 10)).toBe(12);
        });

        test('a shorter rally does not lower the best', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('slime-volley-best', '30'));
            await page.reload();
            await page.evaluate(() => {
                startGame();
                rally = 2;
                ai.x = 340;                                 // pull the rival off the drop zone
                setBall(560, GROUND_Y - 20, 0, 400);
                for (let i = 0; i < 20; i++) step(0.016);
            });
            await expect(page.locator('#best')).toHaveText('30');
        });
    });

    // -----------------------------------------------------------------------
    // Opponent AI
    // -----------------------------------------------------------------------
    test.describe('opponent AI', () => {
        test('the opponent chases a ball on its side', async ({ page }) => {
            const { before, after, ballX } = await page.evaluate(() => {
                startGame();
                ai.x = 560;
                setBall(340, 150, 0, 0);
                const before = ai.x;
                for (let i = 0; i < 20; i++) step(0.016);
                return { before, after: ai.x, ballX: ball.x };
            });
            expect(after).toBeLessThan(before);
            expect(Math.abs(after - ballX)).toBeLessThan(Math.abs(before - ballX));
        });

        test('the opponent stays on its own side of the net', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                setBall(60, 150, 0, 0);
                const limit = NET_X + NET_W / 2 + SLIME_R;
                for (let i = 0; i < 200; i++) {
                    step(0.016);
                    if (ai.x < limit - 0.001 || ai.x > CANVAS_W) return false;
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('the opponent returns a ball dropping onto it', async ({ page }) => {
            const vy = await page.evaluate(() => {
                startGame();
                ai.x = 450;
                setBall(450, GROUND_Y - SLIME_R - BALL_R - 2, 0, 200);
                for (let i = 0; i < 10; i++) step(0.016);
                return ball.vy;
            });
            expect(vy).toBeLessThan(0);
        });

        test('the opponent can keep a rally alive', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                // Fire the ball deep into the opponent court and let the AI cope.
                setBall(320, 120, 200, -100);
                for (let i = 0; i < 240; i++) step(0.016);
                return { rally, scoreP1, scoreP2 };
            });
            expect(s.rally + s.scoreP1 + s.scoreP2).toBeGreaterThan(0);
        });
    });

    // -----------------------------------------------------------------------
    // Pause & restart
    // -----------------------------------------------------------------------
    test.describe('pause and restart', () => {
        test('pausing freezes the ball', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                setBall(150, 120, 100, 0);
                togglePause();
                const before = { x: ball.x, y: ball.y };
                for (let i = 0; i < 10; i++) step(0.016);
                return ball.x !== before.x || ball.y !== before.y;
            });
            expect(moved).toBe(false);
        });

        test('P pauses and resumes', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('resuming lets the ball move again', async ({ page }) => {
            const moved = await page.evaluate(() => {
                startGame();
                setBall(150, 120, 100, 0);
                togglePause();
                togglePause();
                const before = ball.x;
                for (let i = 0; i < 10; i++) step(0.016);
                return ball.x > before;
            });
            expect(moved).toBe(true);
        });

        test('restarting after a match resets the score and state', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                scoreP1 = 5;
                scoreP2 = 3;
                rally = 7;
                endGame('p1');
                startGame();
                return { scoreP1, scoreP2, rally, state };
            });
            expect(s.scoreP1).toBe(0);
            expect(s.scoreP2).toBe(0);
            expect(s.rally).toBe(0);
            expect(s.state).toBe('running');
        });

        test('Space restarts after the match is over', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame('p1'); });
            await page.waitForTimeout(700);                 // past the result's grace period
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
        });
    });

    // -----------------------------------------------------------------------
    // The ladder of rivals
    // -----------------------------------------------------------------------
    test.describe('the ladder', () => {
        test('there are twelve rivals, each with a name and a court', async ({ page }) => {
            const rivals = await page.evaluate(() => RIVALS.map((r) => [r.name, r.court]));
            expect(rivals).toHaveLength(12);
            expect(new Set(rivals.map((r) => r[0])).size).toBe(12);
            expect(new Set(rivals.map((r) => r[1])).size).toBe(12);
        });

        test('rivals never get slower or less accurate up the ladder', async ({ page }) => {
            const r = await page.evaluate(() => RIVALS.map((x) => [x.speed, x.error]));
            for (let i = 1; i < r.length; i++) {
                expect(r[i][0]).toBeGreaterThanOrEqual(r[i - 1][0]);
                expect(r[i][1]).toBeLessThanOrEqual(r[i - 1][1]);
            }
        });

        test('a new player starts at the first rival with the rest locked', async ({ page }) => {
            await expect(page.locator('#round')).toHaveText('1/12');
            await expect(page.locator('#btn-prev')).toBeDisabled();
            await expect(page.locator('#btn-next')).toBeDisabled();
            const name = await page.evaluate(() => RIVALS[0].name);
            await expect(page.locator('#pick-name')).toContainText(name);
        });

        test('beating a rival unlocks and lines up the next one', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame('p1'); });
            expect(await page.evaluate(() => localStorage.getItem('slime-volley-unlocked'))).toBe('1');
            await page.locator('#btn-start').click();
            await expect(page.locator('#round')).toHaveText('2/12');
            expect(await page.evaluate(() => level)).toBe(1);
        });

        test('losing keeps you on the same rival and unlocks nothing', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame('p2'); });
            await expect(page.locator('#btn-start')).toHaveText('Try Again');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [level, unlocked])).toEqual([0, 0]);
        });

        test('progress survives a reload and beaten rivals can be replayed', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('slime-volley-unlocked', '4'));
            await page.reload();
            await expect(page.locator('#round')).toHaveText('5/12');
            await expect(page.locator('#btn-next')).toBeDisabled();
            await page.locator('#btn-prev').click();
            await expect(page.locator('#round')).toHaveText('4/12');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => level)).toBe(3);
        });

        test('replaying an early rival never loses later progress', async ({ page }) => {
            const u = await page.evaluate(() => {
                unlocked = 6;
                selectRival(1);
                startGame();
                endGame('p1');
                return unlocked;
            });
            expect(u).toBe(6);
        });

        test('nonsense in storage is ignored', async ({ page }) => {
            for (const bad of ['banana', '-3', '99']) {
                await page.evaluate((v) => localStorage.setItem('slime-volley-unlocked', v), bad);
                await page.reload();
                const l = await page.evaluate(() => level);
                expect(l).toBeGreaterThanOrEqual(0);
                expect(l).toBeLessThan(12);
            }
        });

        test('beating the last rival makes you champion', async ({ page }) => {
            await page.evaluate(() => {
                unlocked = 11;
                selectRival(11);
                startGame();
                endGame('p1');
            });
            await expect(page.locator('#overlay-title')).toContainText(/champion/i);
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [level, unlocked])).toEqual([0, 11]);
        });

        test('the picker is hidden while paused', async ({ page }) => {
            await page.evaluate(() => { startGame(); togglePause(); });
            await expect(page.locator('#picker')).toBeHidden();
        });

        test('wind pushes the ball on a windy court only', async ({ page }) => {
            const r = await page.evaluate(() => {
                const drift = (i) => {
                    unlocked = 11;
                    selectRival(i);
                    startGame();
                    setBall(150, 60, 0, 0);
                    for (let k = 0; k < 15; k++) step(0.016);
                    return ball.x - 150;
                };
                return { calm: drift(0), windy: drift(4), wind: RIVALS[4].wind };
            });
            expect(r.calm).toBe(0);
            expect(r.wind).not.toBe(0);
            expect(Math.sign(r.windy)).toBe(Math.sign(r.wind));
        });

        test('some courts raise the net, and the taller net is solid', async ({ page }) => {
            const r = await page.evaluate(() => {
                const i = RIVALS.findIndex((x) => x.net > NET_H);
                unlocked = 11;
                selectRival(i);
                startGame();
                setBall(NET_X - 30, GROUND_Y - RIVALS[i].net + 4, 300, 0);
                for (let k = 0; k < 8; k++) step(0.016);
                return { i, vx: ball.vx };
            });
            expect(r.i).toBeGreaterThan(0);
            expect(r.vx).toBeLessThan(0);
        });

        // One steady scripted player meets every rival; the top of the ladder
        // must concede fewer points to it than the bottom does.
        test('the ladder really gets harder', async ({ page }) => {
            test.setTimeout(60_000);
            const share = await page.evaluate(() => {
                const bot = { speed: MOVE_SPEED, error: 26, jump: 45 };
                const out = [];
                unlocked = 11;
                for (let i = 0; i < 12; i++) {
                    let mine = 0;
                    let all = 0;
                    for (let m = 0; m < 6; m++) {
                        selectRival(i);
                        startGame();
                        rngState = 1000 + m * 77;
                        const mind = newMind();
                        for (let k = 0; k < 60 * 240 && state === 'running'; k++) {
                            const d = think(player, -1, bot, mind);
                            movePlayer(d.dir);
                            if (d.jump) jump();
                            step(1 / 60);
                        }
                        mine += scoreP1;
                        all += scoreP1 + scoreP2;
                    }
                    out.push(mine / all);
                }
                return out;
            });
            const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
            const [a, b, c] = [avg(share.slice(0, 4)), avg(share.slice(4, 8)), avg(share.slice(8))];
            expect(a).toBeGreaterThan(b);
            expect(b).toBeGreaterThan(c);
            expect(share[0]).toBeGreaterThan(0.6);
            expect(share[11]).toBeGreaterThan(0.1);         // hard, but not a wall
        });
    });

    // -----------------------------------------------------------------------
    // Fitting the window
    // -----------------------------------------------------------------------
    test.describe('fitting the window', () => {
        for (const [w, h] of [[1280, 720], [1920, 1080], [800, 500], [1024, 420], [360, 640]]) {
            test(`the whole game is visible at ${w}x${h}`, async ({ page }) => {
                await page.setViewportSize({ width: w, height: h });
                await page.waitForTimeout(300);
                const r = await page.evaluate(() => {
                    const b = canvas.getBoundingClientRect();
                    return {
                        sw: document.documentElement.scrollWidth,
                        sh: document.documentElement.scrollHeight,
                        left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width,
                    };
                });
                expect(r.sw).toBeLessThanOrEqual(w);
                expect(r.sh).toBeLessThanOrEqual(h);
                expect(r.left).toBeGreaterThanOrEqual(0);
                expect(r.right).toBeLessThanOrEqual(w);
                expect(r.top).toBeGreaterThanOrEqual(0);
                expect(r.bottom).toBeLessThanOrEqual(h);
                expect(r.width).toBeGreaterThan(Math.min(w * 0.85, (h - 180) * 1.5, 900) - 1);
            });
        }

        test('the start overlay fits inside a small court', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 640 });
            await page.waitForTimeout(300);
            const ok = await page.evaluate(() => {
                const o = overlay.getBoundingClientRect();
                return [...overlay.querySelectorAll('h2, p, button')]
                    .map((e) => e.getBoundingClientRect())
                    .every((b) => !b.height || (b.top >= o.top - 1 && b.bottom <= o.bottom + 1));
            });
            expect(ok).toBe(true);
        });

        test('resizing mid-match does not disturb the match', async ({ page }) => {
            const before = await page.evaluate(() => {
                startGame();
                setBall(150, 100, 0, 0);
                togglePause();
                return [ball.x, ball.y, player.x];
            });
            await page.setViewportSize({ width: 500, height: 500 });
            await page.waitForTimeout(300);
            expect(await page.evaluate(() => [ball.x, ball.y, player.x])).toEqual(before);
        });
    });

    // -----------------------------------------------------------------------
    // Regressions
    // -----------------------------------------------------------------------
    test.describe('regressions', () => {
        test('one jumping hit counts once in the rally', async ({ page }) => {
            const most = await page.evaluate(() => {
                let worst = 0;
                for (let gap = 0; gap <= 60; gap += 5) {
                    startGame();
                    player.x = 150;
                    ai.x = 560;
                    setBall(150, GROUND_Y - SLIME_R - BALL_R - 5 - gap, 0, 0);
                    jump();
                    for (let i = 0; i < 12; i++) step(0.016);
                    worst = Math.max(worst, rally);
                }
                return worst;
            });
            expect(most).toBe(1);
        });

        test('holding Space through the last point does not skip the result', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.down('Space');
            await page.evaluate(() => endGame('p1'));
            await page.waitForTimeout(700);
            await page.keyboard.down('Space');              // auto-repeat
            expect(await page.evaluate(() => state)).toBe('over');
            await page.keyboard.up('Space');
        });

        test('a jump mashed right after the last point does not skip the result', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame('p2'); });
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('over');
        });

        test('letting go of A with Shift down still stops the slime', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.evaluate(() => {
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
                window.dispatchEvent(new KeyboardEvent('keyup', { key: 'A' }));
            });
            expect(await page.evaluate(() => player.dir)).toBe(0);
        });

        test('losing window focus lets go of the keys', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.down('ArrowLeft');
            await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            expect(await page.evaluate(() => player.dir)).toBe(0);
        });

        test('hiding the tab pauses the match', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('a direction held across a restart still counts', async ({ page }) => {
            await page.evaluate(() => startGame());
            await page.keyboard.down('ArrowRight');
            await page.evaluate(() => { endGame('p2'); startGame(); });
            expect(await page.evaluate(() => player.dir)).toBe(1);
        });

        test('a ball balanced on the net tape always falls to one side', async ({ page }) => {
            const settled = await page.evaluate(() => {
                startGame();
                setBall(NET_X, 100, 0, 0);
                for (let i = 0; i < 600; i++) {
                    step(0.016);
                    if (Math.abs(ball.x - NET_X) > 30) return true;
                }
                return false;
            });
            expect(settled).toBe(true);
        });

        // Every way of pinching the ball between a slime and the net or a wall.
        test('a slime cannot squeeze the ball through the net or a wall', async ({ page }) => {
            const bad = await page.evaluate(() => {
                const out = [];
                for (const [who, side] of [[player, 'left'], [ai, 'right']]) {
                    const flip = (x) => (side === 'left' ? x : CANVAS_W - x);
                    for (const edge of [NET_X - NET_W / 2, 0]) {
                        for (let up = 0; up <= 90; up += 6) {
                            for (let dy = 2; dy <= 40; dy += 2) {
                                for (const vy of [-JUMP_V, 0, 400]) {
                                    startGame();
                                    ai.x = 560;
                                    player.x = 40;
                                    who.x = flip(edge ? edge - SLIME_R : SLIME_R);
                                    who.y = GROUND_Y - up;
                                    who.vy = vy;
                                    const y = who.y - dy;
                                    if (y > GROUND_Y - BALL_R - 1) continue;
                                    setBall(flip(edge ? edge - BALL_R : BALL_R), y, 0, 100);
                                    substep(1 / 240);
                                    substep(1 / 240);
                                    const x = flip(ball.x);
                                    const through = edge ? x > NET_X && ball.y > netTop : x < 0;
                                    if (through) out.push([side, edge, up, dy, vy]);
                                }
                            }
                        }
                    }
                }
                return out;
            });
            expect(bad).toEqual([]);
        });

        test('choosing another rival clears the old result off the scoreboard', async ({ page }) => {
            await page.evaluate(() => { unlocked = 3; startGame(); scoreP1 = 2; scoreP2 = 6; endGame('p2'); selectRival(3); });
            await expect(page.locator('#score-p1')).toHaveText('0');
            await expect(page.locator('#score-p2')).toHaveText('0');
        });

        test('the game still loads when storage is blocked', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.addInitScript(() => {
                Storage.prototype.getItem = () => { throw new Error('blocked'); };
                Storage.prototype.setItem = () => { throw new Error('blocked'); };
            });
            await page.reload();
            await page.keyboard.press('Space');
            await page.evaluate(() => { rally = 5; endGame('p1'); });
            expect(await page.evaluate(() => state)).toBe('over');
            expect(errors).toEqual([]);
        });
    });
});
