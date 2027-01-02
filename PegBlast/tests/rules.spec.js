// The rules, the twelve boards and storage, without the picture.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open, stored } = require('./helpers');

test.describe('the twelve calls', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('each has its own name, verse and board', async ({ page }) => {
        const calls = await page.evaluate(() => CALLS.map(({ name, verse, ref, pegs }) => ({ name, verse, ref, board: JSON.stringify(pegs) })));
        expect(calls).toHaveLength(12);
        for (const key of ['name', 'verse', 'ref', 'board']) expect(new Set(calls.map((c) => c[key])).size, key).toBe(12);
        for (const { ref } of calls) expect(ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
    });

    test('pegs keep clear of each other, the walls, the horn and the bucket', async ({ page }) => {
        const bad = await page.evaluate(() => CALLS.flatMap(({ name, pegs }) => {
            const out = [];
            pegs.forEach((p, i) => {
                if (p.x < 2 * BALL_R + PEG_R || p.x > W - 2 * BALL_R - PEG_R) out.push(`${name}: wall ${p.x},${p.y}`);
                if (p.y < HORN.y + 110 || p.y > BUCKET.y - 50) out.push(`${name}: height ${p.x},${p.y}`);
                for (const q of pegs.slice(i + 1)) {
                    if (Math.hypot(p.x - q.x, p.y - q.y) < 2 * PEG_R + 4) out.push(`${name}: ${p.x},${p.y} meets ${q.x},${q.y}`);
                }
            });
            return out;
        }));
        expect(bad).toEqual([]);
    });

    test('each has twelve gold pegs among at least twenty silver, always the same ones', async ({ page }) => {
        const count = () => page.evaluate(() => CALLS.map(({ pegs }) => [
            pegs.filter((p) => p.type === 'gold').map((p) => p.id),
            pegs.filter((p) => p.type === 'silver').length,
        ]));
        const first = await count();
        for (const [gold, silver] of first) {
            expect(gold).toHaveLength(12);
            expect(silver).toBeGreaterThanOrEqual(20);
        }
        await page.reload();
        expect(await count()).toEqual(first);
    });

    test('every gold peg can still be rung when it is the last peg standing', async ({ page }) => {
        const safe = await page.evaluate(() => CALLS.flatMap(({ name, pegs }, n) => pegs.filter((p) => p.type === 'gold').filter((p) => {
            const r = newRun(n);
            r.pegs = [{ ...p, lit: false }];
            aimAt(r, p.x, p.y);
            fire(r);
            for (let i = 0; i < 240 * 5 && r.ball; i++) if (step(r)?.hits.length) return false;
            return true;
        }).map((p) => `${name}: ${p.x},${p.y}`)));
        expect(safe).toEqual([]);
    });

    test('a careful player answers every one; a careless one rarely does', async ({ page }) => {
        test.setTimeout(60_000);
        const result = await page.evaluate(() => {
            const copy = (r) => ({ ...r, pegs: r.pegs.map((p) => ({ ...p })), bucket: { ...r.bucket } });
            const shot = (r, aim) => {
                setAim(r, aim);
                fire(r);
                for (let e = null; ;) { e = step(r); if (e && e.shot) return e.end; }
            };
            // Best is gold, then a ball kept; a shot that lights nothing is never worth it.
            const value = (t, r) => (t.pegs.length === r.pegs.length ? -1000 : -20 * goldLeft(t) - t.pegs.length * 0.5 + 8 * t.balls);
            let seed = 7;
            const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
            return CALLS.map((_, n) => {
                let r = newRun(n);
                let end = null;
                while (!end) {
                    let best = null;
                    for (let i = 0; i < 61; i++) {
                        const t = copy(r);
                        const how = shot(t, (i / 30 - 1) * 1.1);
                        if (!best || value(t, r) > value(best.t, r)) best = { t, how };
                    }
                    r = best.t;
                    end = best.how;
                }
                let careless = 0;
                for (let g = 0; g < 10; g++) {
                    const c = newRun(n);
                    let how = null;
                    while (!how) how = shot(c, (chance() * 2 - 1) * 1.1);
                    if (how !== 'over') careless++;
                }
                return { end, balls: r.balls, careless };
            });
        });
        for (const [n, { end }] of result.entries()) expect(end, `call ${n + 1}`).toBe(n === 11 ? 'won' : 'cleared');
        expect(result.reduce((sum, r) => sum + r.careless, 0), 'careless wins of 120').toBeLessThan(25);
    });
});

test.describe('aiming and firing', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a call starts with ten balls, aimed straight down', async ({ page }) => {
        expect(await page.evaluate(() => { const r = newRun(2, 50); return [r.balls, r.aim, r.score, r.ball]; })).toEqual([10, 0, 50, null]);
    });

    test('the horn stops at 75 degrees either way', async ({ page }) => {
        const [left, right] = await page.evaluate(() => [-9, 9].map((a) => { const r = newRun(); setAim(r, a); return r.aim; }));
        expect(right).toBeCloseTo((75 * Math.PI) / 180);
        expect(left).toBeCloseTo(-right);
    });

    test('firing spends a ball, and only one flies at a time', async ({ page }) => {
        expect(await page.evaluate(() => { const r = newRun(); return [fire(r), r.balls, fire(r), r.balls]; })).toEqual([true, 9, false, 9]);
    });

    test('nothing fires without a ball in hand', async ({ page }) => {
        expect(await page.evaluate(() => { const r = newRun(); r.balls = 0; return [fire(r), r.ball]; })).toEqual([false, null]);
    });

    test('the ball really passes through the point aimed at', async ({ page }) => {
        const misses = await page.evaluate(() => [[100, 300], [320, 400], [500, 250], [420, 600], [60, 560]].map(([x, y]) => {
            const r = newRun();
            r.pegs = [];
            aimAt(r, x, y);
            fire(r);
            let near = Infinity;
            for (let i = 0; i < 700 && r.ball; i++) { near = Math.min(near, Math.hypot(r.ball.x - x, r.ball.y - y)); step(r); }
            return near;
        }));
        for (const miss of misses) expect(miss).toBeLessThan(5);
    });

    test('pointing beside or above the horn turns it as far as it goes', async ({ page }) => {
        const [l, r, limit] = await page.evaluate(() => {
            const at = (x, y) => { const g = newRun(); aimAt(g, x, y); return g.aim; };
            return [at(0, 10), at(640, 48), AIM_LIMIT];
        });
        expect(l).toBeCloseTo(-limit, 2);
        expect(r).toBeCloseTo(limit, 2);
    });
});

test.describe('the flight of a ball', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            /** A run with these pegs, [x, y, type, lit], and a ball in flight. */
            window.scene = (ball, pegs = []) => {
                const r = newRun();
                r.pegs = pegs.map(([x, y, type = 'silver', lit = false], id) => ({ x, y, type, lit, id }));
                r.balls = 5;
                r.ball = { vx: 0, vy: 0, age: 0, rest: { x: ball.x, y: ball.y, age: 0 }, ...ball };
                return r;
            };
            window.until = (r, done, limit = 240 * 25) => {
                const seen = [];
                for (let i = 0; i < limit; i++) { const e = step(r); if (e) seen.push(e); if (done(e, r)) break; }
                return seen;
            };
        });
    });

    test('walls and ceiling send it back a little slower', async ({ page }) => {
        const [left, right, top] = await page.evaluate(() => [
            { x: 9, y: 300, vx: -400 }, { x: W - 9, y: 300, vx: 400 }, { x: 300, y: 9, vy: -400 },
        ].map((b) => { const r = scene(b); step(r); return r.ball; }));
        expect(left.vx).toBeCloseTo(340);
        expect(right.vx).toBeCloseTo(-340);
        expect(top.vy).toBeGreaterThan(300);
    });

    test('its speed has a limit', async ({ page }) => {
        expect(await page.evaluate(() => { const r = scene({ x: 300, y: 300, vx: 5000, vy: 5000 }); step(r); return Math.hypot(r.ball.vx, r.ball.vy); })).toBeLessThanOrEqual(1150.01);
    });

    test('a struck peg lights, scores once, and stands until the shot ends', async ({ page }) => {
        const got = await page.evaluate(() => {
            const farGold = Array.from({ length: GOLD }, () => [500, 5000, 'gold']); // so nothing is multiplied
            const r = scene({ x: 300, y: 260, vy: 200 }, [[300, 300], ...farGold]);
            until(r, (e) => e && e.hits.length);
            const lit = [r.score, r.pegs.length, r.pegs[0].lit, r.ball.vy < 0];
            Object.assign(r.ball, { x: 300, y: 281, vx: 0, vy: 200 }); // and again
            until(r, () => r.ball.vy < 0, 20);
            return [...lit, r.score, r.ball.vy < 0];
        });
        expect(got).toEqual([10, 13, true, true, 10, true]);
    });

    test('lit pegs go when the ball is lost; the rest stay', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = scene({ x: 400, y: H, vy: 500 }, [[300, 300, 'silver', true], [350, 300, 'gold', true], [400, 300, 'gold']]);
            const seen = until(r, () => !r.ball);
            return [r.pegs.map((p) => p.id), seen.at(-1).shot, seen.at(-1).end];
        });
        expect(got).toEqual([[2], 'lost', null]);
    });

    test('the multiplier climbs as gold pegs ring, and counts for each peg', async ({ page }) => {
        const got = await page.evaluate(() => [1, 3, 4, 7, 8, 10, 11, 12].map((gold) => {
            const r = scene({ x: 300, y: 285 }, Array.from({ length: GOLD - gold + 1 }, (_, i) => [300 + i * 25, 300 + i, 'gold']));
            r.ball.vy = 100;
            step(r);
            return [gold, multiplier(r), r.score];
        }));
        expect(got).toEqual([[1, 1, 100], [3, 1, 100], [4, 2, 200], [7, 2, 200], [8, 3, 300], [10, 3, 300], [11, 5, 500], [12, 10, 1000]]);
    });

    test('a ball at rest on lit pegs is let through long before the shot runs out', async ({ page }) => {
        const age = await page.evaluate(() => {
            const r = scene({ x: 300, y: 270 }, [[287, 300], [313, 300], [50, 300, 'gold']]);
            let last = 0;
            until(r, () => { if (r.ball) last = r.ball.age; return !r.ball; });
            return last;
        });
        expect(age).toBeLessThan(8);
    });

    test('a shot straight down does not bounce on one spot', async ({ page }) => {
        const seconds = await page.evaluate(() => CALLS.map((_, n) => {
            const r = newRun(n);
            fire(r);
            let steps = 0;
            until(r, () => { steps++; return !r.ball; });
            return steps * DT;
        }));
        expect(Math.max(...seconds)).toBeLessThan(8);
    });

    test('a shot that never comes down is ended after twenty seconds', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = scene({ x: 300, y: 300, age: 20 });
            return step(r).shot;
        })).toBe('lost');
    });

    test('the bucket gives back a ball that falls in at the top, not one that comes in at the side', async ({ page }) => {
        const got = await page.evaluate(() => {
            const play = (ball) => {
                const r = scene(ball, [[50, 300, 'gold']]);
                r.bucket = { x: 320, dir: 1 };
                const seen = until(r, () => !r.ball);
                return [seen.at(-1).shot, r.balls];
            };
            return [play({ x: 320, y: BUCKET.y - 30, vy: 300 }), play({ x: 255, y: BUCKET.y + 4, vx: 700, vy: 50 })];
        });
        expect(got).toEqual([['caught', 6], ['lost', 5]]);
    });

    test('the bucket goes to and fro inside the walls, faster at each call', async ({ page }) => {
        const [first, last] = await page.evaluate(() => [0, 11].map((n) => {
            const r = newRun(n);
            let turns = 0;
            let { dir } = r.bucket;
            for (let i = 0; i < 240 * 30; i++) {
                step(r);
                if (r.bucket.x < BUCKET.w / 2 || r.bucket.x > W - BUCKET.w / 2) return 'out';
                if (r.bucket.dir !== dir) { dir = r.bucket.dir; turns++; }
            }
            return turns;
        }));
        expect(first).toBeGreaterThan(5);
        expect(last).toBeGreaterThan(first);
    });

    test('how a shot ends', async ({ page }) => {
        const end = (call, balls, pegs) => page.evaluate(([n, b, list]) => {
            const r = scene({ x: 400, y: H, vy: 500 }, list);
            Object.assign(r, { call: n, balls: b });
            return [until(r, () => !r.ball).at(-1).end, r.score];
        }, [call, balls, pegs]);
        const gold = [[300, 300, 'gold']];
        const litGold = [[300, 300, 'gold', true], [200, 300]];
        expect(await end(0, 3, gold)).toEqual([null, 0]);
        expect(await end(0, 0, gold)).toEqual(['over', 0]);
        expect(await end(0, 3, litGold)).toEqual(['cleared', 1500]);
        expect(await end(0, 0, litGold)).toEqual(['cleared', 0]);
        expect(await end(11, 1, litGold)).toEqual(['won', 500]);
    });
});

test.describe('what the browser remembers', () => {
    test('the list keeps five, best first, the older ahead among equals', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        expect(await page.evaluate(() => [addScore('New', 70000, 9), addScore('Low', 10, 1), addScore('None', 0, 1)])).toEqual([3, -1, -1]);
        expect((await stored(page, KEYS.scores)).map((s) => s.name)).toEqual(['Player 1', 'Player 2', 'Player 3', 'New', 'Player 4']);
    });

    test('names are trimmed, and never empty', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => ['  a   b ', '', 'abcdefghijklmnop', null].map(cleanName))).toEqual(['a b', 'Trumpeter', 'abcdefghijkl', 'Trumpeter']);
    });

    test('spoiled storage is ignored', async ({ page }) => {
        await open(page, {
            [KEYS.scores]: [null, { name: 'Ok', score: 5, call: 1 }, { name: 'Bad', score: '9', call: 1 }, { name: 'Far', score: 9, call: 13 }],
            [KEYS.reached]: '99', [KEYS.save]: '{oops', [KEYS.oldBest]: 'x',
        });
        expect(await page.evaluate(() => [loadScores(), loadReached(), loadRun(), loadBest()])).toEqual([[{ name: 'Ok', score: 5, call: 1 }], 12, null, 5]);
        expect(page.gameErrors).toEqual([]);
    });

    test('a run in flight comes back exactly as it was, and lands the same way', async ({ page }) => {
        await open(page);
        const [a, b] = await page.evaluate(() => {
            const r = newRun(4, 120);
            setAim(r, 0.13);
            fire(r);
            while (!r.pegs.some((p) => p.lit)) step(r);
            saveRun(r);
            const s = loadRun();
            for (const x of [r, s]) while (x.ball) step(x);
            return [r, s];
        });
        expect(b).toEqual(a);
    });

    test('a saved run that breaks the rules is ignored', async ({ page }) => {
        await open(page);
        const taken = await page.evaluate((key) => {
            const good = () => { const r = newRun(1); fire(r); step(r); saveRun(r); return JSON.parse(localStorage.getItem(key)); };
            const spoil = [
                (s) => { s.call = 12; }, (s) => { s.score = -1; }, (s) => { s.balls = 1.5; }, (s) => { s.aim = 3; },
                (s) => { s.pegs = [0, 0]; }, (s) => { s.pegs = [999]; }, (s) => { s.pegs = 'all'; }, (s) => { s.lit = [999]; }, (s) => { delete s.lit; },
                (s) => { s.ball.x = null; }, (s) => { delete s.ball.rest; }, (s) => { s.bucket = null; }, (s) => { s.bucket.dir = 5; },
                (s) => { s.ball = null; s.balls = 0; }, (s) => { s.ball = null; s.pegs = []; }, (s) => { s.ball = null; s.lit = [0]; },
            ];
            good();
            const whole = loadRun() !== null;
            return [whole, spoil.map((f) => { const s = good(); f(s); localStorage.setItem(key, JSON.stringify(s)); return loadRun(); }).filter(Boolean).length];
        }, KEYS.save);
        expect(taken).toEqual([true, 0]);
    });

    test('an old best score still counts as the best', async ({ page }) => {
        await open(page, { [KEYS.oldBest]: '4321' });
        await expect(page.locator('#best')).toHaveText('4321');
        expect(await page.evaluate(() => loadScores())).toEqual([]);
    });

    test('the game works on when the browser refuses storage', async ({ page }) => {
        await page.addInitScript(() => {
            for (const f of ['getItem', 'setItem', 'removeItem']) Storage.prototype[f] = () => { throw new Error('refused'); };
        });
        page.gameErrors = [];
        page.on('pageerror', (e) => page.gameErrors.push(e.message));
        await page.goto(require('./helpers').GAME_URL);
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => { addScore('Asaph', 50, 1); return loadScores()[0].name; })).toBe('Asaph');
        expect(page.gameErrors).toEqual([]);
    });
});
