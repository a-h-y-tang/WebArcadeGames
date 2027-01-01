// The rules, called directly: no clock and no clicks.
const { test, expect } = require('@playwright/test');
const { open, KEYS } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test.describe('the twelve stages', () => {
    test('each has a name, a place in Genesis, its verse and a note', async ({ page }) => {
        const stages = await page.evaluate(() => STAGES);
        expect(stages).toHaveLength(12);
        expect(new Set(stages.map((s) => s.name)).size).toBe(12);
        for (const s of stages) {
            expect(s.ref).toMatch(/^Genesis [67]:\d+$/);
            expect(s.verse.length).toBeGreaterThan(15);
            expect(s.note).toBeTruthy();
        }
    });

    test('each is harder than the one before, and none is too fast for two thumbs', async ({ page }) => {
        const { stages, gain } = await page.evaluate(() => ({ stages: STAGES, gain: CHOP_GAIN }));
        stages.forEach((s, i) => {
            expect(s.drain / gain).toBeLessThanOrEqual(3);
            if (!i) return;
            for (const k of ['planks', 'branches', 'drain']) expect(s[k], `${k} of stage ${i + 1}`).toBeGreaterThan(stages[i - 1][k]);
        });
    });
});

test.describe('chopping', () => {
    test('the clear side cuts a plank, worth ten points, and the trunk drops by one', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            game.trunk = ['none', 'left', 'right', 'none', 'left', 'none', 'none', 'right'];
            const did = chop('right');
            return { did, ...game };
        });
        expect(r).toMatchObject({ did: 'plank', side: 'right', planks: 1, cut: 1, score: 10, phase: 'chopping' });
        expect(r.trunk.slice(0, 7)).toEqual(['left', 'right', 'none', 'left', 'none', 'none', 'right']);
        expect(r.trunk).toHaveLength(8);
    });

    test('the side with the branch ends the game, and cuts nothing', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            game.trunk[1] = 'left';
            const did = chop('left');
            return { did, ...game };
        });
        expect(r).toMatchObject({ did: 'branch', phase: 'over', won: false, reason: 'branch', cut: 0, score: 0 });
        expect(r.trunk[0], 'the branch has come down beside Noah').toBe('left');
    });

    test('there is always a clear side, and the first chop is always safe', async ({ page }) => {
        const seen = await page.evaluate(() => {
            const all = new Set();
            for (let i = 0; i < 300; i++) {
                newGame(11);
                if (game.trunk[0] !== 'none' || game.trunk[1] !== 'none') all.add('unfair');
                game.trunk.forEach((b) => all.add(b));
            }
            return [...all].sort();
        });
        expect(seen).toEqual(['left', 'none', 'right']);
    });

    test('branches grow as often as the stage says', async ({ page }) => {
        const shares = await page.evaluate(() => [0, 11].map((s) => {
            let n = 0;
            for (let i = 0; i < 20000; i++) if (growBranch(s) !== 'none') n++;
            return n / 20000 - STAGES[s].branches;
        }));
        for (const off of shares) expect(Math.abs(off)).toBeLessThan(0.03);
    });

    test('nothing is chopped before a game, between stages or after the end', async ({ page }) => {
        const r = await page.evaluate(() => ['none', 'cleared', 'over'].map((phase) => {
            newGame(0);
            game.phase = phase;
            return [chop('left'), game.cut];
        }));
        expect(r).toEqual([[null, 0], [null, 0], [null, 0]]);
    });
});

test.describe('the daylight', () => {
    test('waits a moment at the start of a stage, or until the first chop', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            tick(GRACE);
            const held = game.timer;
            tick(1);
            const drained = game.timer;
            newGame(0);
            game.trunk[1] = 'none';
            chop('left');
            tick(0.5);
            return { held, drained, afterChop: game.timer };
        });
        expect(r.held).toBe(1);
        expect(r.drained).toBeCloseTo(1 - 0.24);
        expect(r.afterChop).toBeCloseTo(1 - 0.12);
    });

    test('is topped up by a chop, but never past full', async ({ page }) => {
        const r = await page.evaluate(() => [0.3, 0.95].map((t) => {
            newGame(0);
            game.timer = t;
            chop('left');
            return game.timer;
        }));
        expect(r[0]).toBeCloseTo(0.46);
        expect(r[1]).toBe(1);
    });

    test('ends the game when it is gone', async ({ page }) => {
        const r = await page.evaluate(() => { newGame(0); game.grace = 0; tick(60); return { ...game }; });
        expect(r).toMatchObject({ phase: 'over', reason: 'daylight', timer: 0 });
    });

    test('stands still between stages', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            while (game.phase === 'chopping') chop(game.trunk[1] === 'left' ? 'right' : 'left');
            const before = game.timer;
            tick(5);
            return [game.phase, game.timer - before];
        });
        expect(r).toEqual(['cleared', 0]);
    });
});

test.describe('stages and points', () => {
    /** Clears stages from `from`, at `pace` seconds a chop. */
    const build = (page, { from = 0, stages = 1, pace = 0.3 } = {}) => page.evaluate(([f, n, p]) => {
        newGame(f);
        for (let i = 0; i < n; i++) {
            game.grace = 0;
            while (game.phase === 'chopping') {
                tick(p);
                chop(game.trunk[1] === 'left' ? 'right' : 'left');
            }
            if (i < n - 1) nextStage();
        }
        return { ...game, reached: loadReached() };
    }, [from, stages, pace]);

    test('the last plank clears the stage and opens the next', async ({ page }) => {
        const r = await build(page);
        expect(r).toMatchObject({ phase: 'cleared', stage: 0, planks: 10, cut: 10, reached: 2 });
    });

    test('a point for every tenth of a second to spare', async ({ page }) => {
        const fast = await build(page, { pace: 0.25 });
        const slow = await build(page, { pace: 0.6 });
        // Stage 1 can last (1 + 9 × 0.16) / 0.24 = 10.17 s at the most.
        expect(fast.bonus).toBe(76);
        expect(slow.bonus).toBe(41);
        expect(fast.score).toBe(100 + 76);
    });

    test('the points can never be negative, however slowly a stage is cleared', async ({ page }) => {
        const worst = await page.evaluate(() => STAGES.map((s, i) => {
            newGame(i);
            game.grace = 0;
            // Wait until the light is all but gone before every chop.
            while (game.phase === 'chopping') {
                tick((game.timer - 1e-6) / s.drain);
                chop(game.trunk[1] === 'left' ? 'right' : 'left');
            }
            return [game.phase === 'over' && !game.won, game.bonus];
        }));
        for (const [lost, bonus] of worst) {
            expect(lost).toBe(false);
            expect(bonus).toBe(0);
        }
    });

    test('the next stage starts with a new trunk, full light and the points so far', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            while (game.phase === 'chopping') chop(game.trunk[1] === 'left' ? 'right' : 'left');
            const score = game.score;
            nextStage();
            return { ...game, same: game.score === score, bottom: game.trunk.slice(0, 2) };
        });
        expect(r).toMatchObject({ phase: 'chopping', stage: 1, planks: 0, cut: 10, timer: 1, same: true, bottom: ['none', 'none'] });
    });

    test('the twelfth finishes the ark: 252 planks', async ({ page }) => {
        const r = await build(page, { stages: 12, pace: 0.2 });
        expect(r).toMatchObject({ phase: 'over', won: true, cut: 252, reached: 12 });
        expect(r.score).toBeGreaterThan(2520);
    });

    test('a steady hand can clear any stage, and too slow a one cannot', async ({ page }) => {
        expect(await build(page, { from: 11, pace: 1 / 3.2 })).toMatchObject({ won: true });
        expect(await build(page, { from: 11, pace: 1 / 2.2 })).toMatchObject({ won: false, reason: 'daylight' });
    });
});

test.describe('what the browser remembers', () => {
    test('the list keeps the best five, and an equal score comes after the older one', async ({ page }) => {
        const r = await page.evaluate(() => {
            const places = [300, 500, 100, 300, 400, 200, 100].map((s, i) => addScore(`P${i}`, s, 1));
            return { places, list: loadScores().map((s) => [s.name, s.score]) };
        });
        expect(r.places).toEqual([0, 0, 2, 2, 1, 4, -1]);
        expect(r.list).toEqual([['P1', 500], ['P4', 400], ['P0', 300], ['P3', 300], ['P5', 200]]);
    });

    test('no points, no place', async ({ page }) => {
        expect(await page.evaluate(() => [rankOf(0), addScore('A', 0, 1), loadScores().length])).toEqual([-1, -1, 0]);
    });

    test('names are tidied and cut to twelve letters', async ({ page }) => {
        const r = await page.evaluate(() => ['  Mary   Ann ', '', '   ', 'Abcdefghijklmnop', '🌲'.repeat(20)].map(cleanName));
        expect(r).toEqual(['Mary Ann', 'Friend', 'Friend', 'Abcdefghijkl', '🌲'.repeat(12)]);
    });

    test('damaged records are left out', async ({ page }) => {
        const r = await page.evaluate((k) => {
            const out = [];
            for (const raw of ['{', 'null', '7', '{"a":1}']) { localStorage.setItem(k.scores, raw); out.push(loadScores().length); }
            localStorage.setItem(k.scores, JSON.stringify([null, 3, { name: 'x' }, { name: 'x', score: 'a', stage: 1 },
                { name: 'x', score: 10, stage: 13 }, { name: 'x', score: -4, stage: 1 }, { name: 'Good', score: 50, stage: 2 }]));
            out.push(loadScores());
            for (const raw of ['99', '-3', 'x', '2.5']) { localStorage.setItem(k.reached, raw); out.push(loadReached()); }
            return out;
        }, KEYS);
        expect(r).toEqual([0, 0, 0, 0, [{ name: 'Good', score: 50, stage: 2 }], 12, 1, 1, 1]);
    });

    test('the old record of most planks is kept, and only ever goes up', async ({ page }) => {
        const r = await page.evaluate((k) => {
            localStorage.setItem(k.planks, '40');
            savePlanks(12);
            const kept = loadPlanks();
            savePlanks(41);
            return [kept, loadPlanks()];
        }, KEYS);
        expect(r).toEqual([40, 41]);
    });
});
