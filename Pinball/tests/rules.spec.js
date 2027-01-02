// The tables and the physics, with the clock stopped and moved by hand.
const { test, expect } = require('@playwright/test');
const { open, begin } = require('./helpers');

test.beforeEach(async ({ page }) => {
    await open(page);
    await begin(page);
});
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

/** Puts the ball somewhere on a table, moving, and takes `steps` steps. Returns the ball and all that happened. */
const roll = (page, ball, { table = 0, steps = 1, held = {} } = {}) => page.evaluate(([b, t, n, h]) => {
    const r = newRun(t);
    Object.assign(r.ball, { held: false, out: true, vx: 0, vy: 0 }, b);
    Object.assign(r.held, h);
    const did = [];
    for (let i = 0; i < n && !r.ball.held; i++) did.push(step(r));
    return {
        ball: r.ball, score: r.score, lit: r.lit, balls: r.balls,
        bumpers: did.flatMap((d) => d.bumpers), slings: did.flatMap((d) => d.slings), lamps: did.flatMap((d) => d.lamps),
    };
}, [ball, table, steps, held]);

test.describe('the twelve tables', () => {
    test('there are twelve, each with its own name, verse and picture', async ({ page }) => {
        const t = await page.evaluate(() => TABLES);
        expect(t).toHaveLength(12);
        expect(new Set(t.map((x) => x.name)).size).toBe(12);
        for (const x of t) {
            expect(x.ref, x.name).toMatch(/^Psalm \d+:\d+(-\d+)?$/);
            expect(x.verse.length, x.name).toBeGreaterThan(20);
            expect(x.bumpers.length, x.name).toBeGreaterThanOrEqual(3);
            expect(x.lamps.length, x.name).toBeGreaterThanOrEqual(5);
            expect(x.lines.flat().every((i) => x.lamps[i]), `${x.name}: the picture joins real lamps`).toBe(true);
        }
    });

    test('no lamp is hidden, and the ball fits through every gap', async ({ page }) => {
        const faults = await page.evaluate(() => {
            const out = [];
            const apart = (a, b) => {
                let d = Infinity;
                for (let k = 0; k <= 40; k++) {
                    const x = a[0] + (a[2] - a[0]) * k / 40, y = a[1] + (a[3] - a[1]) * k / 40;
                    const n = nearest(x, y, b);
                    d = Math.min(d, Math.hypot(x - n.x, y - n.y));
                }
                return d;
            };
            const frame = [...WALLS, ...SLINGS.flatMap((s) => [s.kick, ...s.back]), [14, 124, 14, 612]].map((w) => [w, RAIL_R]);
            for (const t of TABLES) {
                const own = [
                    ...t.bumpers.map(([x, y, r]) => [[x, y, x + 0.01, y], r]),
                    ...(t.rails || []).map((r) => [r, RAIL_R]),
                ];
                own.forEach((a, i) => [...own.slice(i + 1), ...frame].forEach((b) => {
                    const gap = apart(a[0], b[0]) - a[1] - b[1];
                    if (gap < 2 * BALL_R + 3) out.push(`${t.name}: a gap of ${gap.toFixed(1)}`);
                }));
                t.lamps.forEach(([x, y], i) => [...own, ...frame].forEach((b) => {
                    if (apart([x, y, x + 0.01, y], b[0]) - b[1] < LAMP_R + 2) out.push(`${t.name}: lamp ${i} is covered`);
                }));
            }
            return out;
        });
        expect(faults).toEqual([]);
    });

    test('a modest player lights every lamp of every table', async ({ page }) => {
        test.setTimeout(30_000);
        const never = await page.evaluate(() => {
            const out = [];
            TABLES.forEach((t, ti) => {
                const seen = new Set();
                for (let g = 0; g < 60 && seen.size < t.lamps.length; g++) {
                    const r = newRun(ti, 0, 6);
                    for (let n = 0; n < 240 * 120; n++) {
                        launch(r);
                        const { x, y, vy } = r.ball;
                        const low = vy > 0 && y > 515 && y < 590;
                        r.held.left = low && x > 95 && x < 180;
                        r.held.right = low && x > 180 && x < 262;
                        const did = step(r);
                        did.lamps.forEach((i) => seen.add(i));
                        if (did.end) break;
                    }
                }
                if (seen.size < t.lamps.length) out.push(`${t.name}: ${seen.size} of ${t.lamps.length}`);
            });
            return out;
        });
        expect(never).toEqual([]);
    });
});

test.describe('launching', () => {
    test('every launch, weak or strong, gets out of the lane on to the table', async ({ page }) => {
        const stayed = await page.evaluate(() => {
            const random = Math.random;
            const out = [];
            for (let t = 0; t < TABLES.length; t++) {
                for (let k = 0; k <= 10; k++) {
                    const r = newRun(t);
                    Math.random = () => k / 10;
                    launch(r);
                    Math.random = random;
                    for (let n = 0; n < 240 * 3 && !r.ball.held && !r.ball.out; n++) step(r);
                    if (!r.ball.out) out.push([t, k]);
                }
            }
            return out;
        });
        expect(stayed).toEqual([]);
    });

    test('a held ball stays put, and one in play cannot be launched again', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(0);
            for (let i = 0; i < 100; i++) step(a);
            const y = a.ball.y;
            return [y === LANE.y, launch(a), launch(a)];
        });
        expect(r).toEqual([true, true, false]);
    });

    test('the gate keeps the ball out of the lane once it has left', async ({ page }) => {
        const { ball } = await roll(page, { x: 320, y: 80, vx: 900 }, { steps: 20 });
        expect(ball.x).toBeLessThan(344);
    });

    test('a ball that slips back down the lane is simply launched again', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(0);
            a.ball = { x: LANE.x, y: 575, vx: 0, vy: 100, held: false, out: false };
            for (let i = 0; i < 60; i++) step(a);
            return [a.ball.held, a.balls];
        });
        expect(r).toEqual([true, 3]);
    });
});

test.describe('bumpers, slings and walls', () => {
    test('a bumper scores its points and throws the ball back', async ({ page }) => {
        const r = await roll(page, { x: 110, y: 114, vy: 200 }, { steps: 3 });
        expect(r.bumpers).toEqual([0]);
        expect(r.score).toBe(100);
        expect(r.ball.vy).toBeLessThan(-200);
    });

    test('a sling kicks a ball that runs into it, but not one leaning on it', async ({ page }) => {
        const hard = await roll(page, { x: 92, y: 437, vx: -400 }, { steps: 6 });
        expect(hard.slings).toEqual([0]);
        expect(hard.score).toBe(10);
        expect(hard.ball.vx).toBeGreaterThan(250); // a plain wall would send it back at under 200
        const soft = await roll(page, { x: 88, y: 437, vx: -20 }, { steps: 6 });
        expect(soft.slings).toEqual([]);
    });

    test('the corners of a sling are plain posts', async ({ page }) => {
        const r = await roll(page, { x: 80, y: 392, vx: -500 }, { steps: 20 });
        expect(r.slings).toEqual([]);
        expect(Math.abs(r.ball.vx)).toBeLessThan(400);
    });

    test('the ball is never off the table and never over the speed limit', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            for (let t = 0; t < TABLES.length; t++) {
                const r = newRun(t, 0, 50);
                for (let n = 0; n < 240 * 40; n++) {
                    launch(r);
                    if (n % 40 === 0) { r.held.left = Math.random() < 0.5; r.held.right = Math.random() < 0.5; }
                    step(r);
                    const { x, y, vx, vy, out: free } = r.ball;
                    const ok = x >= 14 && x <= 386 && y >= 14 && y <= 620 && Math.hypot(vx, vy) <= MAX_SPEED + 1 && !(free && x > 344);
                    if (!ok) { out.push([t, x, y, vx, vy]); break; }
                }
            }
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('a ball going down the drain stays in it', async ({ page }) => {
        for (const way of [-1, 1]) {
            const { ball } = await roll(page, { x: 179 + way * 60, y: 585, vx: way * 900 }, { steps: 8 });
            expect(Math.abs(ball.x - 179)).toBeLessThan(89);
        }
    });

    test('left alone, every ball comes down in the end', async ({ page }) => {
        const slow = await page.evaluate(() => {
            const out = [];
            for (let g = 0; g < 360; g++) {
                const r = newRun(g % 12);
                launch(r);
                let n = 0;
                while (!r.ball.held && n < 240 * 60) { step(r); n++; }
                if (!r.ball.held) out.push(g % 12);
            }
            return out;
        });
        expect(slow).toEqual([]);
    });

    test('a ball balanced on a bumper is tapped free', async ({ page }) => {
        const moved = await page.evaluate(() => {
            const r = newRun(0);
            Object.assign(r.ball, { x: 60, y: 300, held: false, out: true });
            r.still = { x: 60, y: 300, time: STUCK_AFTER - DT / 2 };
            r.ball.vy = 0;
            step(r);
            return [r.ball.vx, r.ball.vy];
        });
        expect(Math.abs(moved[0])).toBeGreaterThan(100);
        expect(moved[1]).toBeLessThan(-200);
    });
});

test.describe('flippers', () => {
    test('they swing up when pressed and drop when let go', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(0);
            const tip = () => flipperLine('left', a.lift.left)[3];
            const low = tip();
            a.held.left = true;
            step(a);
            const first = tip();
            for (let i = 0; i < 30; i++) step(a);
            const high = tip();
            a.held.left = false;
            for (let i = 0; i < 30; i++) step(a);
            return [low > FLIPPER.y, first < low && first > high, high < FLIPPER.y, tip() === low, a.lift.right];
        });
        expect(r).toEqual([true, true, true, true, 0]);
    });

    for (const [side, x] of [['left', 135], ['right', 223]]) {
        test(`the ${side} flipper knocks the ball up the table`, async ({ page }) => {
            const { ball } = await roll(page, { x, y: 545 }, { steps: 20, held: { [side]: true } });
            expect(ball.vy).toBeLessThan(-500);
        });
    }

    test('a flipper already raised does not strike', async ({ page }) => {
        const speed = await page.evaluate(() => {
            const a = newRun(0);
            a.held.left = true;
            a.lift.left = 1;
            Object.assign(a.ball, { x: 120, y: 480, vy: 50, held: false, out: true });
            let up = 0;
            for (let i = 0; i < 240; i++) { step(a); up = Math.min(up, a.ball.vy); }
            return up;
        });
        expect(speed).toBeGreaterThan(-200);
    });

    test('a raised flipper cradles the ball for as long as it is held', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(0);
            a.held.left = true;
            a.lift.left = 1;
            Object.assign(a.ball, { x: 110, y: 505, held: false, out: true });
            for (let i = 0; i < 240 * 8; i++) step(a);
            return [a.ball.held, a.balls, Math.hypot(a.ball.vx, a.ball.vy) < 20];
        });
        expect(r).toEqual([false, 3, true]);
    });

    test('the two halves of the machine are alike', async ({ page }) => {
        const [l, r] = await page.evaluate(() => [flipperLine('left', 0.4), flipperLine('right', 0.4)]);
        expect(l[0] + r[0]).toBeCloseTo(358);
        expect(l[2] + r[2]).toBeCloseTo(358);
        expect(l[3]).toBeCloseTo(r[3]);
    });
});

test.describe('lamps and balls', () => {
    test('the ball lights a lamp once, by rolling over it', async ({ page }) => {
        const r = await roll(page, { x: 179, y: 70, vy: 10 }, { steps: 60 });
        expect(r.lamps).toEqual([2]);
        expect(r.lit).toEqual([false, false, true, false, false]);
        expect(r.score).toBe(250);
    });

    const last = (page, table) => page.evaluate((t) => {
        const r = newRun(t, 100, 3);
        r.lit.fill(true);
        r.lit[0] = false;
        const [x, y] = TABLES[t].lamps[0];
        r.ball = { x, y, vx: 0, vy: 0, held: false, out: true };
        const { end } = step(r);
        return { end, score: r.score, next: t < 11 ? nextRun(r) : null };
    }, table);

    test('the last lamp clears the table, and the next one comes with a ball more', async ({ page }) => {
        const r = await last(page, 4);
        expect(r.end).toBe('cleared');
        expect(r.score).toBe(100 + 250 + 5000);
        expect(r.next).toMatchObject({ table: 5, score: r.score, balls: 4 });
        expect(r.next.lit.every((on) => !on)).toBe(true);
    });

    test('the last lamp of the last table wins, with points for the balls in hand', async ({ page }) => {
        const r = await last(page, 11);
        expect(r.end).toBe('won');
        expect(r.score).toBe(100 + 250 + 12000 + 6000);
    });

    test('there are never more than six balls', async ({ page }) => {
        expect(await page.evaluate(() => nextRun(newRun(0, 0, 6)).balls)).toBe(6);
    });

    test('a ball lost soon after the launch comes back, but only once', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(0);
            const drop = (wait) => {
                launch(a);
                a.saver = Math.max(0, a.saver - wait);
                Object.assign(a.ball, { x: 179, y: 612, vx: 0, vy: 500, out: true });
                const { saved = false, lost = false, end = '' } = step(a);
                return [saved, lost, a.balls, a.ball.held, end];
            };
            return [drop(1), drop(1), drop(9), drop(1), drop(1)];
        });
        expect(r).toEqual([
            [true, false, 3, true, ''],
            [false, true, 2, true, ''],
            [false, true, 1, true, ''],
            [true, false, 1, true, ''],
            [false, true, 0, true, 'over'],
        ]);
    });
});
