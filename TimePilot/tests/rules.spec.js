// The rules, tested through the engine with the clock stopped.
const { test, expect } = require('@playwright/test');
const { open, begin, field } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('the twelve meadows', () => {
    test('each has a name, a verse, and is no easier than the one before', async ({ page }) => {
        const meadows = await page.evaluate(() => MEADOWS.map((m) => ({ ...m, points: FOES[m.foe].points })));
        expect(meadows).toHaveLength(12);
        expect(new Set(meadows.map((m) => m.name)).size).toBe(12);
        meadows.forEach((m, i) => {
            expect(m.verse, m.name).toBeTruthy();
            expect(m.ref, m.name).toMatch(/^(\d )?[A-Z][a-z]+( of Solomon)? \d+:\d+$/);
            if (!i) return;
            const last = meadows[i - 1];
            expect(m.speed, m.name).toBeGreaterThan(last.speed);
            expect(m.speed, `${m.name}: the bee can get away`).toBeLessThan(150);
            expect(m.gustGap, m.name).toBeLessThanOrEqual(last.gustGap);
            for (const k of ['most', 'quota', 'points']) expect(m[k], `${k} of ${m.name}`).toBeGreaterThanOrEqual(last[k]);
        });
    });

    test('every kind of foe is met, worth 100 to 500', async ({ page }) => {
        const kinds = await page.evaluate(() => [...new Set(MEADOWS.map((m) => m.foe))].map((k) => FOES[k].points));
        expect(kinds).toEqual([100, 200, 300, 400, 500]);
    });
});

test.describe('flight', () => {
    test('the bee always flies forward at one speed, whatever way it points', async ({ page }) => {
        await field(page);
        const moves = await page.evaluate(() => [0, 1, Math.PI, -2].map((h) => {
            Object.assign(bee, { x: 0, y: 0, heading: h });
            for (let i = 0; i < 120; i++) step(DT);
            return [Math.hypot(bee.x, bee.y), Math.cos(Math.atan2(bee.y, bee.x) - h)];
        }));
        for (const [far, along] of moves) {
            expect(far).toBeCloseTo(150, 1);
            expect(along).toBeCloseTo(1, 5);
        }
    });

    test('turning left and right', async ({ page }) => {
        await field(page);
        const turned = await page.evaluate(() => [-1, 1].map((way) => {
            bee.heading = 0;
            steer.turn = way;
            for (let i = 0; i < 60; i++) step(DT);
            return bee.heading;
        }));
        expect(turned[0]).toBeCloseTo(-1.3, 3);
        expect(turned[1]).toBeCloseTo(1.3, 3);
    });

    test('a finger turns it the short way round, no faster than the keys, and it settles there', async ({ page }) => {
        await field(page);
        const [early, late] = await page.evaluate(() => {
            bee.heading = 3;
            steer.aim = -3; // the short way is on past π
            step(DT);
            const first = bee.heading - 3;
            for (let i = 0; i < 120; i++) step(DT);
            return [first, bee.heading];
        });
        expect(early).toBeCloseTo(2.6 / 120, 5);
        expect(late).toBeCloseTo(-3, 5);
    });

    test('keys come before a finger', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            bee.heading = 0;
            steer.aim = 1;
            steer.turn = -1;
            step(DT);
            return bee.heading;
        })).toBeLessThan(0);
    });
});

test.describe('pollen', () => {
    test('leaves the front of the bee along its heading', async ({ page }) => {
        await field(page);
        const p = await page.evaluate(() => { bee.heading = 0; throwPollen(); return pollen[0]; });
        expect(p).toMatchObject({ x: 14, y: 0, vx: 430 });
        expect(p.vy).toBeCloseTo(0);
    });

    test('holding throws again and again, with a pause between and six in the air at most', async ({ page }) => {
        await field(page);
        const seen = await page.evaluate(() => {
            steer.pollen = true;
            let most = 0;
            let thrown = 0;
            let last = 0;
            for (let i = 0; i < 120; i++) {
                step(DT);
                if (pollen.length > last) thrown++;
                last = pollen.length;
                most = Math.max(most, last);
            }
            return { most, thrown };
        });
        expect(seen.most).toBeLessThanOrEqual(6);
        expect(seen.thrown).toBeGreaterThanOrEqual(5);
        expect(seen.thrown).toBeLessThanOrEqual(7);
    });

    test('falls to the ground after a while', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => { throwPollen(); for (let i = 0; i < 140; i++) step(DT); return pollen.length; })).toBe(0);
    });

    test('on a foe sends it away and scores its points', async ({ page }) => {
        for (const [number, points] of [[0, 100], [11, 500]]) {
            await field(page, number);
            expect(await page.evaluate(() => {
                const f = spawnFoe(0);
                Object.assign(f, { x: bee.x, y: bee.y - 60 });
                throwPollen();
                for (let i = 0; i < 30; i++) step(DT);
                return [score, driven, foes.filter((o) => !o.leaving).length, pollen.length];
            })).toEqual([points, 1, 0, 0]);
        }
    });

    test('two at once on one foe count once', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            const f = spawnFoe(0);
            Object.assign(f, { x: 0, y: -100 });
            for (let i = 0; i < 2; i++) pollen.push({ x: 0, y: -100, vx: 0, vy: 0, age: 0 });
            step(DT);
            return [score, driven];
        })).toEqual([100, 1]);
    });
});

test.describe('foes', () => {
    test('come from just out of sight, even at the corners, in any shape of window', async ({ page }) => {
        await field(page);
        for (const [w, h] of [[640, 640], [560, 860], [860, 560]]) {
            expect(await page.evaluate(([vw, vh]) => {
                view.w = vw; view.h = vh;
                return Array.from({ length: 48 }, (_, i) => spawnFoe((i * Math.PI) / 24)).every((f) => !inView(f, 20));
            }, [w, h])).toBe(true);
        }
    });

    test('there are never more than the meadow allows', async ({ page }) => {
        await begin(page, 0);
        expect(await page.evaluate(() => {
            let most = 0;
            for (let i = 0; i < 120 * 30; i++) { bee.safe = 1; step(DT); most = Math.max(most, foes.length); }
            return most;
        })).toBe(3);
    });

    test('turn towards the bee, more slowly than it can turn', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            const f = spawnFoe(0);
            Object.assign(f, { x: bee.x, y: bee.y - 200, heading: 0 });
            step(DT);
            return f.heading;
        })).toBeCloseTo(1.8 / 120, 4);
    });

    test('left far behind are forgotten', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => { spawnFoe(0).x += 400; step(DT); return foes.length; })).toBe(0);
    });

    test('send gusts only when near, in sight and pointing at the bee', async ({ page }) => {
        await field(page);
        const blows = (place) => page.evaluate((p) => {
            view.w = 560; view.h = 860;
            foes.length = 0; gusts.length = 0;
            const f = spawnFoe(0);
            Object.assign(f, { x: bee.x + p.x, y: bee.y + p.y, heading: p.heading, wait: 0 });
            step(DT);
            return gusts.length;
        }, place);
        expect(await blows({ x: 0, y: -250, heading: Math.PI / 2 })).toBe(1);
        expect(await blows({ x: 0, y: -250, heading: -Math.PI / 2 })).toBe(0);
        expect(await blows({ x: 0, y: -360, heading: Math.PI / 2 })).toBe(0);
        expect(await blows({ x: 310, y: 0, heading: Math.PI })).toBe(0); // near enough, but off the side
    });

    test('a gust starts clear of the foe and is slower than pollen', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            const f = spawnFoe(0);
            Object.assign(f, { x: 200, y: 0 });
            blow(f);
            return [Math.hypot(gusts[0].x - 200, gusts[0].y), Math.hypot(gusts[0].vx, gusts[0].vy)];
        })).toEqual([18, 190]);
    });
});

test.describe('bees', () => {
    test('a gust costs a bee, and the next is safe for a while', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            gusts.push({ x: bee.x, y: bee.y, vx: 0, vy: 0, age: 0 }, { x: 300, y: 0, vx: 0, vy: 0, age: 0 });
            step(DT);
            const first = [lives, gusts.length, bee.safe];
            gusts.push({ x: bee.x, y: bee.y, vx: 0, vy: 0, age: 0 });
            step(DT);
            return [...first, lives];
        })).toEqual([2, 0, 2.5, 2]);
    });

    test('safety wears off', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => { loseBee(); for (let i = 0; i < 310; i++) step(DT); return bee.safe; })).toBe(0);
    });

    test('meeting a foe costs a bee, scores nothing and sends the foe away', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            Object.assign(spawnFoe(0), { x: bee.x, y: bee.y });
            step(DT);
            return [lives, score, driven, foes[0].leaving];
        })).toEqual([2, 0, 0, true]);
    });

    test('with none left the game is over and the world stands still', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            for (let i = 0; i < LIVES; i++) loseBee();
            const { x, y } = bee;
            step(DT);
            return [state, lives, bee.x === x && bee.y === y];
        })).toEqual(['over', 0, true]);
    });

    test('one more joins at the fifth meadow and at the ninth', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => MEADOWS.slice(1).map(() => { finishMeadow(); return lives; })))
            .toEqual([3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5]);
    });
});

test.describe('young bees', () => {
    test('reaching one brings it home for 1000 points', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            young.push({ x: bee.x, y: bee.y - 20, age: 0 });
            step(DT);
            return [score, brought, young.length, lives];
        })).toEqual([1000, 1, 0, 3]);
    });

    test('they drift, ahead of the bee, three at a time at most', async ({ page }) => {
        await field(page);
        const seen = await page.evaluate(() => {
            bee.heading = 0;
            const ahead = Array.from({ length: 20 }, () => spawnYoung())
                .every((y) => Math.abs(Math.atan2(y.y, y.x)) < Math.PI * 0.56 && Math.hypot(y.x, y.y) >= 200);
            young.length = 0;
            const one = spawnYoung();
            const from = one.y;
            for (let i = 0; i < 6; i++) { youngTimer = 0; step(DT); }
            return { ahead, drift: one.y - from, count: young.length };
        });
        expect(seen).toEqual({ ahead: true, drift: expect.closeTo((18 * 6) / 120, 5), count: 3 });
    });

    test('a meadow has only ten to find, so waiting about is no way to a high score', async ({ page }) => {
        await begin(page);
        const play = () => page.evaluate(() => {
            const from = score;
            for (let i = 0; i < 120 * 90; i++) {
                bee.safe = 1;
                foes.length = 0;
                for (const y of young) Object.assign(y, { x: bee.x, y: bee.y });
                step(DT);
            }
            return score - from;
        });
        expect(await play()).toBe(10000);
        await page.evaluate(() => finishMeadow());
        expect(await play()).toBe(10000);
    });
});

test.describe('from meadow to meadow', () => {
    test('the quota opens the next, clears the gusts and sends every foe away', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            driven = MEADOWS[0].quota - 1;
            const near = spawnFoe(0);
            const far = spawnFoe(2);
            Object.assign(near, { x: 0, y: -100 });
            pollen.push({ x: 0, y: -100, vx: 0, vy: 0, age: 0 }, { x: far.x, y: far.y, vx: 0, vy: 0, age: 0 });
            blow(near);
            step(DT);
            return [meadow, driven, score, gusts.length, foes.every((f) => f.leaving), banner > 0, far.kind, state];
        })).toEqual([1, 0, 100, 0, true, true, 'wasp', 'running']);
    });

    test('foes on their way out do no harm and cannot be scored', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            const f = spawnFoe(0);
            Object.assign(f, { x: bee.x, y: bee.y, leaving: true, wait: 0 });
            pollen.push({ x: bee.x, y: bee.y, vx: 0, vy: 0, age: 0 });
            step(DT);
            return [lives, score, gusts.length];
        })).toEqual([3, 0, 0]);
    });

    test('they do leave, and do not hold back the next ones', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            bee.safe = 99;
            for (let i = 0; i < 3; i++) Object.assign(spawnFoe(i), { x: bee.x + i, y: bee.y, leaving: true });
            foeTimer = 0;
            step(DT);
            const joined = foes.length;
            for (let i = 0; i < 120 * 6; i++) { foeTimer = Infinity; step(DT); }
            return [joined, foes.filter((f) => f.leaving).length];
        })).toEqual([4, 0]);
    });

    test('the twelfth wins', async ({ page }) => {
        await field(page, 11);
        expect(await page.evaluate(() => { finishMeadow(); return [state, meadow]; })).toEqual(['won', 11]);
    });
});

test('the same seed gives the same game', async ({ page }) => {
    const run = () => page.evaluate(() => {
        seedRandom(3);
        startGame(2);
        steer.turn = 1;
        for (let i = 0; i < 1200; i++) step(DT);
        return JSON.stringify([bee, foes, young, gusts, score]);
    });
    expect(await run()).toBe(await run());
});

// A careful player: it tries five plans on the engine itself, a
// second and a half ahead, without knowing when foes will come or blow. It takes the one
// that loses fewest bees and sends most foes away. It shows that every meadow can be
// cleared, not how hard it is for a person.
for (const group of [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11]]) { // apart, to run at once
    test(`a careful player can clear meadows ${group[0] + 1} to ${group[3] + 1}`, async ({ page }) => {
        test.setTimeout(60_000);
        const cleared = await page.evaluate((numbers) => {
            view.w = view.h = 640;
            const copy = (list) => list.map((o) => ({ ...o }));
            const save = () => {
                const old = [{ ...bee }, copy(foes), copy(pollen), copy(gusts), copy(young), copy(puffs),
                    score, lives, driven, brought, pollenWait, foeTimer, youngTimer, banner, randomState];
                return () => {
                    [bee, foes, pollen, gusts, young, puffs,
                        score, lives, driven, brought, pollenWait, foeTimer, youngTimer, banner, randomState] = old;
                };
            };
            let off = 0; // how far the nearest foe is from dead ahead
            const chase = () => { // turn to the nearest foe, and throw when it is ahead
                const goal = foes.filter((f) => !f.leaving).sort((a, b) => toBee(a) - toBee(b))[0];
                off = goal ? turnTo(bee.heading, Math.atan2(goal.y - bee.y, goal.x - bee.x)) : 0;
                steer.pollen = !!goal && toBee(goal) < 330 && Math.abs(off) < 0.3;
                for (const g of gusts) { // step out of the way of one about to hit
                    const [x, y] = [g.x - bee.x, g.y - bee.y];
                    const [vx, vy] = [g.vx - Math.cos(bee.heading) * BEE_SPEED, g.vy - Math.sin(bee.heading) * BEE_SPEED];
                    const t = -(x * vx + y * vy) / (vx * vx + vy * vy);
                    if (t < 0 || t > 0.6 || Math.hypot(x + vx * t, y + vy * t) > 24) continue;
                    return turnTo(bee.heading, Math.atan2(y, x)) > 0 ? -1 : 1;
                }
                return Math.abs(off) < 0.06 ? 0 : Math.sign(off);
            };
            const PLANS = [[0, 0], [0, 0.5], [-1, 0.6], [1, 0.6], [0, 1.1]]; // a turn, and for how long before the chase
            const worth = ([turn, time]) => {
                const undo = save();
                seedRandom(99);
                lives = 99; // so that nothing ends while it thinks
                driven = -99;
                for (let i = 0; i < 200; i++) {
                    if (i % 6 === 0) {
                        const way = chase();
                        steer.turn = i * DT < time ? turn : way;
                    }
                    step(DT);
                }
                const value = (lives - 99) * 10 + driven + 99 - Math.abs(off) / 2;
                undo();
                return value;
            };
            const play = (number, seed) => {
                seedRandom(seed);
                startGame(number);
                let [turn, left, age] = [0, 0, Infinity];
                let [last, bold] = [0, 0]; // when bold, it turns on its foes instead of keeping away
                for (let i = 0; i < 120 * 180 && state === 'running' && meadow === number; i++) {
                    // It sees a plan through, or would put off turning back for ever, unless trouble comes.
                    bold = driven === last ? bold + DT : 0;
                    last = driven;
                    if (bold > 4) left = 0;
                    else if (i % 15 === 0 && (age > 1.5 || worth([turn, left]) < -3)) {
                        [turn, left] = PLANS.map((p) => [worth(p), p]).sort((a, b) => b[0] - a[0])[0][1];
                        age = 0;
                    }
                    if (i % 6 === 0) {
                        const way = chase();
                        steer.turn = left > 0 ? turn : way;
                    }
                    left = Math.max(0, left - DT);
                    age += DT;
                    if (bold > 8) bold = 0;
                    step(DT);
                }
                return state === 'won' || meadow > number;
            };
            return numbers.map((n) => [1, 2, 3, 4, 5, 6].filter((seed) => play(n, seed)).length);
        }, group);
        console.log(`meadows ${group[0] + 1} to ${group[3] + 1} cleared, of 6 tries:`, cleared.join(' '));
        expect(Math.min(...cleared)).toBeGreaterThan(0);
    });
}
