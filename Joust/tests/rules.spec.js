// The rules of play: flight, ledges, water, meeting birds, eggs, scoring.
const { test, expect } = require('@playwright/test');
const { open, start, run } = require('./helpers');

test.beforeEach(async ({ page }) => {
    await open(page);
    await start(page);
});

test.describe('flight', () => {
    test('a flap lifts, and without one the swallow sinks', async ({ page }) => {
        const r = await page.evaluate(() => {
            Object.assign(swallow, { x: 240, y: 200, vy: 0 });
            flap();
            step(50);
            const up = swallow.vy;
            for (let i = 0; i < 40; i++) step(10);
            return [up, swallow.vy];
        });
        expect(r[0]).toBeLessThan(0);
        expect(r[1]).toBeGreaterThan(0);
    });

    test('rising and falling both have a top speed', async ({ page }) => {
        const r = await page.evaluate(() => {
            Object.assign(swallow, { x: 240, y: 300, vy: 0 });
            for (let i = 0; i < 9; i++) flap();
            const up = swallow.vy;
            Object.assign(swallow, { x: 240, y: 20, vy: 5 });
            step(10);
            return [up, swallow.vy, MAX_UP, MAX_FALL];
        });
        expect(r[0]).toBe(-r[2]);
        expect(r[1]).toBe(r[3]);
    });

    test('left and right steer, and letting go coasts to a stop', async ({ page }) => {
        const r = await page.evaluate(() => {
            input.right = true;
            for (let i = 0; i < 20; i++) step(10);
            const going = swallow.vx;
            input.right = false;
            for (let i = 0; i < 60; i++) step(10);
            const stopped = swallow.vx;
            input.left = true;
            step(50);
            return [going, stopped, swallow.vx, swallow.facing];
        });
        expect(r[0]).toBeGreaterThan(0);
        expect(r[1]).toBe(0);
        expect(r[2]).toBeLessThan(0);
        expect(r[3]).toBe(-1);
    });

    test('the sky wraps round from side to side', async ({ page }) => {
        const x = await page.evaluate(() => {
            Object.assign(swallow, { x: 2, y: 60, vx: -MAX_VX });
            input.left = true;
            step(50);
            return swallow.x;
        });
        expect(x).toBeGreaterThan(650);
    });

    test('the swallow cannot fly out of the top of the board', async ({ page }) => {
        const y = await page.evaluate(() => {
            let top = Infinity;
            for (let i = 0; i < 300; i++) { if (i % 5 === 0) flap(); step(10); top = Math.min(top, swallow.y); }
            return top;
        });
        expect(y).toBeGreaterThanOrEqual(16);
    });

    test('it lands on a ledge from above, even at full speed on a slow frame', async ({ page }) => {
        const r = await page.evaluate(() => {
            const l = ledges[0];
            Object.assign(swallow, { x: l.x + l.w / 2, y: l.y - 60, vy: 9 });
            for (let i = 0; i < 6; i++) step(50);
            return [swallow.y + swallow.h / 2, l.y, swallow.vy, swallow.ledge === l];
        });
        expect(r[0]).toBeCloseTo(r[1], 5);
        expect(r[2]).toBe(0);
        expect(r[3]).toBe(true);
    });

    test('it passes up through a ledge from below', async ({ page }) => {
        const above = await page.evaluate(() => {
            const l = ledges[0];
            Object.assign(swallow, { x: l.x + l.w / 2, y: l.y + 40, vy: 0 });
            for (let i = 0; i < 40; i++) { if (i % 8 === 0) flap(); step(10); }
            return swallow.y < l.y;
        });
        expect(above).toBe(true);
    });

    test('a moving ledge carries what stands on it', async ({ page }) => {
        const r = await page.evaluate(() => {
            const n = PLACES.findIndex((p) => p.ledges.some((l) => l[3])) + 1;
            startGame(n);
            waiting = ['raven']; nextBird = 1e9;
            const l = ledges.find((o) => o.swing);
            Object.assign(swallow, { x: l.x + l.w / 2, y: l.y - swallow.h / 2, vx: 0, vy: 0 });
            step(10);
            const before = [l.x, swallow.x];
            for (let i = 0; i < 80; i++) step(10);
            return { ledge: l.x - before[0], bird: swallow.x - before[1] };
        });
        expect(Math.abs(r.ledge)).toBeGreaterThan(10);
        expect(r.bird).toBeCloseTo(r.ledge, 3);
    });
});

test.describe('losing a life', () => {
    test('the water costs a life, and the swallow is back at the nest, sheltered', async ({ page }) => {
        const r = await page.evaluate(() => {
            Object.assign(swallow, { x: 240, y: water - 10, vy: 0.3 });
            for (let i = 0; i < 5; i++) step(10);
            return [lives, state, swallow.shelter > 0, swallow.y + swallow.h / 2 === nestLedge().y];
        });
        expect(r).toEqual([2, 'playing', true, true]);
    });

    test('a sheltered swallow cannot be driven off, and shelter wears out', async ({ page }) => {
        const r = await page.evaluate(() => {
            swallow.shelter = SHELTER_MS;
            const b = addBird('raven', swallow.x, swallow.y - 14);
            b.vx = 0;
            step(10);
            const safe = [lives, birds.length];
            birds.length = 0;
            for (let t = 0; t <= SHELTER_MS; t += 10) step(10);
            return [...safe, swallow.shelter];
        });
        expect(r).toEqual([3, 1, 0]);
    });

    test('a direction key still held goes on steering after a lost life', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        const vx = await page.evaluate(() => { loseLife(); step(50); return swallow.vx; });
        expect(vx).toBeGreaterThan(0);
    });

    test('the last life ends the game', async ({ page }) => {
        expect(await page.evaluate(() => { lives = 1; loseLife(); return [state, lives, won]; })).toEqual(['over', 0, false]);
    });
});

test.describe('meeting a bird', () => {
    /** Puts a bird this far below the swallow, in open sky, and takes one step. */
    const meet = (page, below, kind = 'raven', x = 240) => page.evaluate(([dy, k, at]) => {
        Object.assign(swallow, { x: at, y: 200, vx: 0, vy: 0 });
        addBird(k, acrossWrap(at + 6), 200 + dy);
        step(10);
        return { lives, score, birds: birds.length, eggs: eggs.length, vx: swallow.vx, bird: birds[0] && birds[0].vx };
    }, [below, kind, x]);

    test('from above turns it away, and it drops its egg', async ({ page }) => {
        expect(await meet(page, 16)).toMatchObject({ lives: 3, score: 500, birds: 0, eggs: 1 });
    });

    test('from below costs a life', async ({ page }) => {
        expect(await meet(page, -16)).toMatchObject({ lives: 2, score: 0, birds: 1, eggs: 0 });
    });

    test('at the same height sends both back', async ({ page }) => {
        const r = await meet(page, 2);
        expect(r).toMatchObject({ lives: 3, score: 0, birds: 1 });
        expect(r.vx).toBeLessThan(0);
        expect(r.bird).toBeGreaterThan(0);
    });

    test('works across the seam at the edge of the sky', async ({ page }) => {
        expect(await meet(page, 16, 'raven', 697)).toMatchObject({ score: 500, birds: 0 });
    });

    for (const [kind, points] of [['kite', 750], ['hawk', 1000]]) {
        test(`a ${kind} is worth ${points}`, async ({ page }) => {
            expect((await meet(page, 16, kind)).score).toBe(points);
        });
    }
});

test.describe('the birds', () => {
    test('one starts at a time, away from the swallow, and never more than the place allows', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(5);
            swallow.shelter = 1e9;
            const seen = new Set();
            const near = [];
            let most = 0;
            for (let t = 0; t < 60000; t += 10) {
                step(10);
                for (const b of birds) if (!seen.has(b)) { seen.add(b); near.push(Math.abs(acrossTo(swallow.x, b.x))); }
                most = Math.max(most, birds.length);
            }
            return { most, air: place().air, nearest: Math.min(...near) };
        });
        expect(r.most).toBe(r.air);
        expect(r.nearest).toBeGreaterThanOrEqual(190);
    });

    test('keep out of the water and on the board', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(12);
            let low = -Infinity;
            let wide = true;
            for (let t = 0; t < 60000; t += 10) {
                swallow.shelter = 1e9;
                Object.assign(swallow, { y: nestLedge().y - 16, vy: 0 });
                step(10);
                for (const b of birds) { low = Math.max(low, b.y + b.h / 2 - water); wide = wide && b.x >= 0 && b.x < W; }
            }
            return [low, wide, birds.length];
        });
        expect(r[0]).toBeLessThanOrEqual(0);
        expect(r[1]).toBe(true);
        expect(r[2]).toBeGreaterThan(0);
    });

    test('the kite flies higher than the raven', async ({ page }) => {
        const height = (kind) => page.evaluate((k) => {
            startGame(1); waiting = ['raven']; nextBird = 1e9;
            swallow.shelter = 1e9;
            const b = addBird(k, 100, 150);
            b.boldness = 1;
            let sum = 0;
            for (let t = 0; t < 12000; t += 10) { step(10); if (t >= 4000) sum += b.y; }
            return sum / 800;
        }, kind);
        expect(await height('kite')).toBeLessThan(await height('raven') - 15);
    });
});

test.describe('eggs', () => {
    test('one lying on a ledge is gathered by touching it', async ({ page }) => {
        const r = await page.evaluate(() => {
            const l = ledges[0];
            addEgg(l.x + 20, l.y - EGG_H / 2);
            step(10); step(10);
            const lying = eggs[0].ledge === l;
            Object.assign(swallow, { x: l.x + 20, y: l.y - 16 });
            step(10);
            return [lying, eggs.length, score, gathered];
        });
        expect(r).toEqual([true, 0, 250, 1]);
    });

    test('one caught in the air is worth more, and eggs in a row are worth more still', async ({ page }) => {
        const r = await page.evaluate(() => {
            const got = [];
            for (let i = 0; i < 5; i++) {
                const before = score;
                Object.assign(swallow, { x: 240, y: 200, vy: 0 });
                addEgg(240, 200);
                step(10);
                got.push(score - before);
            }
            return got;
        });
        expect(r).toEqual([500, 750, 1000, 1250, 1250]);
    });

    test('losing a life ends the row', async ({ page }) => {
        const r = await page.evaluate(() => { streak = 3; loseLife(); return streak; });
        expect(r).toBe(0);
    });

    test('one that falls in the water is lost', async ({ page }) => {
        await page.evaluate(() => addEgg(240, water - 30));
        await run(page, 500);
        expect(await page.evaluate(() => [eggs.length, lost, streak])).toEqual([0, 1, 0]);
    });

    test('left lying, it is taken by another raven, which is worth nothing itself', async ({ page }) => {
        const r = await page.evaluate(() => {
            addEgg(100, ledges[1].y - EGG_H / 2);
            swallow.shelter = 1e9;
            let t = 0;
            for (; t < 20000 && eggs.length; t += 10) step(10);
            const b = birds[0];
            swallow.shelter = 0;
            Object.assign(swallow, { x: b.x, y: b.y - 18, vx: 0, vy: 0 });
            step(10);
            return { waited: t >= place().snatch, score, eggs: eggs.length, kind: b.kind };
        });
        expect(r).toEqual({ waited: true, score: 0, eggs: 1, kind: 'raven' });
    });

    test('rides on a moving ledge', async ({ page }) => {
        const r = await page.evaluate(() => {
            const n = PLACES.findIndex((p) => p.ledges.slice(1).some((l) => l[3])) + 1;
            startGame(n); waiting = ['raven']; nextBird = 1e9;
            const l = ledges.slice(1).find((o) => o.swing);
            const e = addEgg(l.x + 30, l.y - EGG_H / 2 - 1);
            for (let i = 0; i < 10; i++) step(10);
            const gap = e.x - l.x;
            for (let i = 0; i < 150; i++) step(10);
            return Math.abs(e.x - l.x - gap);
        });
        expect(r).toBeLessThan(0.01);
    });
});

test.describe('clearing a place', () => {
    const clear = (page, before = '') => page.evaluate((code) => {
        waiting = [];
        eval(code);
        const was = score;
        step(10);
        return { state, bonus: score - was, reached, lives, won };
    }, before);

    test('needs every bird gone and every egg settled', async ({ page }) => {
        expect((await clear(page, 'addEgg(100, 100)')).state).toBe('playing');
        await page.evaluate(() => { eggs.length = 0; step(10); });
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('opens the next place, and pays for losing no eggs', async ({ page }) => {
        expect(await clear(page)).toMatchObject({ state: 'cleared', bonus: 1000, reached: 2 });
    });

    test('pays no bonus when an egg was lost', async ({ page }) => {
        expect(await clear(page, 'lost = 1')).toMatchObject({ state: 'cleared', bonus: 0 });
    });

    test('gives a life after every fourth place', async ({ page }) => {
        await start(page, 4);
        expect((await clear(page)).lives).toBe(4);
    });

    test('the next place begins sheltered, with lives and score kept', async ({ page }) => {
        await page.evaluate(() => { lives = 2; waiting = []; step(10); nextPlace(); });
        expect(await page.evaluate(() => [state, level, lives, score, swallow.shelter > 0, streak, lost])).toEqual(['playing', 2, 2, 1000, true, 0, 0]);
    });

    test('the last place wins the game and pays for the lives left', async ({ page }) => {
        await start(page, 12);
        expect(await clear(page)).toMatchObject({ state: 'over', won: true, bonus: 1000 + 3 * 2000 });
    });
});

test('nothing moves unless the game is being played', async ({ page }) => {
    const r = await page.evaluate(() => { swallow.y = 100; pauseGame(); step(500); return [swallow.y, state]; });
    expect(r).toEqual([100, 'paused']);
});
