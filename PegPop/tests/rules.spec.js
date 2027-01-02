// The rules and the storage, without the interface.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open, stored } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('the twelve camps', () => {
    test('each has its own name, verse and board', async ({ page }) => {
        const camps = await page.evaluate(() => CAMPS);
        expect(camps).toHaveLength(12);
        for (const key of ['name', 'verse', 'ref']) expect(new Set(camps.map((c) => c[key])).size, key).toBe(12);
        expect(new Set(camps.map((c) => JSON.stringify(c.pegs))).size).toBe(12);
    });

    test('pegs keep clear of each other, the walls, the launcher and the basket', async ({ page }) => {
        const camps = await page.evaluate(() => CAMPS);
        for (const { name, pegs } of camps) {
            for (const [i, p] of pegs.entries()) {
                expect(p.x, name).toBeGreaterThanOrEqual(30);
                expect(p.x, name).toBeLessThanOrEqual(450);
                expect(p.y, name).toBeGreaterThanOrEqual(150);
                expect(p.y, name).toBeLessThanOrEqual(550);
                for (const q of pegs.slice(i + 1)) {
                    expect(Math.hypot(p.x - q.x, p.y - q.y), `${name} ${p.x},${p.y}`).toBeGreaterThanOrEqual(20);
                }
            }
        }
    });

    test('each has one blue peg and at least six brass ones', async ({ page }) => {
        for (const { name, pegs } of await page.evaluate(() => CAMPS)) {
            const count = (type) => pegs.filter((p) => p.type === type).length;
            expect(count('blue'), name).toBe(1);
            expect(count('brass'), name).toBeGreaterThanOrEqual(6);
            expect(count('blue') + count('brass') + count('wood'), name).toBe(pegs.length);
        }
    });

    test('Elim has twelve wells and seventy palm trees', async ({ page }) => {
        const pegs = await page.evaluate(() => CAMPS.find((c) => c.name === 'Elim').pegs);
        expect(pegs.filter((p) => p.type === 'brass')).toHaveLength(12);
        expect(pegs.filter((p) => p.type !== 'brass')).toHaveLength(70);
    });

    test('a careful player clears every one with balls to spare; a careless one does not', async ({ page }) => {
        test.setTimeout(60_000);
        const results = await page.evaluate(() => {
            const copy = (r) => ({ ...r, pegs: [...r.pegs], basket: { ...r.basket } });
            const shoot = (r, angle) => {
                setAim(r, angle);
                fire(r);
                let end = null;
                while (r.ball) end = (step(r) || {}).end || end;
                return end;
            };
            // Tries many aims and takes the one that gathers the most brass.
            const careful = (r) => {
                let bestAim = 0;
                let most = -1;
                for (let a = -1.2; a <= 1.2; a += 0.04) {
                    const t = copy(r);
                    shoot(t, a);
                    const worth = brassLeft(r) - brassLeft(t) + (t.balls - r.balls) * 0.5;
                    if (worth > most) { most = worth; bestAim = a; }
                }
                return bestAim;
            };
            const careless = (r, n) => Math.sin(n * 7.3) * 0.9;
            const play = (camp, choose) => {
                const r = newRun(camp);
                for (let n = 0; ; n++) {
                    const end = shoot(r, choose(r, n));
                    if (end) return { end, balls: r.balls, left: brassLeft(r) };
                }
            };
            return CAMPS.map((c, i) => ({ name: c.name, careful: play(i, careful), careless: play(i, careless) }));
        });
        for (const [i, r] of results.entries()) {
            expect(r.careful.end, r.name).toBe(i === 11 ? 'won' : 'cleared');
            expect(r.careful.balls, r.name).toBeGreaterThanOrEqual(1);
        }
        expect(results.filter((r) => r.careless.end === 'over').length).toBeGreaterThanOrEqual(9);
    });
});

test.describe('aiming and firing', () => {
    test('a camp starts with ten balls, aimed straight down', async ({ page }) => {
        const r = await page.evaluate(() => newRun(3));
        expect(r).toMatchObject({ camp: 3, score: 0, balls: 10, aim: 0, ball: null });
    });

    test('the launcher stops at its limits', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = newRun(0);
            setAim(r, 9);
            const right = r.aim;
            setAim(r, -9);
            return [right, r.aim];
        })).toEqual([1.2, -1.2]);
    });

    test('firing spends a ball, and only one flies at a time', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = newRun(0);
            return [fire(r), r.balls, fire(r), r.balls];
        })).toEqual([true, 9, false, 9]);
    });

    test('nothing fires without a ball in hand', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = newRun(0);
            r.balls = 0;
            return [fire(r), r.ball];
        })).toEqual([false, null]);
    });

    test('the ball really passes through the point aimed at', async ({ page }) => {
        const misses = await page.evaluate(() => {
            const out = [];
            for (const [x, y] of [[240, 300], [150, 250], [360, 320], [60, 480], [420, 500], [235, 200]]) {
                const r = newRun(0);
                r.pegs = [];
                aimAt(r, x, y);
                fire(r);
                let near = Infinity;
                while (r.ball) {
                    near = Math.min(near, Math.hypot(r.ball.x - x, r.ball.y - y));
                    step(r);
                }
                out.push(near);
            }
            return out;
        });
        for (const near of misses) expect(near).toBeLessThan(5);
    });

    test('pointing beside or above the launcher turns it as far as it goes', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = newRun(0);
            aimAt(r, 470, 10);
            const right = r.aim;
            aimAt(r, -300, 40);
            return [right, r.aim];
        })).toEqual([1.2, -1.2]);
    });
});

test.describe('the flight of the ball', () => {
    // Runs one step on an empty board (or with `pegs`) from the ball given.
    const once = (page, ball, pegs = []) => page.evaluate(([b, list]) => {
        const r = newRun(0);
        r.pegs = [...list, { id: 99, x: 30, y: 150, type: 'brass' }].map((p, id) => ({ id, ...p }));
        r.basket.x = 0;
        r.ball = { age: 0, vx: 0, vy: 0, ...b };
        const events = step(r);
        return { ball: r.ball, score: r.score, balls: r.balls, pegs: r.pegs.length - 1, events };
    }, [ball, pegs]);

    test('gravity pulls it down', async ({ page }) => {
        const { ball } = await once(page, { x: 240, y: 300 });
        expect(ball.vy).toBeGreaterThan(0);
        expect(ball.x).toBe(240);
    });

    test('walls and ceiling send it back a little slower', async ({ page }) => {
        const left = (await once(page, { x: 6, y: 300, vx: -200 })).ball;
        expect(left.vx).toBeCloseTo(170);
        const right = (await once(page, { x: 474, y: 300, vx: 200 })).ball;
        expect(right.vx).toBeCloseTo(-170);
        const top = (await once(page, { x: 240, y: 6, vy: -200 })).ball;
        expect(top.vy).toBeGreaterThan(100);
        expect(top.vy).toBeLessThan(200);
    });

    for (const [type, points, balls] of [['wood', 10, 10], ['brass', 100, 10], ['blue', 50, 11]]) {
        test(`a ${type} peg pops, bounces the ball and scores ${points}`, async ({ page }) => {
            const r = await once(page, { x: 240, y: 288, vy: 300 }, [{ x: 240, y: 300, type }]);
            expect(r).toMatchObject({ pegs: 0, score: points, balls });
            expect(r.ball.vy).toBeLessThan(0);
            expect(Math.abs(r.ball.vy)).toBeLessThan(300);
            expect(Math.hypot(r.ball.x - 240, r.ball.y - 300)).toBeCloseTo(15);
            expect(r.events.hits).toHaveLength(1);
        });
    }

    test('a peg passed wide of stays where it is', async ({ page }) => {
        expect(await once(page, { x: 256, y: 300, vy: 10 }, [{ x: 240, y: 300, type: 'wood' }]))
            .toMatchObject({ pegs: 1, score: 0, events: null });
    });

    test('a ball past the floor is lost; one in the basket comes back', async ({ page }) => {
        const lost = await once(page, { x: 300, y: 650, vy: 100 });
        expect(lost).toMatchObject({ ball: null, balls: 10, events: { shot: 'lost', end: null } });
        const caught = await once(page, { x: 35, y: 612, vy: 100 });
        expect(caught).toMatchObject({ ball: null, balls: 11, score: 0, events: { shot: 'caught', end: null } });
    });

    test('a shot that never comes down is ended after twenty seconds', async ({ page }) => {
        expect((await once(page, { x: 240, y: 300, age: 20 })).events.shot).toBe('lost');
    });

    test('the basket goes to and fro inside the walls', async ({ page }) => {
        const xs = await page.evaluate(() => {
            const r = newRun(11);
            return Array.from({ length: 3000 }, () => { step(r); return r.basket.x; });
        });
        expect(Math.min(...xs)).toBe(0);
        expect(Math.max(...xs)).toBe(480 - 70);
    });
});

test.describe('the end of a shot', () => {
    const finish = (page, camp, balls, brass) => page.evaluate(([c, b, left]) => {
        const r = newRun(c);
        r.pegs = left ? r.pegs : [];
        r.balls = b;
        r.ball = { x: 300, y: 700, vx: 0, vy: 0, age: 1 };
        r.basket.x = 0;
        return { end: step(r).end, score: r.score };
    }, [camp, balls, brass]);

    test('brass and balls left: aim again', async ({ page }) => {
        expect(await finish(page, 0, 3, true)).toEqual({ end: null, score: 0 });
    });
    test('no brass left: the camp is cleared, 250 for each ball in hand', async ({ page }) => {
        expect(await finish(page, 0, 3, false)).toEqual({ end: 'cleared', score: 750 });
    });
    test('the last brass with the last ball still clears the camp', async ({ page }) => {
        expect(await finish(page, 4, 0, false)).toEqual({ end: 'cleared', score: 0 });
    });
    test('the twelfth camp wins the game', async ({ page }) => {
        expect(await finish(page, 11, 2, false)).toEqual({ end: 'won', score: 500 });
    });
    test('no balls left: the run is over', async ({ page }) => {
        expect(await finish(page, 0, 0, true)).toEqual({ end: 'over', score: 0 });
    });
});

test.describe('what the browser remembers', () => {
    test('the list keeps five, best first, the older ahead among equals', async ({ page }) => {
        const places = await page.evaluate(() => [300, 100, 200, 300, 50, 40, 60, 0].map((s, i) => addScore(`P${i}`, s, 1)));
        expect(places).toEqual([0, 1, 1, 1, 4, -1, 4, -1]);
        expect((await stored(page, KEYS.scores)).map((s) => `${s.name} ${s.score}`))
            .toEqual(['P0 300', 'P3 300', 'P2 200', 'P1 100', 'P6 60']);
    });

    test('names are trimmed, and never empty', async ({ page }) => {
        expect(await page.evaluate(() => ['  Mary   Ann ', '', '   ', 'x'.repeat(40), '😀'.repeat(20)].map(cleanName)))
            .toEqual(['Mary Ann', 'Camper', 'Camper', 'x'.repeat(12), '😀'.repeat(12)]);
    });

    test('spoiled storage is ignored', async ({ page }) => {
        const bad = ['{', 'null', '7', '[null,{"name":3,"score":5,"camp":1}]', '[{"name":"a","score":-5,"camp":1}]', '[{"name":"a","score":5,"camp":40}]'];
        for (const text of bad) {
            const got = await page.evaluate(([k, t]) => {
                for (const key of Object.values(k)) localStorage.setItem(key, t);
                return [loadScores(), loadRun(), loadReached()];
            }, [KEYS, text]);
            expect(got[0], text).toEqual([]);
            expect(got[1], text).toBeNull();
            expect(got[2], text).toBeGreaterThanOrEqual(1);
            expect(got[2], text).toBeLessThanOrEqual(12);
        }
    });

    test('a run in flight comes back exactly as it was, and lands the same way', async ({ page }) => {
        const [there, back] = await page.evaluate(() => {
            const r = newRun(5, 1234);
            aimAt(r, 200, 300);
            fire(r);
            while (r.pegs.length === CAMPS[5].pegs.length) step(r);
            saveRun(r);
            const copy = loadRun();
            const land = (x) => { while (x.ball) step(x); return JSON.stringify(x); };
            return [land(r), land(copy)];
        });
        expect(back).toBe(there);
    });

    test('a saved run that breaks the rules is ignored', async ({ page }) => {
        const got = await page.evaluate(() => {
            const good = () => { saveRun(newRun(2)); return JSON.parse(localStorage.getItem(SAVE_KEY)); };
            const tries = [{}, { camp: 12 }, { camp: -1 }, { score: 1.5 }, { balls: 0 }, { balls: 'x' }, { pegs: [] }, { pegs: [0, 0] },
                { pegs: [999] }, { aim: null }, { aim: 3 }, { basket: null }, { basket: { x: 900, dir: 1 } }, { ball: { x: 1 } },
                { ball: { x: 240, y: 9999, vx: 0, vy: 0, age: 0 } }];
            return tries.map((change) => {
                localStorage.setItem(SAVE_KEY, JSON.stringify({ ...good(), ...change }));
                return loadRun() !== null;
            });
        });
        expect(got).toEqual([true, ...Array(14).fill(false)]);
    });

    test('an old best score still counts as the best', async ({ page }) => {
        expect(await page.evaluate(() => { localStorage.setItem('pegpop-best', '4200'); return loadBest(); })).toBe(4200);
        await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEYS.scores, JSON.stringify(five)]);
        expect(await page.evaluate(() => loadBest())).toBe(9000);
    });

    test('the game works on when the browser refuses storage', async ({ page }) => {
        expect(await page.evaluate(() => {
            Storage.prototype.setItem = () => { throw new Error('full'); };
            addScore('Ann', 500, 2);
            return loadScores();
        })).toEqual([{ name: 'Ann', score: 500, camp: 2 }]);
    });
});
