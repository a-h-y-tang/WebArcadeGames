const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Player 0 = You (human), player 1 = Computer.

test.describe("Jacob's Ladder", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test("page title is Jacob's Ladder", async ({ page }) => {
            await expect(page).toHaveTitle("Jacob's Ladder");
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('the canvas keeps the shape of the board', async ({ page }) => {
            const r = await page.evaluate(() => {
                const b = canvas.getBoundingClientRect();
                return { shown: b.width / b.height, world: WORLD_W / WORLD_H };
            });
            expect(r.shown).toBeCloseTo(r.world, 1);
        });

        test('both tokens start on square 0 with the human to move', async ({ page }) => {
            const s = await page.evaluate(() => ({
                positions: positions.slice(),
                currentPlayer, phase, winner,
            }));
            expect(s).toEqual({
                positions: [0, 0], currentPlayer: 0, phase: 'idle', winner: null,
            });
        });
    });

    // -----------------------------------------------------------------------
    // Board layout
    // -----------------------------------------------------------------------
    test.describe('board', () => {
        test('has the standard ladders and snakes', async ({ page }) => {
            const maps = await page.evaluate(() => ({
                ladders: LADDERS, snakes: SNAKES,
            }));
            expect(maps.ladders['1']).toBe(38);
            expect(maps.ladders['28']).toBe(84);
            expect(maps.ladders['80']).toBe(100);
            expect(maps.snakes['16']).toBe(6);
            expect(maps.snakes['98']).toBe(78);
            expect(Object.keys(maps.ladders).length).toBe(9);
            expect(Object.keys(maps.snakes).length).toBe(10);
        });

        test('ladders always go up and snakes always go down', async ({ page }) => {
            const ok = await page.evaluate(() => {
                for (const [k, v] of Object.entries(LADDERS)) if (v <= +k) return false;
                for (const [k, v] of Object.entries(SNAKES)) if (v >= +k) return false;
                return true;
            });
            expect(ok).toBe(true);
        });

        test('applyJump climbs ladders, slides snakes, leaves plain squares', async ({ page }) => {
            const r = await page.evaluate(() => ({
                ladderFoot: applyJump(1),   // ladder 1 -> 38
                snakeHead: applyJump(16),   // snake 16 -> 6
                plain: applyJump(5),        // nothing
                topLadder: applyJump(80),   // 80 -> 100
            }));
            expect(r).toEqual({ ladderFoot: 38, snakeHead: 6, plain: 5, topLadder: 100 });
        });
    });

    // -----------------------------------------------------------------------
    // Move computation (pure logic)
    // -----------------------------------------------------------------------
    test.describe('computeMove', () => {
        test('a plain move with no jump just advances', async ({ page }) => {
            // 5 + 1 = 6, square 6 is plain.
            expect(await page.evaluate(() => computeMove(5, 1))).toBe(6);
        });

        test('landing on a ladder foot climbs it', async ({ page }) => {
            // 0 + 1 = 1, ladder 1 -> 38.
            expect(await page.evaluate(() => computeMove(0, 1))).toBe(38);
        });

        test('landing on a snake head slides down', async ({ page }) => {
            // 10 + 6 = 16, snake 16 -> 6.
            expect(await page.evaluate(() => computeMove(10, 6))).toBe(6);
        });

        test('an exact roll to 100 wins the square', async ({ page }) => {
            expect(await page.evaluate(() => computeMove(97, 3))).toBe(100);
        });

        test('overshooting 100 does not move at all', async ({ page }) => {
            expect(await page.evaluate(() => computeMove(98, 5))).toBe(98);
        });

        test('square 100 has no jump', async ({ page }) => {
            expect(await page.evaluate(() => computeMove(99, 1))).toBe(100);
        });
    });

    // -----------------------------------------------------------------------
    // Dice
    // -----------------------------------------------------------------------
    test.describe('rollDie', () => {
        test('random rolls stay within 1..6', async ({ page }) => {
            const ok = await page.evaluate(() => {
                for (let i = 0; i < 300; i++) {
                    const r = rollDie();
                    if (r < 1 || r > 6 || r !== Math.floor(r)) return false;
                }
                return true;
            });
            expect(ok).toBe(true);
        });

        test('forcedRolls are consumed in order', async ({ page }) => {
            const rolls = await page.evaluate(() => {
                forcedRolls = [3, 6, 1];
                return [rollDie(), rollDie(), rollDie()];
            });
            expect(rolls).toEqual([3, 6, 1]);
        });
    });

    // -----------------------------------------------------------------------
    // Turn flow (deterministic via forcedRolls)
    // -----------------------------------------------------------------------
    test.describe('takeTurn', () => {
        test('a turn moves the current player and passes the turn', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                forcedRolls = [2]; // 0 + 2 = 2 (plain)
                takeTurn();
                return { positions: positions.slice(), currentPlayer };
            });
            expect(s).toEqual({ positions: [2, 0], currentPlayer: 1 });
        });

        test('consecutive turns alternate between the two players', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                forcedRolls = [2, 3]; // you -> 2, cpu -> 3
                takeTurn();
                takeTurn();
                return { positions: positions.slice(), currentPlayer };
            });
            expect(s).toEqual({ positions: [2, 3], currentPlayer: 0 });
        });

        test('a turn that overshoots 100 keeps the position', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                positions[0] = 98;
                forcedRolls = [4]; // 98 + 4 = 102 -> stay
                takeTurn();
                return { pos: positions[0], currentPlayer };
            });
            expect(s).toEqual({ pos: 98, currentPlayer: 1 });
        });

        test('landing exactly on 100 wins and ends the game', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                positions[0] = 97;
                forcedRolls = [3]; // -> 100
                takeTurn();
                return { pos: positions[0], winner, phase };
            });
            expect(s).toEqual({ pos: 100, winner: 0, phase: 'over' });
        });

        test('no moves are accepted once the game is over', async ({ page }) => {
            const s = await page.evaluate(() => {
                startGame();
                positions[1] = 97;
                currentPlayer = 1;
                forcedRolls = [3]; // cpu wins
                takeTurn();
                const afterWinner = winner;
                // Try to take another turn — should be ignored.
                forcedRolls = [4];
                takeTurn();
                return { winner: afterWinner, posYou: positions[0], phase };
            });
            expect(s).toEqual({ winner: 1, posYou: 0, phase: 'over' });
        });
    });

    // -----------------------------------------------------------------------
    // UI interaction
    // -----------------------------------------------------------------------
    test.describe('UI', () => {
        test('clicking Roll moves the human token and records the roll', async ({ page }) => {
            await page.evaluate(() => { startGame(); forcedRolls = [2, 2, 2, 2]; });
            await page.click('#btn-roll');
            const s = await page.evaluate(() => ({ pos: positions[0], lastRoll }));
            expect(s.pos).toBe(2);
            expect(s.lastRoll).toBe(2);
        });

        test('the winner is announced on the overlay', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                positions[0] = 94;
                forcedRolls = [6]; // 94 + 6 = 100 -> you win
                takeTurn();
            });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/win/i);
        });

        test('the win count persists across a reload', async ({ page }) => {
            await page.evaluate(() => {
                localStorage.setItem('snakes-and-ladders-wins', '4');
            });
            await page.reload();
            const best = await page.evaluate(() => document.getElementById('best').textContent);
            expect(best).toBe('4');
        });
    });

    // -----------------------------------------------------------------------
    // The twelve boards
    // -----------------------------------------------------------------------
    test.describe('boards', () => {
        test('there are twelve, each with its own name, reference and layout', async ({ page }) => {
            const s = await page.evaluate(() => STAGES);
            expect(s).toHaveLength(12);
            expect(new Set(s.map((x) => x.name)).size).toBe(12);
            expect(new Set(s.map((x) => JSON.stringify([x.ladders, x.snakes]))).size).toBe(12);
            for (const x of s) expect(x.ref).toMatch(/^Genesis \d+:\d+/);
        });

        test('every board is sound: no chains, no shared squares, always passable', async ({ page }) => {
            const s = await page.evaluate(() => STAGES);
            for (const { name, ladders, snakes, angels } of s) {
                const L = Object.entries(ladders).map(([a, b]) => [+a, b]);
                const S = Object.entries(snakes).map(([a, b]) => [+a, b]);
                for (const [a, b] of L) expect(b, name).toBeGreaterThan(a);
                for (const [a, b] of S) expect(b, name).toBeLessThan(a);
                const starts = [...L, ...S].map(([a]) => a);
                const ends = [...L, ...S].map(([, b]) => b);
                expect(new Set(starts).size, name).toBe(starts.length);
                for (const e of ends) expect(starts, name).not.toContain(e);
                for (const n of [...starts, ...ends, ...angels]) {
                    expect(n).toBeGreaterThanOrEqual(1);
                    expect(n).toBeLessThanOrEqual(100);
                }
                expect(starts, name).not.toContain(100);
                for (const a of angels) expect([...starts, ...ends], name).not.toContain(a);
                const heads = S.map(([a]) => a);
                for (let n = 1; n <= 95; n++) {
                    const six = [0, 1, 2, 3, 4, 5].every((k) => heads.includes(n + k));
                    expect(six, `${name}: a wall of serpents at ${n}`).toBe(false);
                }
            }
        });

        test('a game on any board ends in a sensible number of turns', async ({ page }) => {
            const means = await page.evaluate(() => STAGES.map((_, i) => {
                loadStage(i);
                let total = 0;
                for (let g = 0; g < 400; g++) {
                    let pos = 0;
                    while (pos !== 100 && total < 1e6) { pos = computeMove(pos, rollDie()); total++; }
                }
                return total / 400;
            }));
            for (const m of means) {
                expect(m).toBeGreaterThan(15);
                expect(m).toBeLessThan(55);
            }
        });

        test('winning opens the next board and it is remembered', async ({ page }) => {
            await expect(page.locator('#btn-next')).toBeDisabled();
            await page.evaluate(() => { startGame(); positions[0] = 97; forcedRolls = [3]; takeTurn(); settle(); });
            await expect(page.locator('#btn-start')).toHaveText('Next Board');
            await page.click('#btn-start');
            expect(await page.evaluate(() => [stage, LADDERS === STAGES[1].ladders, positions])).toEqual([1, true, [0, 0]]);
            await page.reload();
            await expect(page.locator('#stage')).toHaveText('2/12');
            await expect(page.locator('#pick-name')).toContainText(await page.evaluate(() => STAGES[1].name));
        });

        test('losing keeps you on the same board', async ({ page }) => {
            await page.evaluate(() => {
                startGame(); positions[1] = 97; currentPlayer = 1; forcedRolls = [3]; takeTurn(); settle();
            });
            await expect(page.locator('#overlay-title')).toHaveText('Computer wins');
            await expect(page.locator('#btn-start')).toHaveText('Try Again');
            await page.click('#btn-start');
            expect(await page.evaluate(() => [stage, unlocked])).toEqual([0, 0]);
        });

        test('winning the last board completes the journey', async ({ page }) => {
            await page.evaluate(() => {
                localStorage.setItem('jacobs-ladder-unlocked', '11');
            });
            await page.reload();
            await page.evaluate(() => { startGame(); positions[0] = 97; forcedRolls = [3]; takeTurn(); settle(); });
            await expect(page.locator('#overlay-score')).toContainText(/journey/i);
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
            await page.click('#btn-start');
            expect(await page.evaluate(() => stage)).toBe(11);
        });

        test('replaying an early board does not lock later ones', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('jacobs-ladder-unlocked', '5'));
            await page.reload();
            await expect(page.locator('#stage')).toHaveText('6/12');
            for (let i = 0; i < 5; i++) await page.click('#btn-prev');
            await expect(page.locator('#btn-prev')).toBeDisabled();
            await page.evaluate(() => { startGame(); positions[0] = 97; forcedRolls = [3]; takeTurn(); settle(); });
            expect(await page.evaluate(() => [unlocked, localStorage.getItem('jacobs-ladder-unlocked')])).toEqual([5, '5']);
        });

        test('arrow keys choose a board from the menu, but not during play', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('jacobs-ladder-unlocked', '3'));
            await page.reload();
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#stage')).toHaveText('3/12');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowRight');
            await expect(page.locator('#stage')).toHaveText('4/12');
            await page.keyboard.press('Space');
            await page.keyboard.press('ArrowLeft');
            expect(await page.evaluate(() => [phase, stage])).toEqual(['playing', 3]);
        });

        test('the Boards button leaves a game for the menu', async ({ page }) => {
            await page.click('#btn-start');
            await page.evaluate(() => { forcedRolls = [2]; });
            await page.click('#btn-roll');
            await page.click('#btn-menu');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await page.waitForTimeout(2500);        // the computer's turn must not turn up later
            expect(await page.evaluate(() => [phase, positions])).toEqual(['idle', [0, 0]]);
        });

        test('nonsense in storage is ignored', async ({ page }) => {
            await page.evaluate(() => {
                localStorage.setItem('jacobs-ladder-unlocked', '99');
                localStorage.setItem('snakes-and-ladders-wins', 'lots');
            });
            await page.reload();
            await expect(page.locator('#stage')).toHaveText('12/12');
            await expect(page.locator('#best')).toHaveText('0');
        });
    });

    // -----------------------------------------------------------------------
    // Angel squares: roll again
    // -----------------------------------------------------------------------
    test.describe('angel squares', () => {
        const setup = (page, code) => page.evaluate((c) => {
            const i = STAGES.findIndex((s) => s.angels.length);
            loadStage(i);
            startGame();
            const a = STAGES[i].angels[0];
            return eval(c);
        }, code);

        test('the classic first board has none', async ({ page }) => {
            expect(await page.evaluate(() => STAGES[0].angels)).toEqual([]);
        });

        test('landing on one gives the same player another roll', async ({ page }) => {
            expect(await setup(page, 'positions[0]=a-1; forcedRolls=[1]; takeTurn(); [positions[0]===a, currentPlayer]')).toEqual([true, 0]);
        });

        test('the computer rolls again too, by itself', async ({ page }) => {
            await setup(page, 'positions[1]=a-1; currentPlayer=1; forcedRolls=[1,1]; takeTurn();');
            await expect.poll(() => page.evaluate(() => forcedRolls.length + currentPlayer)).toBe(0);
        });

        test('a roll too high to use, made from an angel square, still passes the turn', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame();
                ANGELS = [97];
                positions[0] = 97; forcedRolls = [5]; takeTurn();
                return [positions[0], currentPlayer];
            });
            expect(r).toEqual([97, 1]);
        });
    });

    // -----------------------------------------------------------------------
    // Seeing what happened
    // -----------------------------------------------------------------------
    test.describe('movement', () => {
        test('the token walks each square, then takes the ladder', async ({ page }) => {
            const seen = await page.evaluate(() => {
                startGame();
                positions[0] = 2;
                forcedRolls = [2];                  // 3, 4, then the ladder to 14
                takeTurn();
                const pts = [];
                for (let i = 0; i < 400 && anim; i++) { pts.push(tokenPoint(0)); advance(10); }
                const near = (n) => pts.some((p) => Math.hypot(p.x - cellCenter(n).x, p.y - cellCenter(n).y) < 8);
                const last = tokenPoint(0), want = cellCenter(14);
                return { three: near(3), four: near(4), end: Math.hypot(last.x - want.x, last.y - want.y), n: pts.length };
            });
            expect(seen.three).toBe(true);
            expect(seen.four).toBe(true);
            expect(seen.end).toBeLessThan(1);
            expect(seen.n).toBeGreaterThan(50);
        });

        test('you cannot roll again while a token is moving', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame();
                forcedRolls = [2, 3, 5];
                humanRoll(); humanRoll(); humanRoll();
                return [positions, forcedRolls.length];
            });
            expect(r).toEqual([[2, 0], 2]);
        });

        test('the computer answers by itself and hands the turn back', async ({ page }) => {
            await page.evaluate(() => { startGame(); forcedRolls = [2, 3]; });
            await page.click('#btn-roll');
            await expect.poll(() => page.evaluate(() => positions)).toEqual([2, 3]);
            await expect(page.locator('#btn-roll')).toHaveAttribute('aria-disabled', 'false');
        });

        test('the result waits for the token to arrive', async ({ page }) => {
            const during = await page.evaluate(() => {
                startGame(); positions[0] = 97; forcedRolls = [3]; takeTurn();
                return overlay.classList.contains('visible');
            });
            expect(during).toBe(false);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('tokens that have not set out stand below the board, not on square 1', async ({ page }) => {
            const r = await page.evaluate(() => ({
                y: [tokenPoint(0).y, tokenPoint(1).y], bottom: BOARD * CELL, h: WORLD_H,
            }));
            for (const y of r.y) {
                expect(y).toBeGreaterThan(r.bottom);
                expect(y).toBeLessThan(r.h);
            }
        });

        test('the die shows the roll, and the status says what it did', async ({ page }) => {
            const say = (pos, roll) => page.evaluate(([p, r]) => {
                loadStage(0); startGame(); positions[0] = p; forcedRolls = [r]; takeTurn(); settle();
                return [statusEl.textContent, document.querySelectorAll('#die .on').length];
            }, [pos, roll]);
            expect(await say(3, 1)).toEqual([expect.stringMatching(/rolled 1.*ladder.*14/), 1]);
            expect(await say(10, 6)).toEqual([expect.stringMatching(/rolled 6.*serpent.*6/), 6]);
            expect(await say(97, 5)).toEqual([expect.stringMatching(/rolled 5.*exactly 3/), 5]);
            expect(await say(4, 3)).toEqual([expect.stringMatching(/rolled 3.*7/), 3]);
        });

        test('reduced motion: no walking, but the turn still completes', async ({ page }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' });
            const r = await page.evaluate(() => {
                startGame(); positions[0] = 2; forcedRolls = [2]; takeTurn(); advance(1);
                const p = tokenPoint(0), want = cellCenter(14);
                return Math.hypot(p.x - want.x, p.y - want.y);
            });
            expect(r).toBeLessThan(1);
            await expect.poll(() => page.evaluate(() => currentPlayer === 0 && !anim)).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Keys and storage
    // -----------------------------------------------------------------------
    test.describe('robustness', () => {
        test('holding Space rolls once, not over and over', async ({ page }) => {
            await page.evaluate(() => { startGame(); forcedRolls = [2, 3, 2, 3]; });
            await page.keyboard.down('Space');
            await expect.poll(() => page.evaluate(() => positions[1])).toBe(3);
            await expect.poll(() => page.evaluate(() => currentPlayer === 0 && !anim)).toBe(true);
            await page.keyboard.down('Space');      // auto-repeat
            await page.keyboard.up('Space');
            expect(await page.evaluate(() => positions)).toEqual([2, 3]);
        });

        test('mashing Space on the winning roll does not skip the result', async ({ page }) => {
            await page.evaluate(() => { startGame(); positions[0] = 97; forcedRolls = [3]; takeTurn(); });
            for (let i = 0; i < 40; i++) {
                await page.keyboard.press('Space');
                if (await page.evaluate(() => overlay.classList.contains('visible'))) break;
                await page.waitForTimeout(50);
            }
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => phase)).toBe('over');
            await page.waitForTimeout(600);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => phase)).toBe('playing');
        });

        test('Enter on a focused menu button presses that button, not Start', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('jacobs-ladder-unlocked', '3'));
            await page.reload();
            await page.focus('#btn-prev');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => [phase, stage])).toEqual(['idle', 2]);
        });

        test('the game works when storage is blocked', async ({ browser }) => {
            const page = await browser.newPage();
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.goto(GAME_URL);
            await page.click('#btn-start');
            await page.evaluate(() => { positions[0] = 97; forcedRolls = [3]; takeTurn(); settle(); });
            await expect(page.locator('#btn-start')).toHaveText('Next Board');
            expect(errors).toEqual([]);
            await page.close();
        });
    });

    // -----------------------------------------------------------------------
    // Fit
    // -----------------------------------------------------------------------
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 768], [768, 1024], [820, 420], [320, 568]]) {
        test(`everything fits a ${w}×${h} window`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.evaluate(() => startGame());
            await page.waitForTimeout(100);
            const r = await page.evaluate(() => {
                const c = canvas.getBoundingClientRect();
                const b = btnRoll.getBoundingClientRect();
                return {
                    sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                    top: c.top, bottom: c.bottom, left: c.left, right: c.right, w: c.width,
                    rollBottom: b.bottom, rollRight: b.right,
                    overlap: b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top,
                };
            });
            expect(r.sw).toBeLessThanOrEqual(w);
            expect(r.sh).toBeLessThanOrEqual(h);
            expect(r.top).toBeGreaterThanOrEqual(0);
            expect(r.bottom).toBeLessThanOrEqual(h);
            expect(r.rollBottom).toBeLessThanOrEqual(h);
            expect(r.rollRight).toBeLessThanOrEqual(w);
            expect(r.overlap).toBe(false);
            expect(r.w).toBeGreaterThan(Math.min(w, h) * 0.75);
        });
    }

    test('the board is redrawn sharply when the window changes size', async ({ page }) => {
        for (const w of [1200, 500]) {
            await page.setViewportSize({ width: w, height: 900 });
            await expect.poll(() => page.evaluate(() =>
                Math.abs(canvas.width - canvas.getBoundingClientRect().width * devicePixelRatio) <= 2)).toBe(true);
        }
    });
});
