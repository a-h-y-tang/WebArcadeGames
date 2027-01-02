// The rules, stepped by hand.
const { test, expect } = require('@playwright/test');
const { open, start } = require('./helpers');

test.beforeEach(async ({ page }) => {
    await open(page);
    await start(page);
});

test.describe('the boat', () => {
    test('starts in the middle, still, facing up', async ({ page }) => {
        expect(await page.evaluate(() => [boat.x, boat.y, boat.vx, boat.vy, boat.angle])).toEqual([250, 250, 0, 0, 0]);
    });

    test('turns both ways', async ({ page }) => {
        const [right, left] = await page.evaluate(() => {
            keys.right = true; step(100);
            const r = boat.angle;
            keys.right = false; keys.left = true; step(200);
            return [r, boat.angle];
        });
        expect(right).toBeCloseTo(0.5, 5);
        expect(left).toBeCloseTo(-0.5, 5);
    });

    test('rows the way it faces, coasts, and slows', async ({ page }) => {
        const [rowed, later] = await page.evaluate(() => {
            keys.row = true; step(300);
            const v = boat.vy;
            keys.row = false; step(1000);
            return [v, boat.vy];
        });
        expect(rowed).toBeLessThan(-0.05);
        expect(later).toBeGreaterThan(rowed);
        expect(later).toBeLessThan(0);
        expect(await page.evaluate(() => boat.vx)).toBeCloseTo(0, 9);
    });

    test('has a top speed', async ({ page }) => {
        expect(await page.evaluate(() => { keys.row = true; step(8000); return Math.hypot(boat.vx, boat.vy); })).toBeLessThanOrEqual(0.3501);
    });

    test('goes off one side and comes on at the other', async ({ page }) => {
        const at = (x, y, vx, vy) => page.evaluate((b) => { Object.assign(boat, b); step(20); return [boat.x, boat.y]; }, { x, y, vx, vy });
        expect((await at(499, 250, 0.3, 0))[0]).toBeLessThan(10);
        expect((await at(1, 250, -0.3, 0))[0]).toBeGreaterThan(490);
        expect((await at(250, 499, 0, 0.3))[1]).toBeLessThan(10);
        expect((await at(250, 1, 0, -0.3))[1]).toBeGreaterThan(490);
    });

    test('moves the same whatever the frame rate', async ({ page }) => {
        const run = (ms) => page.evaluate((dt) => {
            startGame(1);
            floes = [makeFloe(20, 20, 1)];
            keys.row = keys.right = true;
            for (let t = 0; t < 600; t += dt) step(dt);
            keys.row = keys.right = false;
            return [boat.x, boat.y];
        }, ms);
        const a = await run(10);
        const b = await run(50);
        expect(a[0]).toBeCloseTo(b[0], 6);
        expect(a[1]).toBeCloseTo(b[1], 6);
    });

    test('turns the short way to where a finger is, no faster than by key', async ({ page }) => {
        const [part, done] = await page.evaluate(() => {
            aim = { x: 50, y: 250 }; // straight left
            step(100);
            const a = boat.angle;
            step(1000);
            return [a, boat.angle];
        });
        expect(part).toBeCloseTo(-0.5, 5);
        expect(done).toBeCloseTo(-Math.PI / 2, 5);
    });

    test('turns straight at a finger far across the water, not the way round the edge', async ({ page }) => {
        expect(await page.evaluate(() => {
            boat.x = 50;
            aim = { x: 450, y: 250 };
            step(1000);
            return boat.angle;
        })).toBeCloseTo(Math.PI / 2, 5);
    });

    test('does not turn for a finger on the boat itself', async ({ page }) => {
        expect(await page.evaluate(() => { aim = { x: 250, y: 250 }; step(500); return boat.angle; })).toBe(0);
    });
});

test.describe('salt', () => {
    test('is thrown the way the boat faces', async ({ page }) => {
        const s = await page.evaluate(() => { holdFire(true); holdFire(false); return salt.map(({ vx, vy }) => ({ vx, vy })); });
        expect(s).toHaveLength(1);
        expect(s[0].vx).toBeCloseTo(0, 9);
        expect(s[0].vy).toBeCloseTo(-0.45, 9);
    });

    test('held, it keeps coming, five at most at once', async ({ page }) => {
        const most = await page.evaluate(() => {
            holdFire(true);
            let n = 0;
            for (let t = 0; t < 3000; t += 10) { step(10); n = Math.max(n, salt.length); }
            holdFire(false);
            return n;
        });
        expect(most).toBe(5);
    });

    test('a tap a moment too soon is remembered once', async ({ page }) => {
        const n = await page.evaluate(() => {
            for (let i = 0; i < 4; i++) { holdFire(true); holdFire(false); }
            const first = salt.length;
            step(700);
            return [first, salt.length];
        });
        expect(n).toEqual([1, 2]);
    });

    test('sinks after a while, and goes round the edges until then', async ({ page }) => {
        expect(await page.evaluate(() => {
            boat.y = 20; holdFire(true); holdFire(false); step(200);
            const y = salt[0].y;
            step(800);
            return [y > 400, salt.length];
        })).toEqual([true, 0]);
    });

    test('never passes through ice, even on a slow frame', async ({ page }) => {
        expect(await page.evaluate(() => {
            boat.vy = -0.35;
            floes = [makeFloe(250, 200, 1), makeFloe(20, 20, 1)];
            holdFire(true); holdFire(false);
            step(150);
            return floes.length;
        })).toBe(1);
    });
});

test.describe('ice', () => {
    /** Throws at one floe of this size and kind until it breaks; gives the throws and what is left. */
    const breakOne = (page, size, kind) => page.evaluate(([s, k]) => {
        floes = [makeFloe(250, 100, s, k), makeFloe(20, 480, 1)];
        score = 0;
        const first = floes[0];
        let n = 0;
        while (floes.includes(first) && n < 10) {
            salt = [{ x: first.x, y: first.y, vx: 0, vy: 0, life: 100 }];
            step(10);
            n++;
        }
        return { throws: n, score, left: floes.filter((f) => f.y < 400).map((f) => [f.size, f.kind]) };
    }, [size, kind]);

    test('breaks into two of the next size, and the smallest melts', async ({ page }) => {
        expect(await breakOne(page, 3, 'white')).toEqual({ throws: 1, score: 20, left: [[2, 'white'], [2, 'white']] });
        expect(await breakOne(page, 2, 'white')).toEqual({ throws: 1, score: 50, left: [[1, 'white'], [1, 'white']] });
        expect(await breakOne(page, 1, 'white')).toEqual({ throws: 1, score: 100, left: [] });
    });

    test('blue ice takes two throws and pays double', async ({ page }) => {
        expect(await breakOne(page, 3, 'blue')).toEqual({ throws: 2, score: 40, left: [[2, 'blue'], [2, 'blue']] });
        expect(await breakOne(page, 1, 'blue')).toEqual({ throws: 2, score: 200, left: [] });
    });

    test('green ice goes in a curve at an even speed; white goes straight', async ({ page }) => {
        const got = await page.evaluate(() => {
            floes = [makeFloe(100, 100, 2, 'green', 0.05, 0), makeFloe(100, 300, 2, 'white', 0.05, 0)];
            step(1000);
            return floes.map((f) => [f.vy, Math.hypot(f.vx, f.vy)]);
        });
        expect(Math.abs(got[0][0])).toBeGreaterThan(0.005);
        expect(got[0][1]).toBeCloseTo(0.05, 6);
        expect(got[1]).toEqual([0, 0.05]);
    });

    test('one throw breaks one floe', async ({ page }) => {
        expect(await page.evaluate(() => {
            floes = [makeFloe(250, 100, 1), makeFloe(250, 100, 1)];
            salt = [{ x: 250, y: 100, vx: 0, vy: 0, life: 500 }];
            step(30);
            return [floes.length, salt.length];
        })).toEqual([1, 0]);
    });

    test('half over an edge, it can be hit on both sides', async ({ page }) => {
        expect(await page.evaluate(() => {
            floes = [makeFloe(495, 100, 3), makeFloe(250, 480, 1)];
            salt = [{ x: 20, y: 100, vx: 0, vy: 0, life: 500 }];
            step(10);
            const broken = floes.length;
            floes = [makeFloe(495, 100, 3)];
            Object.assign(boat, { x: 20, y: 100 });
            step(10);
            return [broken, lives];
        })).toEqual([3, 2]);
    });
});

test.describe('lives', () => {
    const bump = (page) => page.evaluate(() => { safe = 0; floes = [makeFloe(boat.x, boat.y, 1)]; step(10); });

    test('a bump costs one, and the boat is back in the middle, safe for a while', async ({ page }) => {
        await page.evaluate(() => { Object.assign(boat, { x: 100, y: 100, vx: 0.1 }); });
        await bump(page);
        expect(await page.evaluate(() => [lives, boat.x, boat.y, boat.vx, floes.length])).toEqual([2, 250, 250, 0, 1]);
        expect(await page.evaluate(() => { floes = [makeFloe(250, 250, 3)]; step(1500); return lives; })).toBe(2);
        expect(await page.evaluate(() => { step(1000); return lives; })).toBe(1);
    });

    test('the last one ends the game', async ({ page }) => {
        await page.evaluate(() => { lives = 1; });
        await bump(page);
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
    });

    test('a bump and a last throw at the same moment do not count twice', async ({ page }) => {
        expect(await page.evaluate(() => {
            lives = 1;
            floes = [makeFloe(250, 250, 1)];
            salt = [{ x: 250, y: 250, vx: 0, vy: 0, life: 500 }];
            step(50);
            return [state, lives, score];
        })).toEqual(['cleared', 1, 200]); // the salt comes first: 100, and 100 for the water
    });
});

test.describe('the cruse of salt', () => {
    test('comes once in each water, and goes if nobody takes it', async ({ page }) => {
        const seen = await page.evaluate(() => {
            startGame(1);
            floes = [makeFloe(20, 20, 1)];
            Object.assign(boat, { x: 20, y: 480 });
            let times = 0;
            let was = null;
            for (let t = 0; t < 60000; t += 50) {
                safe = 1e4;
                if (cruse && Math.hypot(across(boat.x, cruse.x), across(boat.y, cruse.y)) < 60) boat.x = (boat.x + 200) % 500;
                step(50);
                if (cruse && !was) times++;
                was = cruse;
            }
            return [times, cruse];
        });
        expect(seen).toEqual([1, null]);
    });

    test('taken, it pays and gives three handfuls a throw for a while', async ({ page }) => {
        const got = await page.evaluate(() => {
            cruse = { x: 250, y: 240, vx: 0, vy: 0, life: 5000 };
            step(10);
            const taken = [cruse, score];
            holdFire(true); holdFire(false);
            const wide = salt.length;
            step(SPREAD_MS);
            holdFire(true); holdFire(false);
            return [...taken, wide, salt.length];
        });
        expect(got).toEqual([null, 50, 3, 1]);
    });

    test('when it wears off, the next throw does not have to wait', async ({ page }) => {
        expect(await page.evaluate(() => {
            spread = 700;
            holdFire(true);
            step(700);
            const wide = salt.length;
            step(200);
            const more = salt.some((s) => s.life > SALT_LIFE - 200);
            holdFire(false);
            return [wide > 5, more];
        })).toEqual([true, true]);
    });
});

test.describe('wind', () => {
    const drift = (page, n) => page.evaluate((w) => {
        startGame(w);
        floes = [makeFloe(20, 20, 1)];
        safe = 1e9;
        const path = [];
        for (let i = 0; i < 24; i++) { step(500); path.push([boat.vx, boat.vy]); }
        return path;
    }, n);

    test('north wind pushes down, south wind up, and there is none at first', async ({ page }) => {
        expect((await drift(page, 1)).at(-1)).toEqual([0, 0]);
        expect((await drift(page, 7)).at(-1)[1]).toBeGreaterThan(0.01);
        expect((await drift(page, 11)).at(-1)[1]).toBeLessThan(-0.01);
    });

    test('a turning wind pushes every way in turn, and rowing always beats it', async ({ page }) => {
        const path = await drift(page, 8);
        expect(Math.min(...path.map((v) => v[0]))).toBeLessThan(-0.005);
        expect(Math.max(...path.map((v) => v[0]))).toBeGreaterThan(0.005);
        expect(await page.evaluate(() => {
            startGame(7);
            floes = [makeFloe(20, 20, 1)];
            safe = 1e9;
            keys.row = true;
            step(1000);
            return boat.vy;
        })).toBeLessThan(-0.1);
    });
});

test.describe('play', () => {
    test('the last floe clears the water', async ({ page }) => {
        expect(await page.evaluate(() => { floes = []; step(10); return [state, score]; })).toEqual(['cleared', 100]);
    });

    test('the fourth and eighth waters give a life, up to five', async ({ page }) => {
        const after = (n, had) => page.evaluate(([w, l]) => { startGame(w); lives = l; floes = []; step(10); return lives; }, [n, had]);
        expect(await after(3, 3)).toBe(3);
        expect(await after(4, 3)).toBe(4);
        expect(await after(8, 5)).toBe(5);
    });

    test('the last water pays for every life left', async ({ page }) => {
        expect(await page.evaluate(() => { startGame(12); lives = 2; floes = []; step(10); return [state, won, score]; })).toEqual(['over', true, 2200]);
    });

    test('nothing moves while paused', async ({ page }) => {
        expect(await page.evaluate(() => {
            floes[0].vx = 0.05;
            pauseGame();
            step(1000);
            return floes[0].x;
        })).toBe(20);
    });

    test('the same water starts the same way each time, clear of the boat', async ({ page }) => {
        const [a, b, gap] = await page.evaluate(() => {
            const look = () => floes.map((f) => [f.x, f.y, f.vx, f.vy]);
            startGame(5);
            const one = look();
            startGame(5);
            return [one, look(), Math.min(...floes.map((f) => Math.hypot(across(boat.x, f.x), across(boat.y, f.y)) - f.r))];
        });
        expect(a).toEqual(b);
        expect(gap).toBeGreaterThan(80);
    });

    test('the ice drifts behind the menu, and none is lost', async ({ page }) => {
        await page.evaluate(() => goHome());
        const [before, after] = await page.evaluate(() => {
            const look = () => floes.map((f) => f.x);
            const one = look();
            step(500);
            return [one, look()];
        });
        expect(after).toHaveLength(before.length);
        expect(after).not.toEqual(before);
    });
});
