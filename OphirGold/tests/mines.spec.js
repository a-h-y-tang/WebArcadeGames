// The twelve mines: that each is fair and can be won, how a game runs through
// them, and the rules mended since the first version.
const { test, expect } = require('@playwright/test');
const { SETTLE, open, collectAllGold, reachable } = require('./helpers');
const WALKTHROUGHS = require('./walkthroughs.json');

test.beforeEach(async ({ page }) => {
    await open(page);
    await page.evaluate(`window.collectAllGold = ${collectAllGold}; window.reachable = ${reachable}`);
});

/** Starts mine 1 without its badgers. */
const quiet = (page) => page.evaluate(() => { startGame(); guards.length = 0; });

test.describe('the twelve mines', () => {
    test('each has a name, a verse, a reference and a layout of its own', async ({ page }) => {
        const mines = await page.evaluate(() => MINES);
        expect(mines).toHaveLength(12);
        for (const m of mines) {
            expect(m.name).toBeTruthy();
            expect(m.verse.length).toBeGreaterThan(10);
            expect(m.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
        }
        expect(new Set(mines.map((m) => m.name)).size).toBe(12);
        expect(new Set(mines.map((m) => m.rows.join())).size).toBe(12);
    });

    test('each is a full 24×14 grid of known tiles with what a mine needs', async ({ page }) => {
        for (const { name, rows } of await page.evaluate(() => MINES)) {
            expect(rows, name).toHaveLength(14);
            for (const row of rows) expect(row, name).toMatch(/^[.#@H\-S$PG]{24}$/);
            const count = (ch) => rows.join('').split(ch).length - 1;
            expect(count('P'), name).toBe(1);
            expect(count('G'), name).toBeGreaterThanOrEqual(2);
            expect(count('$'), name).toBeGreaterThanOrEqual(8);
            expect(rows[0], name).toContain('S');
            expect(rows[13], name).toBe('@'.repeat(24));
        }
    });

    test('no badger starts close to the miner', async ({ page }) => {
        const near = await page.evaluate(() => MINES.filter((m, i) => {
            loadMine(i + 1);
            return guards.some((g) => {
                let at = [g.x, g.y];
                let steps = 0;
                while (at && steps < 6) { at = bfsStep(...at, player.x, player.y); steps++; }
                return !at && steps <= 6; // he is there in fewer than six
            });
        }).map((m) => m.name));
        expect(near).toEqual([]);
    });

    test('wherever the miner gets to, all the gold and then the way out can still be reached', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            MINES.forEach((m, i) => {
                loadMine(i + 1);
                const gold = [];
                grid.forEach((row, r) => row.forEach((t, c) => { if (t === '$') gold.push(`${c},${r}`); }));
                // A hole with brick or stone under it costs a life, so nobody is left in it.
                const spots = [...reachable(player.x, player.y, true)].map((k) => k.split(',').map(Number))
                    .filter(([c, r]) => !isBlocking(c, r));
                for (const [c, r] of spots) {
                    const seen = reachable(c, r, true);
                    const missing = gold.filter((g) => !seen.has(g));
                    if (missing.length) out.push(`${m.name}: no ${missing} from ${c},${r}`);
                }
                collectAllGold();
                for (const [c, r] of spots) {
                    if (![...reachable(c, r, true)].some((k) => k.endsWith(',0'))) out.push(`${m.name}: no way out from ${c},${r}`);
                }
            });
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('some gold can only be reached by digging', async ({ page }) => {
        const buried = await page.evaluate(() => MINES.filter((m, i) => {
            loadMine(i + 1);
            const seen = reachable(player.x, player.y, false);
            return grid.some((row, r) => row.some((t, c) => t === '$' && !seen.has(`${c},${r}`)));
        }).length);
        expect(buried).toBeGreaterThanOrEqual(4);
    });

    test('badgers get faster from each mine to the next, and never as fast as the miner', async ({ page }) => {
        const speeds = await page.evaluate(() => MINES.map((_, i) => { level = i + 1; return guardSpeed(); }));
        for (let i = 1; i < 12; i++) expect(speeds[i]).toBeGreaterThan(speeds[i - 1]);
        expect(speeds[11]).toBeLessThan(await page.evaluate(() => RUN_SPEED) * 0.85);
    });

    for (let n = 1; n <= 12; n++) {
        test(`mine ${n} can be cleared without losing a life, badgers and all`, async ({ page }) => {
            const r = await page.evaluate(([mine, keysHeld]) => {
                startGame(mine - 1);
                // "r12 Z1 .5": run right for 12 steps, dig left, wait for 5.
                for (const [, key, count] of keysHeld.matchAll(/(\S)(\d+)/g)) {
                    for (let i = 0; i < Number(count) && state === 'running'; i++) {
                        Object.assign(keys, { left: key === 'l', right: key === 'r', up: key === 'u', down: key === 'd' });
                        if (key === 'Z') dig(-1);
                        if (key === 'X') dig(1);
                        step(1 / 60);
                    }
                }
                return { ended: state, lives, goldLeft, seconds: mineTime };
            }, [n, WALKTHROUGHS[n - 1]]);
            expect(r).toMatchObject({ ended: n === 12 ? 'won' : 'cleared', lives: 3, goldLeft: 0 });
            expect(r.seconds).toBeLessThan(120); // quick work is possible in every one
        });
    }
});

test.describe('a game', () => {
    const leaveMine = (page) => page.evaluate(() => { collectAllGold(); placePlayer(grid[0].indexOf('S'), 0); step(1 / 60); });

    test('a cleared mine shows its verse; the last one wins the game', async ({ page }) => {
        await page.evaluate(() => startGame(10)); // counted from 0: the eleventh
        await leaveMine(page);
        expect(await page.evaluate(() => state)).toBe('cleared');
        await expect(page.locator('#overlay-sub')).toContainText('Job 28:3');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 12]);
        await leaveMine(page);
        expect(await page.evaluate(() => [state, level])).toEqual(['won', 12]);
        await expect(page.locator('#overlay-sub')).toContainText('1 Kings 6:22');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score])).toEqual(['running', 1, 0]);
    });

    test('a mine once reached can be chosen from the menu', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await page.evaluate(() => startGame());
        await leaveMine(page);
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. Havilah'); // the furthest so far
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText('1. Ophir');
        await expect(page.locator('#btn-prev')).toHaveAttribute('aria-disabled', 'true');
        await page.locator('#btn-next').click();
        await expect(page.locator('#btn-next')).toHaveAttribute('aria-disabled', 'true');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });

    test('quick work pays ten points a second under two minutes, lives lost or not', async ({ page }) => {
        const pay = (seconds) => page.evaluate((t) => {
            startGame();
            mineTime = t;
            collectAllGold();
            placePlayer(grid[0].indexOf('S'), 0);
            step(1 / 60);
            return score;
        }, seconds);
        expect(await pay(60.5)).toBe(1500 + 590);
        await expect(page.locator('#overlay-help')).toContainText('590');
        expect(await pay(500)).toBe(1500);
        const t = await page.evaluate(() => {
            startGame();
            for (let i = 0; i < 60; i++) step(1 / 60);
            killPlayer();
            for (let i = 0; i < 90; i++) step(1 / 60);
            return [state, mineTime];
        });
        expect(t[0]).toBe('running');
        expect(t[1]).toBeGreaterThan(1);
    });

    test('pausing while a life is being lost goes on from there', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { killPlayer(); window.dispatchEvent(new Event('blur')); });
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => [state, lives])).toEqual(['dying', 2]);
    });

    test('a slow screen plays at the same pace', async ({ page }) => {
        const [slow, fast] = await page.evaluate(() => [1 / 20, 1 / 120].map((dt) => {
            startGame();
            for (let t = 0; t < 2 - 1e-6; t += dt) advance(dt);
            return guards.map((g) => g.x + g.y);
        }));
        slow.forEach((v, i) => expect(Math.abs(v - fast[i])).toBeLessThan(0.3));
    });
});

test.describe('mended rules', () => {
    test.beforeEach(async ({ page }) => { await quiet(page); });

    test('a trapped badger is safe ground to run over', async ({ page }) => {
        const r = await page.evaluate(() => {
            placePlayer(5, 3);
            dig(1);
            trapGuard(spawnGuard(6, 4));
            keys.right = true;
            let low = 0;
            for (let i = 0; i < 25; i++) { step(1 / 60); low = Math.max(low, player.y); }
            return { low, x: player.x, lives };
        });
        expect(r.low).toBe(3);
        expect(r.x).toBeGreaterThan(7);
        expect(r.lives).toBe(3);
    });

    test('gold taken before a lost life does not pay twice', async ({ page }) => {
        const r = await page.evaluate(() => {
            score = 4000;
            enterMine(1);
            guards.length = 0;
            placePlayer(5, 3);
            keys.left = true;
            for (let i = 0; i < 30; i++) step(1 / 60);
            const taken = score;
            keys.left = false;
            killPlayer();
            for (let i = 0; i < 90; i++) step(1 / 60);
            return [taken, score, state];
        });
        expect(r).toEqual([4250, 4000, 'running']);
    });

    test('what the last life gathered still counts', async ({ page }) => {
        const r = await page.evaluate(() => {
            lives = 1;
            score += 250;
            killPlayer();
            for (let i = 0; i < 90; i++) step(1 / 60);
            return [state, score];
        });
        expect(r).toEqual(['over', 250]);
    });

    test('a badger pays once in a mine, not every time it is caught', async ({ page }) => {
        const r = await page.evaluate(() => {
            const g = spawnGuard(20, 12);
            crushGuard(g);
            crushGuard(g);
            return score;
        });
        expect(r).toBe(75);
    });

    test('a badger that climbs out gets clear of its hole', async ({ page }) => {
        const r = await page.evaluate(() => {
            placePlayer(10, 3);
            dig(1);
            const g = spawnGuard(11, 3);
            let traps = 0;
            let was = 'active';
            for (let i = 0; i < 60 * 4.5; i++) {
                step(1 / 60);
                if (i === 30) placePlayer(1, 6); // out of its way
                if (g.state === 'trapped' && was !== 'trapped') traps++;
                was = g.state;
            }
            return [traps, g.state, g.x !== 11];
        });
        expect(r).toEqual([1, 'active', true]);
    });

    test('a badger does not climb into brick that has closed above it', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(6); // brick two deep
            guards.length = 0;
            grid[5][6] = '.';
            holes.push({ c: 6, r: 5, t: 5 }); // and nothing open above it
            const g = spawnGuard(6, 5);
            trapGuard(g);
            placePlayer(20, 12);
            let inBrick = false;
            for (let i = 0; i < 60 * 4.5; i++) { step(1 / 60); inBrick ||= isBlocking(g.x, Math.round(g.y)); }
            return [inBrick, g.state];
        });
        expect(r).toEqual([false, 'trapped']);
    });

    test('left and right held together against a wall do not shake the miner', async ({ page }) => {
        const far = await page.evaluate(() => {
            placePlayer(0, 12);
            keys.left = keys.right = true;
            let x = 0;
            for (let i = 0; i < 30; i++) { step(1 / 60); x = Math.max(x, player.x); }
            return x;
        });
        expect(far).toBe(0);
    });

    test('a badger does not come back on top of the miner', async ({ page }) => {
        const r = await page.evaluate(() => {
            const g = spawnGuard(6, 12);
            crushGuard(g);
            placePlayer(7, 12);
            for (let i = 0; i < 180; i++) step(1 / 60);
            const waiting = [g.state, lives];
            placePlayer(20, 12);
            step(1 / 60);
            return [waiting, g.state];
        });
        expect(r).toEqual([['dead', 3], 'active']);
    });

    test('brick never closes round somebody who is between two cells', async ({ page }) => {
        const inBrick = await page.evaluate(() => {
            const bad = [];
            for (let t = 0.005; t < 0.35; t += 0.005) {
                for (const who of ['miner', 'badger']) {
                    startGame();
                    guards.length = 0;
                    placePlayer(5, 3);
                    dig(1);
                    holes[0].t = t;
                    const e = who === 'miner' ? player : spawnGuard(7, 3);
                    if (who === 'miner') keys.right = true;
                    for (let i = 0; i < 60; i++) {
                        step(1 / 60);
                        if (e.state !== 'dead' && state === 'running' && isBlocking(Math.round(e.x), Math.round(e.y))) bad.push([who, t]);
                    }
                    keys.right = false;
                }
            }
            return bad;
        });
        expect(inBrick).toEqual([]);
    });
});
