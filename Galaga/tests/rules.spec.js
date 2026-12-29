// The rules of the watch: throwing, birds, twigs, the offering, the hours.
const { test, expect } = require('@playwright/test');
const { open, begin, run } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('the hours', () => {
    test('there are twelve, each with its own name, flock and verse', async ({ page }) => {
        const hours = await page.evaluate(() => HOURS);
        expect(hours).toHaveLength(12);
        for (const key of ['name', 'ref', 'verse', 'tip']) expect(hours.every((h) => h[key])).toBe(true);
        expect(new Set(hours.map((h) => h.name)).size).toBe(12);
        expect(new Set(hours.map((h) => h.flock.join('/'))).size).toBe(12);
        expect(hours.every((h) => /^Genesis 1[2-5]:\d+(-\d+)?$/.test(h.ref))).toBe(true);
    });

    test('every flock fits in the sky and is made of known birds', async ({ page }) => {
        const bad = await page.evaluate(() => HOURS.flatMap((h, i) => {
            startGame(i);
            return [h.flock, h.second].flatMap((lines) => {
                loadFlock(lines);
                settleFlock();
                const letters = lines.join('').replaceAll('.', '').length;
                return birds.length !== letters || birds.some((b) => b.x < 0 || b.x + b.w > WIDTH || b.y < 0 || b.y > HEIGHT / 2) ? [lines] : [];
            });
        }));
        expect(bad).toEqual([]);
    });

    test('the birds fly in from outside and all reach their places', async ({ page }) => {
        const seen = await page.evaluate(() => HOURS.map((h, i) => {
            startGame(i);
            nextSwoop = nextTwig = Infinity;
            const outside = birds.every((b) => b.x + b.w <= 0 || b.x >= WIDTH || b.y + b.h <= 0);
            for (let t = 0; t < 8000; t += 16) step(16);
            return outside && birds.every((b) => b.mode === 'resting');
        }));
        expect(seen).toEqual(Array(12).fill(true));
    });

    test('a second flock comes when the first is gone, and it is a different one', async ({ page }) => {
        await begin(page);
        const got = await page.evaluate(() => {
            pieces[2] = false;
            for (const b of birds) b.gone = true;
            step(16);
            return [state, birds.length > 0, birds.every((b) => b.mode === 'coming' && !b.gone), pieces[2]];
        });
        expect(got).toEqual(['running', true, true, false]);
        expect(await page.evaluate(() => HOURS.every((h) => h.second.join('/') !== h.flock.join('/')))).toBe(true);
    });

    test('driving off the last bird clears the hour and opens the next', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { clearSky(); step(16); });
        expect(await page.evaluate(() => [state, hour, reached])).toEqual(['cleared', 0, 2]);
        await page.evaluate(() => nextHour());
        expect(await page.evaluate(() => [state, hour, birds.length > 0, shots.length, twigs.length])).toEqual(['running', 1, true, 0, 0]);
    });

    test('after the twelfth the watch is over, with points for strength left', async ({ page }) => {
        await begin(page, 11);
        const got = await page.evaluate(() => {
            score = 1000;
            lives = 2;
            pieces.fill(false);
            clearSky();
            step(16);
            return [state, score - 1000, 2 * LIFE_POINTS];
        });
        expect(got).toEqual(['won', got[2], got[2]]);
    });
});

test.describe('Abram', () => {
    test('walks both ways and stops at the edges', async ({ page }) => {
        await begin(page);
        const xs = await page.evaluate(() => {
            const out = [abram.x];
            keys.ArrowRight = true; for (let i = 0; i < 10; i++) step(16); out.push(abram.x);
            for (let i = 0; i < 200; i++) step(16); out.push(abram.x);
            keys.ArrowRight = false; keys.a = true;
            for (let i = 0; i < 200; i++) step(16); out.push(abram.x);
            return [...out, WIDTH - abram.w];
        });
        expect(xs[1]).toBeGreaterThan(xs[0]);
        expect(xs[2]).toBe(xs[4]);
        expect(xs[3]).toBe(0);
    });

    test('has at most two pebbles in the air', async ({ page }) => {
        await begin(page);
        expect(await page.evaluate(() => { throwPebble(); throwPebble(); throwPebble(); return shots.length; })).toBe(2);
        await page.evaluate(() => { for (const b of birds) b.y = b.homeY = -500; });
        await page.evaluate(() => { birds.length = 1; birds[0].mode = 'coming'; birds[0].wait = 1e9; });
        await run(page, 1500);
        expect(await page.evaluate(() => shots.length)).toBe(0);
    });

    test('goes on throwing while the key is held', async ({ page }) => {
        await begin(page);
        const thrown = await page.evaluate(() => {
            keys[' '] = true;
            let n = 0;
            let before = 0;
            for (let i = 0; i < 200; i++) { step(16); if (shots.length > before) n++; before = shots.length; }
            return n;
        });
        expect(thrown).toBeGreaterThan(3);
    });

    test('cannot throw unless the watch is on', async ({ page }) => {
        expect(await page.evaluate(() => { throwPebble(); return shots.length; })).toBe(0);
        await begin(page);
        expect(await page.evaluate(() => { pauseGame(); throwPebble(); return shots.length; })).toBe(0);
    });
});

test.describe('birds', () => {
    /** Puts a pebble on a bird and steps once; returns the points it gave. */
    const strike = (page, kind, swooping) => page.evaluate(([k, s]) => {
        const b = birds.find((x) => x.kind === k);
        if (s) swoop(b);
        const before = score;
        shots.push({ x: b.x + b.w / 2 - 3, y: b.y + b.h / 2, w: 6, h: 6 });
        step(1);
        return { points: score - before, gone: b.gone, worth: KINDS[k].points };
    }, [kind, swooping]);

    test('a pebble drives a raven off for its points, double in a swoop', async ({ page }) => {
        await begin(page);
        const still = await strike(page, 'raven', false);
        expect(still).toEqual({ points: still.worth, gone: true, worth: still.worth });
        await begin(page);
        const swooping = await strike(page, 'raven', true);
        expect(swooping.points).toBe(2 * swooping.worth);
    });

    test('a vulture needs two pebbles', async ({ page }) => {
        const h = await page.evaluate(() => HOURS.findIndex((x) => x.flock.join('').includes('v')));
        await begin(page, h);
        const first = await strike(page, 'vulture', false);
        expect(first).toMatchObject({ points: 0, gone: false });
        const second = await strike(page, 'vulture', false);
        expect(second).toMatchObject({ points: second.worth, gone: true });
    });

    test('a pebble strikes one bird only', async ({ page }) => {
        await begin(page);
        const gone = await page.evaluate(() => {
            const [a, b] = birds;
            b.homeX = a.homeX; b.homeY = a.homeY; b.x = a.x; b.y = a.y;
            shots.push({ x: a.x + 10, y: a.y + 8, w: 6, h: 6 });
            step(1);
            return [a, b].filter((x) => x.gone).length;
        });
        expect(gone).toBe(1);
    });

    test('a pebble cannot pass through a bird on a slow frame', async ({ page }) => {
        await begin(page);
        const n = await page.evaluate(() => {
            const b = birds[0];
            birds = [b, birds[birds.length - 1]];
            shots.push({ x: b.x + b.w / 2, y: b.y + b.h + 2, w: 6, h: 6 });
            step(50);
            return birds.filter((x) => x.gone).length;
        });
        expect(n).toBe(1);
    });

    test('the resting flock sways and never comes down', async ({ page }) => {
        await begin(page);
        const range = await page.evaluate(() => {
            const b = birds[0];
            const x = [];
            const y = [];
            for (let i = 0; i < 1000; i++) { step(16); x.push(b.x); y.push(b.y); }
            return { x: Math.max(...x) - Math.min(...x), y: Math.max(...y) - Math.min(...y) };
        });
        expect(range.x).toBeGreaterThan(10);
        expect(range.y).toBeLessThan(30);
    });

    for (const [kind, letter] of [['raven', 'r'], ['kite', 'k'], ['falcon', 'f'], ['vulture', 'v']]) {
        test(`a ${kind} that swoops stays in the field, passes, and flies back to its place`, async ({ page }) => {
            const h = await page.evaluate((l) => HOURS.findIndex((x) => x.flock.join('').includes(l)), letter);
            await begin(page, h);
            const got = await page.evaluate((k) => {
                const mine = birds.filter((b) => b.kind === k);
                const b = mine[0];
                birds = [b, birds.find((x) => x !== b)];
                swoop(b);
                let lowest = 0;
                let inside = true;
                for (let i = 0; i < 900 && b.mode !== 'resting'; i++) {
                    grace = 1000; // nobody is hurt in this test
                    step(16);
                    lowest = Math.max(lowest, b.y);
                    if (b.x < 0 || b.x + b.w > WIDTH) inside = false;
                }
                return { mode: b.mode, inside, low: lowest > abram.y };
            }, kind);
            expect(got).toEqual({ mode: 'resting', inside: true, low: true });
        });
    }

    test('swoops begin by themselves once the flock has gathered', async ({ page }) => {
        const swooped = await page.evaluate(() => {
            seedRng(3);
            startGame(0);
            let early = false;
            for (let t = 0; t < 12000; t += 16) {
                grace = 1000;
                step(16);
                const any = birds.some((b) => b.mode === 'swooping');
                if (any && birds.some((b) => b.mode === 'coming')) early = true;
                if (any) return { early };
            }
            return null;
        });
        expect(swooped).toEqual({ early: false });
    });

    test('the same seed gives the same watch', async ({ page }) => {
        const play = () => page.evaluate(() => {
            seedRng(11);
            startGame(8);
            for (let i = 0; i < 700; i++) { grace = 1000; step(16); }
            return JSON.stringify([birds, twigs, pieces]);
        });
        expect(await play()).toBe(await play());
    });
});

test.describe('strength', () => {
    test('a twig costs one, clears the air and gives a moment of grace', async ({ page }) => {
        await begin(page);
        const got = await page.evaluate(() => {
            const twig = () => twigs.push({ x: abram.x + 8, y: abram.y + 4, w: 6, h: 12 });
            twig();
            step(1);
            const after = [lives, twigs.length, state];
            twig();
            step(1);
            return [...after, lives];
        });
        expect(got).toEqual([2, 0, 'running', 2]);
        await page.evaluate(() => { twigs = []; });
        await run(page, 2000);
        await page.evaluate(() => { twigs.push({ x: abram.x + 8, y: abram.y + 4, w: 6, h: 12 }); step(1); });
        expect(await page.evaluate(() => lives)).toBe(1);
    });

    test('a swooping bird that reaches Abram costs one and turns back', async ({ page }) => {
        await begin(page);
        const got = await page.evaluate(() => {
            const b = birds[0];
            swoop(b);
            b.x = b.swoop.x0 = abram.x;
            b.y = abram.y;
            step(1);
            return [lives, b.mode];
        });
        expect(got).toEqual([2, 'returning']);
    });

    test('with none left the watch ends', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { lives = 1; twigs.push({ x: abram.x + 8, y: abram.y + 4, w: 6, h: 12 }); step(1); });
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
    });
});

test.describe('the offering', () => {
    test('a bird that gets past Abram spoils the nearest piece, not his strength', async ({ page }) => {
        await begin(page);
        const got = await page.evaluate(() => {
            const b = birds[0];
            abram.x = WIDTH - abram.w;
            swoop(b);
            b.x = b.swoop.x0 = 0;
            b.y = HEIGHT - 1;
            b.swoop.t = 0;
            for (let i = 0; i < 10; i++) step(16);
            return [pieces, lives];
        });
        expect(got).toEqual([[false, true, true, true, true], 3]);
    });

    test('pieces kept give points when the hour is done, and are whole again in the next', async ({ page }) => {
        await begin(page);
        const got = await page.evaluate(() => {
            pieces[1] = pieces[3] = false;
            clearSky();
            const before = score;
            step(16);
            const bonus = score - before;
            nextHour();
            return [bonus === 3 * PIECE_POINTS, pieces];
        });
        expect(got).toEqual([true, Array(5).fill(true)]);
    });

    test('keeping all five gives one strength back, never more than three', async ({ page }) => {
        const clear = (strength, spoil) => page.evaluate(([n, s]) => {
            startGame(0);
            lives = n;
            if (s) pieces[0] = false;
            clearSky();
            step(16);
            return lives;
        }, [strength, spoil]);
        expect(await clear(1, false)).toBe(2);
        expect(await clear(1, true)).toBe(1);
        expect(await clear(3, false)).toBe(3);
    });
});

test('the wind carries pebbles aside, only in the hours that have it', async ({ page }) => {
    const drift = (h) => page.evaluate((i) => {
        startGame(i);
        settleFlock();
        birds = birds.slice(0, 1);
        nextSwoop = nextTwig = Infinity;
        for (let k = 0; k < 60; k++) step(16);
        abram.x = WIDTH - abram.w;
        throwPebble();
        const x = shots[0].x;
        for (let k = 0; k < 20; k++) step(16);
        return Math.abs(shots[0].x - x);
    }, h);
    const windy = await page.evaluate(() => HOURS.findIndex((h) => h.wind));
    expect(windy).toBeGreaterThan(0);
    expect(await drift(0)).toBe(0);
    expect(await drift(windy)).toBeGreaterThan(3);
});

test('a pause stops everything', async ({ page }) => {
    await begin(page);
    const same = await page.evaluate(() => {
        swoop(birds[0]);
        throwPebble();
        pauseGame();
        const before = JSON.stringify([birds, shots, score]);
        for (let i = 0; i < 50; i++) step(16);
        const held = before === JSON.stringify([birds, shots, score]);
        resumeGame();
        step(16);
        return [held, before !== JSON.stringify([birds, shots, score])];
    });
    expect(same).toEqual([true, true]);
});

// A plain player: steps out from under what is about to land on him, and
// otherwise stands below the lowest bird and throws.
test('a simple bot can get through every hour', async ({ page }) => {
    test.setTimeout(60_000);
    const cleared = await page.evaluate(() => HOURS.map((h, i) => {
        for (let seed = 1; seed <= 6; seed++) {
            seedRng(seed);
            startGame(i);
            for (let t = 0; t < 180000 && state === 'running'; t += 16) {
                const mid = abram.x + abram.w / 2;
                const near = [...twigs, ...birds.filter((b) => b.mode === 'swooping' && !b.gone)]
                    .filter((o) => o.y > HEIGHT * 0.5 && o.y < abram.y + abram.h && Math.abs(o.x + o.w / 2 - mid) < 30 + o.w / 2)
                    .sort((a, b) => b.y - a.y)[0];
                let goal = mid;
                if (near) {
                    goal = near.x + near.w / 2 < mid ? mid + 60 : mid - 60;
                    if (goal < 20) goal = mid + 90;
                    if (goal > WIDTH - 20) goal = mid - 90;
                } else {
                    const b = birds.filter((x) => !x.gone && x.mode !== 'coming').sort((p, q) => q.y - p.y)[0];
                    if (b) goal = b.x + b.w / 2;
                }
                keys.ArrowLeft = goal < mid - 6;
                keys.ArrowRight = goal > mid + 6;
                keys[' '] = true;
                step(16);
            }
            letGo();
            if (state !== 'over' && state !== 'running') return true;
        }
        return `hour ${i + 1} was not cleared`;
    }));
    expect(cleared).toEqual(Array(12).fill(true));
});
