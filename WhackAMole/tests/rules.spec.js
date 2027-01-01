// The rules, the rocks, the balance and what is stored. No clicks: the page's own functions.
const { test, expect } = require('@playwright/test');
const { open, KEYS, five } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('feeding', () => {
    test('a cony that is fed is worth ten points, once', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = bare();
            comeOut(r, 4);
            return [feed(r, 4), feed(r, 4), r.score, r.fed];
        });
        expect(got).toEqual([true, false, 10, 1]);
    });

    test('an empty cleft, a closed one and a place that is none cost nothing', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = bare();
            return [feed(r, 4), feed(r, 0), feed(r, -1), feed(r, 9), r.score, r.hungry];
        });
        expect(got).toEqual([false, false, false, false, 0, 0]);
    });

    test('a cony that waits too long goes in hungry', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = bare();
            comeOut(r, 4);
            const { stay } = ROCKS[0];
            const before = pass(r, stay - 0.05).hungry;
            const after = pass(r, 0.1).hungry;
            return [before, after, r.hungry, r.clefts[4].state, feed(r, 4)];
        });
        expect(got).toEqual([[], [4], 1, 'empty', false]);
    });

    test('a fed cony eats for a moment, and then the cleft is free again', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = bare();
            comeOut(r, 4);
            feed(r, 4);
            const eating = [r.clefts[4].state, comeOut(r, 4)];
            pass(r, EAT_TIME + 0.02);
            return [...eating, r.clefts[4].state, comeOut(r, 4), r.hungry];
        });
        expect(got).toEqual(['fed', false, 'empty', true, 0]);
    });

    test('no cony comes out of a closed cleft', async ({ page }) => {
        expect(await page.evaluate(() => { const r = bare(); return [comeOut(r, 0), r.clefts[0].open]; })).toEqual([false, false]);
    });
});

test.describe('a round', () => {
    test('lasts thirty seconds', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = bare();
            return [pass(r, 29.9).end, pass(r, 0.2).end];
        });
        expect(got).toEqual([null, 'over']);
    });

    test('goes on after the goal is met, and is then cleared', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = bare();
            r.fed = ROCKS[0].goal;
            r.hungry = 1;
            return [pass(r, 29).end, pass(r, 1.1).end, r.score];
        });
        expect(got).toEqual([null, 'cleared', 0]);
    });

    test('one short of the goal is not enough', async ({ page }) => {
        expect(await page.evaluate(() => { const r = bare(); r.fed = ROCKS[0].goal - 1; return pass(r, 31).end; })).toBe('over');
    });

    test('pays a bonus if the goal is met and none went hungry', async ({ page }) => {
        const got = await page.evaluate(() => [true, false].map((met) => {
            const r = bare(0, 200);
            r.fed = met ? ROCKS[0].goal : 0;
            pass(r, 31);
            return r.score;
        }));
        expect(got).toEqual([250, 200]);
    });

    test('a cony still out when the time ends has not gone hungry', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = bare();
            pass(r, 29.5);
            comeOut(r, 4);
            return [pass(r, 1).end, r.hungry];
        });
        expect(got).toEqual(['over', 0]);
    });

    test('quickens after ten seconds and again after twenty', async ({ page }) => {
        const got = await page.evaluate(() => [1, 9, 2].map((seconds, i, all) => {
            const r = bare();
            pass(r, all.slice(0, i + 1).reduce((a, b) => a + b * (i ? 2 : 1), 0));
            return pace(r);
        }));
        expect(got[0]).toBe(1);
        expect(got[1]).toBeLessThan(got[0]);
        expect(got[2]).toBeLessThan(got[1]);
    });

    test('is the same for the same chance, at any frame rate', async ({ page }) => {
        const [a, b] = await page.evaluate(() => [1, 1].map(() => playRock(8, 5)));
        expect(a).toEqual(b);
    });
});

test.describe('how conies come', () => {
    test('only to open clefts that are free, in the number each coming has', async ({ page }) => {
        const got = await page.evaluate(() => {
            const wrong = [];
            for (let rock = 0; rock < ROCKS.length; rock++) {
                for (const name of Object.keys(COMINGS)) {
                    for (let seed = 1; seed <= 40; seed++) {
                        const r = newRun(rock, 0, seeded(seed));
                        comeOut(r, ROCKS[rock].clefts[seed % ROCKS[rock].clefts.length] - 1);
                        const coming = COMINGS[name](r.rng, freeClefts(r));
                        const where = coming.map((c) => c.cleft);
                        const good = new Set(where).size === where.length
                            && where.every((i) => r.clefts[i].open && r.clefts[i].state === 'empty')
                            && where.length >= 1 && where.length <= { one: 1, pair: 2, family: 3, trail: 3 }[name];
                        if (!good) wrong.push([rock, name, seed, where]);
                    }
                }
            }
            return wrong;
        });
        expect(got).toEqual([]);
    });

    test('a family comes side by side and at once, a trail one after another', async ({ page }) => {
        const { family, trail } = await page.evaluate(() => {
            const free = [0, 1, 2, 3, 4, 5, 6, 7, 8];
            return { family: COMINGS.family(seeded(3), free), trail: COMINGS.trail(seeded(3), free) };
        });
        const places = family.map((c) => c.cleft).sort((a, b) => a - b);
        expect([1, 3]).toContain(places[1] - places[0]);
        expect(places[2] - places[1]).toBe(places[1] - places[0]);
        expect(family.map((c) => c.after)).toEqual([0, 0, 0]);
        expect(trail[0].after).toBe(0);
        expect(trail[1].after).toBeGreaterThan(0);
        expect(trail[2].after).toBeGreaterThan(trail[1].after);
    });

    test('with every cleft taken nothing breaks', async ({ page }) => {
        const got = await page.evaluate(() => {
            const r = newRun(11, 0, seeded(1));
            r.clefts.forEach((_, i) => comeOut(r, i));
            r.nextComing = 0;
            step(r);
            return [r.due.length, Object.values(COMINGS).map((c) => c(seeded(1), []).length)];
        });
        expect(got).toEqual([0, [0, 0, 0, 0]]);
    });
});

test.describe('the twelve rocks', () => {
    test('are twelve, each with its own name, verse and a sound plan', async ({ page }) => {
        const rocks = await page.evaluate(() => ROCKS.map((r) => ({ ...r, known: r.comes.every((c) => COMINGS[c]) && !!LOOKS[r.look] })));
        expect(rocks).toHaveLength(12);
        expect(new Set(rocks.map((r) => r.name)).size).toBe(12);
        for (const r of rocks) {
            expect(r.known, r.name).toBe(true);
            expect(r.ref, r.name).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
            expect(r.verse.length, r.name).toBeGreaterThan(20);
            expect(r.clefts.length, r.name).toBeGreaterThanOrEqual(5);
            expect(r.clefts.every((c) => c >= 1 && c <= 9), r.name).toBe(true);
            expect(new Set(r.clefts).size, r.name).toBe(r.clefts.length);
        }
    });

    test('ask for more and wait less, one after another', async ({ page }) => {
        const rocks = await page.evaluate(() => ROCKS);
        for (let i = 1; i < rocks.length; i++) {
            expect(rocks[i].goal, rocks[i].name).toBeGreaterThan(rocks[i - 1].goal);
            expect(rocks[i].stay, rocks[i].name).toBeLessThanOrEqual(rocks[i - 1].stay);
            expect(rocks[i].every, rocks[i].name).toBeLessThanOrEqual(rocks[i - 1].every);
        }
    });

    test('can all be cleared by a quick hand, the first six by an ordinary one, and the first three by a slow one', async ({ page }) => {
        const rate = (reach) => page.evaluate((s) => ROCKS.map((_, rock) => {
            let won = 0;
            for (let seed = 1; seed <= 40; seed++) won += playRock(rock, seed, { reach: s }).end === 'cleared';
            return won / 40;
        }), reach);
        const ordinary = await rate(0.5);
        for (const r of ordinary.slice(0, 6)) expect(r, `ordinary ${ordinary}`).toBeGreaterThanOrEqual(0.9);
        for (const r of ordinary) expect(r, `ordinary ${ordinary}`).toBeGreaterThanOrEqual(0.2);
        expect(ordinary[11], `ordinary ${ordinary}`).toBeLessThan(0.7);
        const quick = await rate(0.4);
        for (const r of quick) expect(r, `quick ${quick}`).toBeGreaterThanOrEqual(0.95);
        const slow = await rate(0.7);
        for (const r of slow.slice(0, 3)) expect(r, `slow ${slow}`).toBeGreaterThanOrEqual(0.9);
    });
});

test.describe('what is stored', () => {
    test('the list keeps the best five, and the older of two equals stays ahead', async ({ page }) => {
        const got = await page.evaluate(() => {
            const places = [50, 90, 70, 90, 10, 60, 20].map((score, i) => addScore(`P${i}`, score, 1));
            return [places, loadScores().map((s) => [s.name, s.score])];
        });
        expect(got).toEqual([[0, 0, 1, 1, 4, 3, -1], [['P1', 90], ['P3', 90], ['P2', 70], ['P5', 60], ['P0', 50]]]);
    });

    test('nothing scored is not a high score', async ({ page }) => {
        expect(await page.evaluate(() => [addScore('A', 0, 1), loadScores()])).toEqual([-1, []]);
    });

    test('names are trimmed to twelve letters, and an empty one is Friend', async ({ page }) => {
        expect(await page.evaluate(() => ['  Ruth   of Moab and more ', '   ', '🐾'.repeat(20)].map(cleanName)))
            .toEqual(['Ruth of Moab', 'Friend', '🐾'.repeat(12)]);
    });

    for (const [what, value] of [['not JSON', '{oops'], ['not a list', '{"a":1}'], ['bad rows', '[null, 3, {"name":"A","score":"9","rock":1}, {"name":"B","score":5,"rock":99}]']]) {
        test(`a damaged list is taken as empty: ${what}`, async ({ page }) => {
            await open(page, { [KEYS.scores]: value, [KEYS.reached]: 'x', [KEYS.save]: value });
            expect(await page.evaluate(() => [loadScores(), loadReached(), loadRun()])).toEqual([[], 1, null]);
        });
    }

    test('the best score of the old game opens the list, and stays when others join it', async ({ page }) => {
        await open(page, { [KEYS.oldBest]: '310' });
        const got = await page.evaluate(() => { addScore('Ann', 400, 2); return loadScores(); });
        expect(got).toEqual([{ name: 'Ann', score: 400, rock: 2 }, { name: 'Friend', score: 310, rock: 1 }]);
    });

    test('a name goes only on the score it was meant for', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        const names = await page.evaluate(() => {
            renameScore(1, 800, 'Ruth');
            renameScore(2, 800, 'Nobody');
            renameScore(7, 800, 'Nobody');
            return loadScores().map((s) => s.name);
        });
        expect(names).toEqual(['Player 1', 'Ruth', 'Player 3', 'Player 4', 'Player 5']);
    });

    test('with storage blocked, scores last as long as the page', async ({ page }) => {
        const got = await page.evaluate(() => {
            Storage.prototype.setItem = () => { throw new Error('blocked'); };
            Storage.prototype.getItem = () => { throw new Error('blocked'); };
            addScore('Ann', 120, 1);
            return loadScores();
        });
        expect(got).toEqual([{ name: 'Ann', score: 120, rock: 1 }]);
    });
});
