// The rules of play: the sling, the birds, the thistles, losing and points.
const { test, expect } = require('@playwright/test');
const { open, start, run } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the sling', () => {
    test.beforeEach(async ({ page }) => { await start(page); });

    test('starts straight up', async ({ page }) => {
        expect(await page.evaluate(() => sling.angle)).toBe(0);
    });

    for (const [key, sign] of [['ArrowLeft', -1], ['a', -1], ['ArrowRight', 1], ['d', 1]]) {
        test(`${key} swings it and letting go stops it`, async ({ page }) => {
            await page.keyboard.down(key);
            await run(page, 0.2);
            const angle = await page.evaluate(() => sling.angle);
            expect(Math.sign(angle)).toBe(sign);
            await page.keyboard.up(key);
            await run(page, 0.2);
            expect(await page.evaluate(() => sling.angle)).toBe(angle);
        });
    }

    test('a short press moves it less than its full speed would, for a fine aim', async ({ page }) => {
        const [first, last] = await page.evaluate(() => {
            sling.dir = 1;
            step(1 / 60);
            const a = sling.angle;
            for (let i = 0; i < 20; i++) step(1 / 60);
            const b = sling.angle;
            step(1 / 60);
            return [a, sling.angle - b];
        });
        expect(first).toBeGreaterThan(0);
        expect(first).toBeLessThan(last * 0.6);
    });

    test('never points at or below the horizon', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await run(page, 3);
        const [angle, max] = await page.evaluate(() => [sling.angle, MAX_ANGLE]);
        expect(angle).toBe(max);
        expect(max).toBeLessThan(Math.PI / 2);
    });

    test('Space throws a stone along the aim', async ({ page }) => {
        await page.evaluate(() => { sling.angle = 0.5; });
        await page.keyboard.press('Space');
        const [stone] = await page.evaluate(() => stones);
        expect(stone.vx).toBeGreaterThan(0);
        expect(stone.vy).toBeLessThan(0);
        expect(Math.atan2(stone.vx, -stone.vy)).toBeCloseTo(0.5);
    });

    test('holding Space keeps throwing without waiting for the keyboard to repeat', async ({ page }) => {
        await page.keyboard.down('Space');
        await run(page, 0.5);
        expect(await page.evaluate(() => stones.length)).toBeGreaterThanOrEqual(3);
        await page.keyboard.up('Space');
        await run(page, 3);
        expect(await page.evaluate(() => stones.length)).toBe(0);
    });

    test('there is a short wait between stones, and a limit in the air', async ({ page }) => {
        const [quick, many, max] = await page.evaluate(() => {
            throwStone(); throwStone();
            const a = stones.length;
            for (let i = 0; i < 12; i++) { sling.wait = 0; throwStone(); }
            return [a, stones.length, MAX_STONES];
        });
        expect(quick).toBe(1);
        expect(many).toBe(max);
    });

    test('nothing is thrown on the menu, while paused or after the end', async ({ page }) => {
        const thrown = await page.evaluate(() => {
            pauseGame();
            const a = throwStone();
            resumeGame();
            lives = 1;
            loseField();
            return [a, throwStone(), stones.length];
        });
        expect(thrown).toEqual([false, false, 0]);
    });
});

test.describe('birds', () => {
    test.beforeEach(async ({ page }) => { await start(page); });

    test('fly in from off the screen on either side, above the tower', async ({ page }) => {
        const [l, r, g] = await page.evaluate(() => {
            addBird('crow', 'left');
            addBird('crow', 'right');
            return [...birds.map(({ x, y, vx }) => ({ x, y, vx })), { W, TOWER_TOP }];
        });
        expect(l.x).toBeLessThan(0);
        expect(l.vx).toBeGreaterThan(0);
        expect(r.x).toBeGreaterThan(g.W);
        expect(r.vx).toBeLessThan(0);
        for (const b of [l, r]) expect(b.y).toBeLessThan(g.TOWER_TOP);
    });

    test('leave on the other side', async ({ page }) => {
        await page.evaluate(() => addBird('crow', 'left'));
        await run(page, 15);
        expect(await page.evaluate(() => birds.length)).toBe(0);
    });

    test('drop their load, never by an edge or over the tower', async ({ page }) => {
        const drops = await page.evaluate(() => {
            const xs = [];
            for (let i = 0; i < 25; i++) {
                for (const kind of ['crow', 'swift', 'raven']) addBird(kind);
                thistles = [];
                const seen = new Set();
                for (let t = 0; t < 12 * 60; t++) {
                    step(1 / 60);
                    for (const o of thistles) if (!seen.has(o)) { seen.add(o); xs.push(o.x); }
                    thistles = thistles.filter((o) => o.phase === 'float');
                }
            }
            return { xs, W, TOWER_X, EDGE_SAFE, TOWER_SAFE };
        });
        expect(drops.xs.length).toBeGreaterThan(75);
        for (const x of drops.xs) {
            expect(x).toBeGreaterThan(drops.EDGE_SAFE - 5);
            expect(x).toBeLessThan(drops.W - drops.EDGE_SAFE + 5);
            expect(Math.abs(x - drops.TOWER_X)).toBeGreaterThan(drops.TOWER_SAFE - 5);
        }
    });

    for (const [kind, load] of [['crow', 2], ['swift', 1], ['raven', 3], ['dove', 0]]) {
        test(`a ${kind} carries ${load}`, async ({ page }) => {
            const most = await page.evaluate((k) => {
                addBird(k, 'left', 60);
                let n = 0;
                const seen = new Set();
                for (let t = 0; t < 14 * 60; t++) {
                    step(1 / 60);
                    thistles.forEach((o) => seen.add(o));
                    thistles = thistles.filter((o) => o.phase === 'float');
                    n = seen.size;
                }
                return n;
            }, kind);
            expect(most).toBeLessThanOrEqual(load);
            expect(most).toBeGreaterThanOrEqual(Math.min(load, 1));
        });
    }

    test('a stone sends a crow off with whatever it still carries', async ({ page }) => {
        const r = await page.evaluate(() => {
            addBird('crow', 'left', 100);
            birds[0].x = TOWER_X;
            for (let i = 0; i < 120 && birds.length; i++) { birds.length && (birds[0].x = TOWER_X); throwStone(); step(1 / 60); }
            for (let i = 0; i < 240; i++) step(1 / 60);
            return { birds: birds.length, thistles: thistles.length, score, streak };
        });
        expect(r).toMatchObject({ birds: 0, thistles: 0, score: 20 });
    });

    test('a raven takes two stones', async ({ page }) => {
        const r = await page.evaluate(() => {
            addBird('raven', 'left', 100);
            const hit = () => { stones.push({ x: birds[0].x, y: birds[0].y, vx: 0, vy: 0 }); step(1 / 600); };
            hit();
            const after = [birds.length, score];
            hit();
            return [after, [birds.length, score]];
        });
        expect(r[0]).toEqual([1, 0]);
        expect(r[1]).toEqual([0, 50]);
    });

    test('hitting a dove costs points and the streak, but never below nothing', async ({ page }) => {
        const r = await page.evaluate(() => {
            const hit = () => {
                addBird('dove', 'left', 100);
                stones.push({ x: birds[0].x, y: 100, vx: 0, vy: 0 });
                step(1 / 600);
            };
            score = 60; streak = 7;
            hit();
            const first = [score, streak, birds.length];
            hit();
            return [first, score];
        });
        expect(r).toEqual([[10, 0, 0], 0]);
    });
});

test.describe('thistles', () => {
    test.beforeEach(async ({ page }) => { await start(page); });

    test('drift down, land, roll to the tower and take root', async ({ page }) => {
        const seen = await page.evaluate(() => {
            addThistle(150, 200);
            const phases = [];
            for (let i = 0; i < 20 * 60; i++) {
                step(1 / 60);
                const { phase } = thistles[0];
                if (phases.at(-1) !== phase) phases.push(phase);
            }
            return { phases, side: thistles[0].side, x: thistles[0].x, TOWER_X };
        });
        expect(seen.phases).toEqual(['float', 'roll', 'root']);
        expect(seen.side).toBe('left');
        expect(seen.x).toBeLessThan(seen.TOWER_X);
        expect(seen.x).toBeGreaterThan(seen.TOWER_X - 50);
    });

    test('a stone stops one in the air, for five points', async ({ page }) => {
        const r = await page.evaluate(() => {
            addThistle(TOWER_X, 150);
            throwStone();
            for (let i = 0; i < 60; i++) step(1 / 60);
            return [thistles.length, score];
        });
        expect(r).toEqual([0, 5]);
    });

    test('stones do nothing to one on the ground', async ({ page }) => {
        const n = await page.evaluate(() => {
            addThistle(100, GROUND_Y - 1);
            step(1 / 30);
            stones.push({ x: thistles[0].x, y: thistles[0].y - 4, vx: 0, vy: 0 });
            step(1 / 600);
            return thistles.length;
        });
        expect(n).toBe(1);
    });

    test('root side by side, outwards from the tower', async ({ page }) => {
        const xs = await page.evaluate(() => {
            for (const x of [380, 420, 460]) addThistle(x, GROUND_Y - 1);
            for (let i = 0; i < 12 * 60; i++) step(1 / 60);
            return thistles.map((t) => t.x).sort((a, b) => a - b);
        });
        expect(xs[1] - xs[0]).toBeGreaterThan(8);
        expect(xs[2] - xs[1]).toBeCloseTo(xs[1] - xs[0]);
    });

    test('one that lands inside the row rolls out to its place without a jump', async ({ page }) => {
        const r = await page.evaluate(() => {
            for (const x of [360, 380]) addThistle(x, GROUND_Y - 1);
            for (let i = 0; i < 8 * 60; i++) step(1 / 60);
            addThistle(TOWER_X + 5, GROUND_Y - 1);
            let jump = 0;
            let { x } = thistles[2];
            for (let i = 0; i < 6 * 60; i++) {
                step(1 / 60);
                jump = Math.max(jump, Math.abs(thistles[2].x - x));
                x = thistles[2].x;
            }
            return { jump, phase: thistles[2].phase, n: countRooted('right') };
        });
        expect(r.phase).toBe('root');
        expect(r.n).toBe(3);
        expect(r.jump).toBeLessThan(2);
    });

    test('wind carries them, and one blown off the field is gone', async ({ page }) => {
        const r = await page.evaluate(() => {
            wind = 20;
            addThistle(100, 100);
            addThistle(W - 5, 100);
            for (let i = 0; i < 60; i++) step(1 / 60);
            return thistles.map((t) => t.x);
        });
        expect(r.length).toBe(1);
        expect(r[0]).toBeCloseTo(120, 0);
    });

    test('a long gap between frames cannot drop one through the ground', async ({ page }) => {
        expect(await page.evaluate(() => { addThistle(100, 300); step(20); return thistles[0].y === GROUND_Y; })).toBe(true);
    });
});

test.describe('losing a field', () => {
    const root = (page, left, right) => page.evaluate(([l, r]) => {
        for (let i = 0; i < l; i++) addThistle(250 - i * 20, GROUND_Y - 1);
        for (let i = 0; i < r; i++) addThistle(350 + i * 20, GROUND_Y - 1);
        for (let i = 0; i < 10 * 60; i++) step(1 / 60);
    }, [left, right]);

    test.beforeEach(async ({ page }) => { await start(page); });

    test('three on each side is still a field', async ({ page }) => {
        await root(page, 3, 3);
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('four on one side choke it and cost a sowing', async ({ page }) => {
        await page.evaluate(() => { score = 100; });
        await root(page, 4, 0);
        expect(await page.evaluate(() => [state, lives])).toEqual(['choked', 2]);
        await expect(page.locator('#overlay-title')).toHaveText('Choked by thistles');
        await expect(page.locator('#overlay-sub')).toContainText('Matthew 13:7');
    });

    test('sowing again starts the same field over, with the points it began with', async ({ page }) => {
        await page.evaluate(() => { startGame(3); nextBird = 1e9; fieldScore = 700; score = 900; });
        await root(page, 0, 4);
        await page.waitForTimeout(600);
        await page.keyboard.press('Space');
        const s = await page.evaluate(() => ({ state, level, score, lives, thistles: thistles.length, left: flock.length === flockSize }));
        expect(s).toEqual({ state: 'playing', level: 3, score: 700, lives: 2, thistles: 0, left: true });
    });

    test('the last sowing ends the game', async ({ page }) => {
        await page.evaluate(() => { lives = 1; });
        await root(page, 0, 4);
        expect(await page.evaluate(() => state)).toBe('over');
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
    });

    test('nothing moves once it is over', async ({ page }) => {
        const same = await page.evaluate(() => {
            addBird('crow', 'left');
            lives = 1;
            loseField();
            const { x } = birds[0];
            for (let i = 0; i < 30; i++) step(1 / 60);
            return birds[0].x === x;
        });
        expect(same).toBe(true);
    });
});

test.describe('points', () => {
    test.beforeEach(async ({ page }) => { await start(page); });

    test('every five hits in a row raise what a hit pays, up to four times', async ({ page }) => {
        const pays = await page.evaluate(() => [0, 4, 5, 10, 15, 40].map((s) => { streak = s; return multiplier(); }));
        expect(pays).toEqual([1, 1, 2, 3, 4, 4]);
        const got = await page.evaluate(() => {
            streak = 5; score = 0;
            addThistle(100, 100);
            stones.push({ x: 100, y: 100 - THISTLE_R, vx: 0, vy: 0 });
            step(1 / 600);
            return [score, streak];
        });
        expect(got).toEqual([10, 6]);
        await expect(page.locator('#streak')).toHaveText('×2');
    });

    test('a stone that hits nothing ends the streak', async ({ page }) => {
        await page.evaluate(() => { streak = 9; throwStone(); });
        await run(page, 2);
        expect(await page.evaluate(() => streak)).toBe(0);
    });

    test('the same seed plays the same field', async ({ page }) => {
        const once = () => page.evaluate(() => {
            seedRng(7);
            startGame(5);
            for (let i = 0; i < 900; i++) step(1 / 60);
            return JSON.stringify([flock, birds, thistles, score]);
        });
        expect(await once()).toBe(await once());
    });
});
