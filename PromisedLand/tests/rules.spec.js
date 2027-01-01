// The rules of the field: walking, fencing, claiming, and what can go wrong.
const { test, expect } = require('@playwright/test');
const { open, startFrozen, isolate, step, place, walk, openOnly, clearLand, FRAME_CELLS } = require('./helpers');
const { botPlays } = require('./bot');

test.describe('Promised Land rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    // -----------------------------------------------------------------------
    // Starting a game
    // -----------------------------------------------------------------------
    test.describe('starting', () => {
        test('the border frame starts claimed and the middle open', async ({ page }) => {
            await startFrozen(page);
            const g = await page.evaluate(() => ({
                topLeft: isClaimed(0, 0),
                topMid: isClaimed(30, 0),
                bottomRight: isClaimed(GRID_W - 1, GRID_H - 1),
                inner: isClaimed(1, 1),
                middle: isClaimed(30, 30),
            }));
            expect(g.topLeft).toBe(true);
            expect(g.topMid).toBe(true);
            expect(g.bottomRight).toBe(true);
            expect(g.inner).toBe(false);
            expect(g.middle).toBe(false);
        });

        test('only the frame is claimed at the start', async ({ page }) => {
            await startFrozen(page);
            expect(await page.evaluate(() => claimedCells)).toBe(FRAME_CELLS);
        });

        test('the HUD reports the claimed percentage', async ({ page }) => {
            await startFrozen(page);
            await expect(page.locator('#claimed')).toHaveText('6%');
        });

        test('the marker starts on the boundary with no line drawn', async ({ page }) => {
            await startFrozen(page);
            const p = await page.evaluate(() => ({
                boundary: isBoundaryPoint(player.px, player.py),
                drawing,
                fence: fence.length,
                moving: player.moving,
            }));
            expect(p.boundary).toBe(true);
            expect(p.drawing).toBe(false);
            expect(p.fence).toBe(0);
            expect(p.moving).toBe(false);
        });

        test('the whirlwind starts in the open middle', async ({ page }) => {
            await startFrozen(page);
            const open = await page.evaluate(() => {
                const c1 = cellOf(whirlwind.p1);
                const c2 = cellOf(whirlwind.p2);
                return !isClaimed(c1.cx, c1.cy) && !isClaimed(c2.cx, c2.cy);
            });
            expect(open).toBe(true);
        });

        test('two foxes patrol at level 1', async ({ page }) => {
            await startFrozen(page);
            expect(await page.evaluate(() => foxes.length)).toBe(2);
        });

        test('every fox starts on a boundary point', async ({ page }) => {
            await startFrozen(page);
            const onBoundary = await page.evaluate(() =>
                foxes.every((s) => isBoundaryPoint(s.px, s.py))
            );
            expect(onBoundary).toBe(true);
        });

        test('later levels add more foxes, up to a cap', async ({ page }) => {
            await startFrozen(page);
            const counts = await page.evaluate(() => {
                const out = [];
                for (const lv of [1, 3, 9]) {
                    level = lv;
                    resetLevel();
                    out.push(foxes.length);
                }
                return out;
            });
            expect(counts[0]).toBe(2);
            expect(counts[1]).toBe(4);
            expect(counts[2]).toBe(5);
        });

        test('the game starts with three lives and no score', async ({ page }) => {
            await startFrozen(page);
            expect(await page.evaluate(() => lives)).toBe(3);
            expect(await page.evaluate(() => score)).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Grid geometry
    // -----------------------------------------------------------------------
    test.describe('grid geometry', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await isolate(page);
        });

        test('anything outside the grid counts as claimed', async ({ page }) => {
            const outside = await page.evaluate(
                () => isClaimed(-1, 5) && isClaimed(5, -1) && isClaimed(GRID_W, 5) && isClaimed(5, GRID_H)
            );
            expect(outside).toBe(true);
        });

        test('a point touching the frame is a boundary point', async ({ page }) => {
            expect(await page.evaluate(() => isBoundaryPoint(1, 1))).toBe(true);
            expect(await page.evaluate(() => isBoundaryPoint(30, 1))).toBe(true);
            expect(await page.evaluate(() => isBoundaryPoint(1, 30))).toBe(true);
        });

        test('a point out in the open is not a boundary point', async ({ page }) => {
            expect(await page.evaluate(() => isBoundaryPoint(30, 30))).toBe(false);
            expect(await page.evaluate(() => isBoundaryPoint(2, 2))).toBe(false);
        });

        test('the marker cannot step into solid claimed ground', async ({ page }) => {
            await place(page, 30, 1);
            expect(await page.evaluate(() => canMove(0, -1))).toBe(false);
        });

        test('the marker cannot step off the grid', async ({ page }) => {
            await place(page, 1, 1);
            expect(await page.evaluate(() => canMove(-1, 0))).toBe(false);
            expect(await page.evaluate(() => canMove(0, -1))).toBe(false);
        });

        test('the marker may walk the boundary and may head into the open', async ({ page }) => {
            await place(page, 30, 1);
            expect(await page.evaluate(() => canMove(1, 0))).toBe(true);
            expect(await page.evaluate(() => canMove(-1, 0))).toBe(true);
            expect(await page.evaluate(() => canMove(0, 1))).toBe(true);
        });

        test('a frame corner can be walked around but not drawn from', async ({ page }) => {
            await place(page, 1, 1);
            const m = await page.evaluate(() => ({
                right: canMove(1, 0),
                down: canMove(0, 1),
                drawsRight: startsLine(1, 0),
                drawsDown: startsLine(0, 1),
            }));
            expect(m.right).toBe(true);
            expect(m.down).toBe(true);
            expect(m.drawsRight).toBe(false);
            expect(m.drawsDown).toBe(false);
        });

        test('heading inward from the middle of a wall starts a line', async ({ page }) => {
            await place(page, 30, 1);
            expect(await page.evaluate(() => startsLine(0, 1))).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Walking the boundary
    // -----------------------------------------------------------------------
    test.describe('walking the boundary', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await isolate(page);
            await place(page, 30, 1);
        });

        test('a step along the wall moves the marker without drawing', async ({ page }) => {
            const ok = await walk(page, [[1, 0]]);
            expect(ok).toEqual([true]);
            const p = await page.evaluate(() => ({ px: player.px, py: player.py, drawing, fence: fence.length }));
            expect(p.px).toBe(31);
            expect(p.py).toBe(1);
            expect(p.drawing).toBe(false);
            expect(p.fence).toBe(0);
        });

        test('a step into the wall is rejected', async ({ page }) => {
            const ok = await walk(page, [[0, -1]]);
            expect(ok).toEqual([false]);
            expect(await page.evaluate(() => player.py)).toBe(1);
        });

        test('holding ArrowRight walks the marker right', async ({ page }) => {
            await page.keyboard.down('ArrowRight');
            await step(page, 16);
            await page.keyboard.up('ArrowRight');
            expect(await page.evaluate(() => player.px)).toBeGreaterThan(30);
            expect(await page.evaluate(() => player.py)).toBe(1);
        });

        test('holding ArrowLeft walks the marker left', async ({ page }) => {
            await page.keyboard.down('ArrowLeft');
            await step(page, 16);
            await page.keyboard.up('ArrowLeft');
            expect(await page.evaluate(() => player.px)).toBeLessThan(30);
        });

        test('D and A also move the marker', async ({ page }) => {
            await page.keyboard.down('KeyD');
            await step(page, 16);
            await page.keyboard.up('KeyD');
            await step(page, 10);
            const right = await page.evaluate(() => player.px);
            expect(right).toBeGreaterThan(30);
            await page.keyboard.down('KeyA');
            await step(page, 16);
            await page.keyboard.up('KeyA');
            await step(page, 10);
            expect(await page.evaluate(() => player.px)).toBeLessThan(right);
        });

        test('holding a blocked direction leaves the marker where it is', async ({ page }) => {
            await page.keyboard.down('ArrowUp');
            await step(page, 60);
            await page.keyboard.up('ArrowUp');
            const p = await page.evaluate(() => ({ px: player.px, py: player.py, moving: player.moving }));
            expect(p).toEqual({ px: 30, py: 1, moving: false });
        });

        test('releasing the key stops the marker on a lattice point', async ({ page }) => {
            await page.keyboard.down('ArrowRight');
            await step(page, 16);
            await page.keyboard.up('ArrowRight');
            await step(page, 30);
            const p = await page.evaluate(() => ({ t: player.t, moving: player.moving }));
            expect(p.moving).toBe(false);
            expect(p.t).toBe(0);
        });

        test('the marker turns the corner of the frame', async ({ page }) => {
            await place(page, 2, 1);
            await page.keyboard.down('ArrowLeft');
            await step(page, 20);
            await page.keyboard.up('ArrowLeft');
            await page.keyboard.down('ArrowDown');
            await step(page, 20);
            await page.keyboard.up('ArrowDown');
            const p = await page.evaluate(() => ({ px: player.px, py: player.py }));
            expect(p.px).toBe(1);
            expect(p.py).toBeGreaterThan(1);
        });
    });

    // -----------------------------------------------------------------------
    // Drawing a line
    // -----------------------------------------------------------------------
    test.describe('drawing', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await isolate(page);
            await place(page, 30, 1);
        });

        test('stepping into the open starts a line at the marker', async ({ page }) => {
            await walk(page, [[0, 1]]);
            const s = await page.evaluate(() => ({ drawing, fence: fence.slice() }));
            expect(s.drawing).toBe(true);
            expect(s.fence).toEqual([
                { x: 30, y: 1 },
                { x: 30, y: 2 },
            ]);
        });

        test('each step extends the line', async ({ page }) => {
            await walk(page, [[0, 1], [0, 1], [0, 1]]);
            expect(await page.evaluate(() => fence.length)).toBe(4);
            expect(await page.evaluate(() => player.py)).toBe(4);
        });

        test('a line can turn corners in the open', async ({ page }) => {
            const ok = await walk(page, [[0, 1], [0, 1], [1, 0], [1, 0], [0, 1]]);
            expect(ok).toEqual([true, true, true, true, true]);
            const last = await page.evaluate(() => fence[fence.length - 1]);
            expect(last).toEqual({ x: 32, y: 4 });
        });

        test('a line may not cross itself', async ({ page }) => {
            await walk(page, [[0, 1], [0, 1], [1, 0], [0, -1]]);
            // Back at y = 2 on x = 31; stepping left would land on (30, 2), already drawn.
            expect(await page.evaluate(() => canMove(-1, 0))).toBe(false);
        });

        test('a line may not double back on its own last step', async ({ page }) => {
            await walk(page, [[0, 1]]);
            expect(await page.evaluate(() => canMove(0, -1))).toBe(false);
        });

        test('drawing is slower than walking when Shift is held', async ({ page }) => {
            const speeds = await page.evaluate(() => [DRAW_SLOW, DRAW_FAST, BOUNDARY_SPEED]);
            expect(speeds[0]).toBeLessThan(speeds[1]);
            expect(speeds[1]).toBe(speeds[2]);
        });

        test('holding Shift while starting a line sets the double multiplier', async ({ page }) => {
            await page.keyboard.down('ShiftLeft');
            await page.keyboard.down('ArrowDown');
            await step(page, 20);
            await page.keyboard.up('ArrowDown');
            await page.keyboard.up('ShiftLeft');
            expect(await page.evaluate(() => drawing)).toBe(true);
            expect(await page.evaluate(() => drawMultiplier)).toBe(2);
        });

        test('a fast line keeps the single multiplier', async ({ page }) => {
            await walk(page, [[0, 1]]);
            expect(await page.evaluate(() => drawMultiplier)).toBe(1);
        });

        test('the marker keeps drawing while a direction is held', async ({ page }) => {
            await page.keyboard.down('ArrowDown');
            await step(page, 60);
            await page.keyboard.up('ArrowDown');
            const s = await page.evaluate(() => ({ drawing, py: player.py, fence: fence.length }));
            expect(s.drawing).toBe(true);
            expect(s.py).toBeGreaterThan(5);
            expect(s.fence).toBeGreaterThan(5);
        });
    });

    // -----------------------------------------------------------------------
    // Closing a loop and claiming
    // -----------------------------------------------------------------------
    test.describe('claiming', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await isolate(page);
        });

        // Down the x = 10 line, then left along y = 5 back to the left wall.
        // That seals cells x 1..9, y 1..4 — thirty-six of them.
        const CORNER_LOOP = [
            [0, 1], [0, 1], [0, 1], [0, 1],
            [-1, 0], [-1, 0], [-1, 0], [-1, 0], [-1, 0], [-1, 0], [-1, 0], [-1, 0], [-1, 0],
        ];

        test('touching owned ground again closes the line', async ({ page }) => {
            await place(page, 10, 1);
            await walk(page, CORNER_LOOP);
            const s = await page.evaluate(() => ({ drawing, fence: fence.length, px: player.px, py: player.py }));
            expect(s.drawing).toBe(false);
            expect(s.fence).toBe(0);
            expect(s.px).toBe(1);
            expect(s.py).toBe(5);
        });

        test('the enclosed cells become claimed', async ({ page }) => {
            await place(page, 10, 1);
            await walk(page, CORNER_LOOP);
            expect(await page.evaluate(() => claimedCells)).toBe(FRAME_CELLS + 36);
            const filled = await page.evaluate(() => {
                for (let x = 1; x <= 9; x++) {
                    for (let y = 1; y <= 4; y++) if (!isClaimed(x, y)) return false;
                }
                return true;
            });
            expect(filled).toBe(true);
        });

        test('cells outside the loop stay open', async ({ page }) => {
            await place(page, 10, 1);
            await walk(page, CORNER_LOOP);
            expect(await page.evaluate(() => isClaimed(10, 1))).toBe(false);
            expect(await page.evaluate(() => isClaimed(5, 5))).toBe(false);
            expect(await page.evaluate(() => isClaimed(30, 30))).toBe(false);
        });

        test('a fast claim scores ten a cell', async ({ page }) => {
            await place(page, 10, 1);
            await walk(page, CORNER_LOOP);
            expect(await page.evaluate(() => score)).toBe(360);
            await expect(page.locator('#score')).toHaveText('360');
        });

        test('a slow claim scores double', async ({ page }) => {
            await place(page, 10, 1);
            await page.evaluate(() => {
                steer.slow = true;
            });
            await walk(page, CORNER_LOOP);
            expect(await page.evaluate(() => score)).toBe(720);
        });

        test('the claimed percentage grows with the claim', async ({ page }) => {
            await place(page, 10, 1);
            await walk(page, CORNER_LOOP);
            const pct = await page.evaluate(() => claimedPercent());
            expect(pct).toBeCloseTo(((236 + 36) / 3600) * 100, 6);
            await expect(page.locator('#claimed')).toHaveText('7%');
        });

        test('the marker is left standing on the new boundary', async ({ page }) => {
            await place(page, 10, 1);
            await walk(page, CORNER_LOOP);
            const p = await page.evaluate(() => ({
                boundary: isBoundaryPoint(player.px, player.py),
                free: hasBorderEdge(player.px, player.py),
            }));
            expect(p.boundary).toBe(true);
            expect(p.free).toBe(true);
        });

        test('the side the whirlwind is on is never claimed', async ({ page }) => {
            // Open rectangle x 1..9, y 1..8; a line down x = 5 splits it in two.
            await openOnly(page, 1, 9, 1, 8);
            await page.evaluate(() => setWhirlwind(7.5 * CELL, 4.5 * CELL, 8.5 * CELL, 4.5 * CELL));
            await place(page, 5, 1);
            await walk(page, [[0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1]]);
            const g = await page.evaluate(() => ({
                left: isClaimed(2, 4),
                windSide: isClaimed(7, 4),
                gained: claimedCells,
            }));
            expect(g.left).toBe(true);
            expect(g.windSide).toBe(false);
            expect(g.gained).toBe(3600 - 40);
        });

        test('a line that fails to separate the field claims nothing', async ({ page }) => {
            // An open ring: a single line from the outer edge to the island in
            // the middle leaves one region, and the whirlwind is in it.
            await openOnly(page, 1, 9, 1, 9);
            await page.evaluate(() => {
                setClaimed(5, 5, true);
                recountClaimed();
                setWhirlwind(7.2 * CELL, 8.5 * CELL, 8.8 * CELL, 8.5 * CELL);
            });
            const before = await page.evaluate(() => claimedCells);
            await place(page, 5, 1);
            const ok = await walk(page, [[0, 1], [0, 1], [0, 1], [0, 1]]);
            expect(ok).toEqual([true, true, true, true]);
            expect(await page.evaluate(() => drawing)).toBe(false);
            expect(await page.evaluate(() => claimedCells)).toBe(before);
            expect(await page.evaluate(() => isClaimed(2, 2))).toBe(false);
            expect(await page.evaluate(() => isClaimed(8, 8))).toBe(false);
        });

        test('reaching the target clears the level', async ({ page }) => {
            await openOnly(page, 1, 9, 1, 8);
            await place(page, 5, 1);
            await walk(page, [[0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1]]);
            expect(await page.evaluate(() => claimedPercent())).toBeGreaterThanOrEqual(75);
            expect(await page.evaluate(() => state)).toBe('levelclear');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('clearing a level starts a fresh field at the next level', async ({ page }) => {
            await openOnly(page, 1, 9, 1, 8);
            await place(page, 5, 1);
            await walk(page, [[0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1]]);
            await page.evaluate(() => nextLevel());
            const g = await page.evaluate(() => ({ state, level, left: claimedCells - naturalCells, percent: claimedPercent(), foxes: foxes.length }));
            expect(g.state).toBe('running');
            expect(g.level).toBe(2);
            expect(g.left).toBeLessThanOrEqual(FRAME_CELLS);
            expect(g.percent).toBeLessThan(10);
            expect(g.foxes).toBe(3);
            await expect(page.locator('#level')).toHaveText('2/12');
        });
    });

    // -----------------------------------------------------------------------
    // The whirlwind
    // -----------------------------------------------------------------------
    test.describe('the whirlwind', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await page.evaluate(() => {
                foxes.length = 0;
            });
        });

        test('the whirlwind drifts around on its own', async ({ page }) => {
            const before = await page.evaluate(() => ({ x: whirlwind.p1.x, y: whirlwind.p1.y }));
            await step(page, 60);
            const after = await page.evaluate(() => ({ x: whirlwind.p1.x, y: whirlwind.p1.y }));
            expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(1);
        });

        test('the whirlwind never wanders onto claimed ground', async ({ page }) => {
            const stayedOpen = await page.evaluate(() => {
                for (let i = 0; i < 2400; i++) {
                    stepGame(DT);
                    for (const p of [whirlwind.p1, whirlwind.p2]) {
                        const c = cellOf(p);
                        if (isClaimed(c.cx, c.cy)) return false;
                    }
                }
                return true;
            });
            expect(stayedOpen).toBe(true);
        });

        test('the whirlwind keeps roughly its own length', async ({ page }) => {
            const worst = await page.evaluate(() => {
                let longest = 0;
                for (let i = 0; i < 600; i++) {
                    stepGame(DT);
                    longest = Math.max(longest, Math.hypot(whirlwind.p2.x - whirlwind.p1.x, whirlwind.p2.y - whirlwind.p1.y));
                }
                return longest;
            });
            const max = await page.evaluate(() => WIND_LEN);
            expect(worst).toBeGreaterThan(0);
            expect(worst).toBeLessThanOrEqual(max + 0.001);
        });

        test('the whirlwind gets faster on later levels', async ({ page }) => {
            const speeds = await page.evaluate(() => {
                const out = [];
                for (const lv of [1, 5]) {
                    level = lv;
                    out.push(whirlwindSpeed());
                }
                return out;
            });
            expect(speeds[1]).toBeGreaterThan(speeds[0]);
        });

        test('the whirlwind kills the marker when it crosses the line', async ({ page }) => {
            await place(page, 30, 1);
            await walk(page, [[0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1]]);
            await page.evaluate(() => setWhirlwind(28 * CELL, 4.5 * CELL, 32 * CELL, 4.5 * CELL));
            await step(page, 1);
            const g = await page.evaluate(() => ({ lives, drawing, fence: fence.length }));
            expect(g.lives).toBe(2);
            expect(g.drawing).toBe(false);
            expect(g.fence).toBe(0);
        });

        test('the whirlwind cannot touch the marker on the boundary', async ({ page }) => {
            await place(page, 30, 1);
            await page.evaluate(() => setWhirlwind(29.5 * CELL, 1.5 * CELL, 30.5 * CELL, 1.5 * CELL));
            await step(page, 2);
            expect(await page.evaluate(() => lives)).toBe(3);
        });
    });

    // -----------------------------------------------------------------------
    // foxes
    // -----------------------------------------------------------------------
    test.describe('foxes', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await page.evaluate(() => setWhirlwind(53.5 * CELL, 55.5 * CELL, 57.5 * CELL, 55.5 * CELL));
        });

        test('foxes travel along the boundary', async ({ page }) => {
            const before = await page.evaluate(() => foxes.map((s) => ({ px: s.px, py: s.py })));
            await step(page, 120);
            const after = await page.evaluate(() => foxes.map((s) => ({ px: s.px, py: s.py })));
            expect(after.some((s, i) => s.px !== before[i].px || s.py !== before[i].py)).toBe(true);
        });

        test('foxes stay on boundary points', async ({ page }) => {
            const onBoundary = await page.evaluate(() => {
                for (let i = 0; i < 1200; i++) {
                    stepGame(DT);
                    if (!foxes.every((s) => isBoundaryPoint(s.px, s.py))) return false;
                }
                return true;
            });
            expect(onBoundary).toBe(true);
        });

        test('foxes never stand on claimed-in ground', async ({ page }) => {
            const ok = await page.evaluate(() =>
                foxes.every((s) => hasBorderEdge(s.px, s.py))
            );
            expect(ok).toBe(true);
        });

        test('a fox kills the marker on contact', async ({ page }) => {
            await place(page, 30, 1);
            await page.evaluate(() => {
                foxes.length = 1;
                foxes[0] = makeFox(30, 1, 1, 0);
            });
            await step(page, 1);
            expect(await page.evaluate(() => lives)).toBe(2);
        });

        test('a stranded fox reappears away from the marker', async ({ page }) => {
            // Claiming can leave a fox with no legal edge under its feet. It
            // has to come back somewhere, and that somewhere must not be on
            // top of the marker.
            await openOnly(page, 40, 50, 40, 50);
            await place(page, 51, 51);
            await page.evaluate(() => {
                foxes.length = 1;
                foxes[0] = makeFox(5, 5, 1, 0);
            });
            expect(await page.evaluate(() => hasBorderEdge(foxes[0].px, foxes[0].py))).toBe(false);
            await step(page, 1);
            const s = await page.evaluate(() => ({
                free: hasBorderEdge(foxes[0].px, foxes[0].py),
                gap: Math.hypot(foxes[0].px - player.px, foxes[0].py - player.py),
                lives,
            }));
            expect(s.free).toBe(true);
            expect(s.gap).toBeGreaterThan(3);
            expect(s.lives).toBe(3);
        });

        test('a fox far away is harmless', async ({ page }) => {
            await place(page, 30, 1);
            await page.evaluate(() => {
                foxes.length = 1;
                foxes[0] = makeFox(1, 30, 0, 1);
            });
            await step(page, 1);
            expect(await page.evaluate(() => lives)).toBe(3);
        });
    });

    // -----------------------------------------------------------------------
    // The brushfire
    // -----------------------------------------------------------------------
    test.describe('the brushfire', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await isolate(page);
            await place(page, 30, 1);
        });

        test('the brushfire sleeps while nothing is being drawn', async ({ page }) => {
            await step(page, 120);
            expect(await page.evaluate(() => fire.active)).toBe(false);
        });

        test('stopping mid-line wakes the brushfire', async ({ page }) => {
            await walk(page, [[0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1]]);
            expect(await page.evaluate(() => fire.active)).toBe(false);
            await step(page, 60);
            expect(await page.evaluate(() => fire.active)).toBe(true);
        });

        test('the brushfire creeps along the line that was drawn', async ({ page }) => {
            await walk(page, new Array(12).fill([0, 1]));
            await step(page, 100);
            const f = await page.evaluate(() => ({ idx: fire.idx, active: fire.active, lives }));
            expect(f.active).toBe(true);
            expect(f.idx).toBeGreaterThan(0);
            expect(f.idx).toBeLessThan(11);
            expect(f.lives).toBe(3);
        });

        test('the brushfire holds still while the marker keeps moving', async ({ page }) => {
            await walk(page, new Array(12).fill([0, 1]));
            await step(page, 100);
            const parked = await page.evaluate(() => fire.idx);
            await page.keyboard.down('ArrowDown');
            await step(page, 60);
            await page.keyboard.up('ArrowDown');
            expect(await page.evaluate(() => fire.idx)).toBe(parked);
            expect(await page.evaluate(() => lives)).toBe(3);
        });

        test('the brushfire kills the marker if it catches up', async ({ page }) => {
            await walk(page, [[0, 1], [0, 1], [0, 1]]);
            await step(page, 240);
            const g = await page.evaluate(() => ({ lives, drawing, active: fire.active }));
            expect(g.lives).toBe(2);
            expect(g.drawing).toBe(false);
            expect(g.active).toBe(false);
        });

        test('closing a loop puts the brushfire out', async ({ page }) => {
            await place(page, 10, 1);
            await walk(page, [[0, 1], [0, 1]]);
            await step(page, 60);
            expect(await page.evaluate(() => fire.active)).toBe(true);
            await walk(page, [[0, 1], [0, 1], ...new Array(9).fill([-1, 0])]);
            const f = await page.evaluate(() => ({ active: fire.active, idx: fire.idx, drawing }));
            expect(f).toEqual({ active: false, idx: 0, drawing: false });
        });
    });

    // -----------------------------------------------------------------------
    // Lives, death and game over
    // -----------------------------------------------------------------------
    test.describe('lives and game over', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await isolate(page);
        });

        test('a death costs a life and throws the line away', async ({ page }) => {
            await place(page, 30, 1);
            await walk(page, [[0, 1], [0, 1]]);
            await page.evaluate(() => killPlayer());
            const g = await page.evaluate(() => ({ lives, drawing, fence: fence.length, state }));
            expect(g.lives).toBe(2);
            expect(g.drawing).toBe(false);
            expect(g.fence).toBe(0);
            expect(g.state).toBe('running');
            await expect(page.locator('#lives')).toHaveText('2');
        });

        test('a death puts the marker back on the boundary', async ({ page }) => {
            await place(page, 30, 1);
            await walk(page, [[0, 1], [0, 1], [0, 1]]);
            await page.evaluate(() => killPlayer());
            const p = await page.evaluate(() => ({
                boundary: isBoundaryPoint(player.px, player.py),
                free: hasBorderEdge(player.px, player.py),
                moving: player.moving,
            }));
            expect(p.boundary).toBe(true);
            expect(p.free).toBe(true);
            expect(p.moving).toBe(false);
        });

        test('a death keeps the ground already claimed', async ({ page }) => {
            await place(page, 10, 1);
            await walk(page, [
                [0, 1], [0, 1], [0, 1], [0, 1],
                ...new Array(9).fill([-1, 0]),
            ]);
            const held = await page.evaluate(() => claimedCells);
            await page.evaluate(() => killPlayer());
            expect(await page.evaluate(() => claimedCells)).toBe(held);
        });

        test('losing the last life ends the game', async ({ page }) => {
            await page.evaluate(() => {
                lives = 1;
                killPlayer();
            });
            expect(await page.evaluate(() => state)).toBe('gameover');
            expect(await page.evaluate(() => lives)).toBe(0);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/over/i);
        });

        test('the simulation stops once the game is over', async ({ page }) => {
            await page.evaluate(() => {
                lives = 1;
                killPlayer();
            });
            const before = await page.evaluate(() => ({ x: whirlwind.p1.x, y: whirlwind.p1.y }));
            await step(page, 120);
            const after = await page.evaluate(() => ({ x: whirlwind.p1.x, y: whirlwind.p1.y }));
            expect(after).toEqual(before);
        });
    });

    // -----------------------------------------------------------------------
    // Points for a slow fence
    // -----------------------------------------------------------------------
    test.describe('the slow fence', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await isolate(page);
            await place(page, 30, 1);
        });

        test('speeding up part of the way loses the double points', async ({ page }) => {
            const m = await page.evaluate(() => {
                steer.slow = true;
                press('down');
                for (let i = 0; i < 40; i++) stepGame(DT);
                const before = drawMultiplier;
                steer.slow = false;
                for (let i = 0; i < 40; i++) stepGame(DT);
                steer.slow = true;
                for (let i = 0; i < 40; i++) stepGame(DT);
                return [before, drawMultiplier];
            });
            expect(m).toEqual([2, 1]);
        });

        test('letting go of everything at once, part way along a cell, keeps them', async ({ page }) => {
            const m = await page.evaluate(() => {
                steer.slow = true;
                press('down');
                for (let i = 0; i < 20; i++) stepGame(DT);
                const between = player.moving;
                steer.slow = false;
                release('down');
                for (let i = 0; i < 20; i++) stepGame(DT);
                return [between, player.moving, drawMultiplier];
            });
            expect(m).toEqual([true, false, 2]);
        });
    });

    // -----------------------------------------------------------------------
    // Steering
    // -----------------------------------------------------------------------
    test.describe('steering', () => {
        test.beforeEach(async ({ page }) => {
            await startFrozen(page);
            await isolate(page);
            await place(page, 30, 1);
        });

        test('a tap shorter than one cell still turns the marker', async ({ page }) => {
            const p = await page.evaluate(() => {
                press('right');
                for (let i = 0; i < 10; i++) stepGame(DT);
                press('down'); release('down');
                for (let i = 0; i < 8; i++) stepGame(DT);
                return { drawing, y: player.py + player.diry };
            });
            expect(p).toEqual({ drawing: true, y: 2 });
        });

        test('a tap is used once, and a tap into a wall is forgotten', async ({ page }) => {
            const p = await page.evaluate(() => {
                press('up'); release('up');
                stepGame(DT);
                press('right'); release('right');
                for (let i = 0; i < 120; i++) stepGame(DT);
                return [player.px, player.py, player.moving];
            });
            expect(p).toEqual([31, 1, false]);
        });

        test('with two ways held, the newest that is open is taken', async ({ page }) => {
            await place(page, 4, 1);
            const p = await page.evaluate(() => {
                press('down'); release('down'); // forgotten: the marker is put back below
                setPlayerAt(4, 1);
                steerClear();
                press('left'); press('up');     // up is the edge of the field
                for (let i = 0; i < 12; i++) stepGame(DT);
                return [player.px, player.py, drawing];
            });
            expect(p[0]).toBeLessThan(4);
            expect(p.slice(1)).toEqual([1, false]);
        });
    });

    // -----------------------------------------------------------------------
    // The twelve lands
    // -----------------------------------------------------------------------
    test.describe('the twelve lands', () => {
        test('there are twelve, each with its own name, verse and shape', async ({ page }) => {
            const lands = await page.evaluate(() => LANDS.map((l) => ({ ...l, shape: JSON.stringify(l.ground.map((g) => g.rect)) })));
            expect(lands).toHaveLength(12);
            for (const key of ['name', 'ref', 'shape']) expect(new Set(lands.map((l) => l[key])).size, key).toBe(12);
            for (const l of lands) {
                expect(l.verse.length).toBeGreaterThan(20);
                expect(l.ref).toMatch(/^Joshua \d+:\d+$/);
            }
        });

        test('the first land is the whole open field', async ({ page }) => {
            await startFrozen(page, 1);
            expect(await page.evaluate(() => [naturalCells, claimedCells])).toEqual([0, FRAME_CELLS]);
        });

        test('each is one open piece with one edge all round, and nobody starts off it', async ({ page }) => {
            const bad = await page.evaluate(() => {
                autoRun = false;
                const out = [];
                const pieces = (is) => {
                    const seen = new Set();
                    let n = 0;
                    for (let i = 0; i < TOTAL_CELLS; i++) {
                        if (seen.has(i) || !is(i)) continue;
                        n++;
                        const queue = [i];
                        seen.add(i);
                        while (queue.length) {
                            const at = queue.pop();
                            const [x, y] = [at % GRID_W, Math.floor(at / GRID_W)];
                            for (const [dx, dy] of DIRS) {
                                const to = (y + dy) * GRID_W + x + dx;
                                if (inGrid(x + dx, y + dy) && is(to) && !seen.has(to)) { seen.add(to); queue.push(to); }
                            }
                        }
                    }
                    return n;
                };
                for (let n = 1; n <= LANDS.length; n++) {
                    startGame(n);
                    if (pieces((i) => claimed[i] === 0) !== 1) out.push(`${n}: open ground in pieces`);
                    if (pieces((i) => claimed[i] === 1) !== 1) out.push(`${n}: an island`);
                    if (!hasBorderEdge(player.px, player.py)) out.push(`${n}: marker`);
                    if (!foxes.every((f) => hasBorderEdge(f.px, f.py))) out.push(`${n}: fox`);
                    if (!foxes.every((f) => Math.hypot(f.px - player.px, f.py - player.py) > 18)) out.push(`${n}: fox too near`);
                    if (!endsOpen(whirlwind.x, whirlwind.y, whirlwind.angle, WIND_LEN)) out.push(`${n}: whirlwind`);
                }
                return out;
            });
            expect(bad).toEqual([]);
        });

        test('water and rock count neither for nor against the share you own', async ({ page }) => {
            const g = await page.evaluate(() => {
                autoRun = false;
                return LANDS.map((_, i) => { startGame(i + 1); return [naturalCells, claimedPercent()]; });
            });
            for (const [natural, percent] of g) {
                expect(percent).toBeLessThan(10);
                expect(natural).toBeLessThan(1100);
            }
            expect(g.slice(1).every(([natural]) => natural > 0)).toBe(true);
            await page.evaluate(() => { startGame(8); claimed.fill(1); recountClaimed(); });
            expect(await page.evaluate(() => claimedPercent())).toBe(100);
        });

        test('clearing a land opens the next, and clearing the last wins the game', async ({ page }) => {
            await startFrozen(page, 11);
            await clearLand(page);
            expect(await page.evaluate(() => [state, reached, won])).toEqual(['levelclear', 12, false]);
            await page.evaluate(() => nextLevel());
            await clearLand(page);
            expect(await page.evaluate(() => [state, reached, won])).toEqual(['gameover', 12, true]);
            await expect(page.locator('#overlay-title')).toContainText('land');
        });

        test('a land starts the same way each time, whatever was played before', async ({ page }) => {
            const [a, b] = await page.evaluate(() => {
                const look = () => { for (let i = 0; i < 200; i++) stepGame(DT); return [whirlwind.x, whirlwind.y, foxes.map((f) => f.px)]; };
                autoRun = false;
                startGame(4); const first = look();
                startGame(3); look(); nextLevel();
                return [first, look()];
            });
            expect(b).toEqual(a);
        });

        // A bot that fences plain oblongs well away from the whirlwind: see bot.js. It is
        // no great player, so it gets six tries.
        for (let n = 1; n <= 12; n++) {
            test(`land ${n} can be won with three lives`, async ({ page }) => {
                test.setTimeout(60_000);
                const tries = [];
                while (tries.length < 6 && !tries.some((t) => t.cleared)) tries.push(await page.evaluate(botPlays, [n, tries.length]));
                expect(tries.some((t) => t.cleared), JSON.stringify(tries)).toBe(true);
            });
        }
    });
});
