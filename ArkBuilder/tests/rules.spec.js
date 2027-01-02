// The rules, without the page: nothing here waits for a clock.
const { test, expect } = require('@playwright/test');
const { KEYS, open, lay, five } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('stages', () => {
    test('there are twelve, each with a name, a verse and sane numbers', async ({ page }) => {
        const stages = await page.evaluate(() => STAGES);
        expect(stages).toHaveLength(12);
        expect(new Set(stages.map((s) => s.name)).size).toBe(12);
        for (const s of stages) {
            expect(s.verse.length, s.name).toBeGreaterThan(10);
            expect(s.ref, s.name).toMatch(/^Genesis [67]:\d+$/);
            expect(s.target).toBeGreaterThanOrEqual(7);
            expect(s.width).toBeGreaterThanOrEqual(80);
            expect(s.width).toBeLessThanOrEqual(160);
            expect(s.wind).toBeGreaterThanOrEqual(0);
            expect(s.wind).toBeLessThan(1); // or the timber would go backwards
        }
    });

    test('the first is as the game always was, and the last is faster, narrower and windy', async ({ page }) => {
        const [first, last] = await page.evaluate(() => [STAGES[0], STAGES[11]]);
        expect(first).toMatchObject({ width: 120, speed: 140, wind: 0 });
        expect(last.speed).toBeGreaterThan(first.speed);
        expect(last.width).toBeLessThan(first.width);
        expect(last.wind).toBeGreaterThan(0);
    });

    test('a stage starts with one timber, in the middle', async ({ page }) => {
        for (const n of [0, 3, 11]) {
            const r = await page.evaluate((s) => { newGame(s); return { tower: game.tower, w: STAGES[s].width, yard: YARD_W }; }, n);
            expect(r.tower).toEqual([{ x: (r.yard - r.w) / 2, w: r.w }]);
        }
    });
});

test.describe('the moving timber', () => {
    test('goes from wall to wall and never past them, in every stage', async ({ page }) => {
        const r = await page.evaluate(() => STAGES.map((_, n) => {
            newGame(n);
            let min = Infinity, max = -Infinity;
            for (let i = 0; i < 1000; i++) {
                advance(10);
                min = Math.min(min, game.timber.x);
                max = Math.max(max, game.timber.x + game.timber.w);
            }
            return { min, max };
        }));
        for (const { min, max } of r) {
            expect(min).toBeGreaterThanOrEqual(0);
            expect(min).toBeLessThan(8);
            expect(max).toBeLessThanOrEqual(400);
            expect(max).toBeGreaterThan(392);
        }
    });

    test('one long step is the same as many short ones, wind or no wind', async ({ page }) => {
        for (const n of [0, 11]) {
            const [a, b] = await page.evaluate((s) => {
                newGame(s);
                for (let i = 0; i < 500; i++) advance(7);
                const short = game.timber.x;
                newGame(s);
                advance(3500);
                return [short, game.timber.x];
            }, n);
            expect(a).toBeCloseTo(b, 6);
        }
    });

    test('quickens with each timber laid, up to a limit', async ({ page }) => {
        const r = await page.evaluate(() => [speedOf(0, 0), speedOf(0, 1), speedOf(11, 500), TOP_SPEED]);
        expect(r[0]).toBe(140);
        expect(r[1]).toBeGreaterThan(r[0]);
        expect(r[2]).toBe(r[3]);
    });

    test('comes from the left in the first stage, and from each side in turn after it', async ({ page }) => {
        const sides = (n) => page.evaluate((s) => {
            newGame(s);
            return [0, 1, 2, 3].map(() => {
                const fromLeft = game.timber.x === 0;
                game.timber.x = topOf(game.tower).x;
                drop();
                return fromLeft;
            });
        }, n);
        expect(await sides(0)).toEqual([true, true, true, true]);
        expect(await sides(1)).toEqual([true, false, true, false]);
    });

    test('stands still when no stage is being built', async ({ page }) => {
        const r = await page.evaluate(() => { newGame(0); game.phase = 'over'; const { x } = game.timber; advance(500); return [x, game.timber.x]; });
        expect(r[0]).toBe(r[1]);
    });
});

test.describe('dropping', () => {
    const dropAt = (page, by, stage = 0) => page.evaluate(([offset, n]) => {
        newGame(n);
        const top = topOf(game.tower);
        game.timber.t = 1000;
        game.timber.x = top.x + offset;
        const result = drop();
        return { top, result, placed: topOf(game.tower), laid: game.tower.length - 1, score: game.score, phase: game.phase, next: game.timber };
    }, [by, stage]);

    test('what hangs over on the right is sawn off, for one point', async ({ page }) => {
        const r = await dropAt(page, 40);
        expect(r.placed).toEqual({ x: r.top.x + 40, w: r.top.w - 40 });
        expect(r.result).toMatchObject({ kind: 'cut', off: { x: r.top.x + r.top.w, w: 40 } });
        expect(r.score).toBe(1);
        expect(r.next.w).toBe(r.top.w - 40);
    });

    test('and on the left', async ({ page }) => {
        const r = await dropAt(page, -40);
        expect(r.placed).toEqual({ x: r.top.x, w: r.top.w - 40 });
        expect(r.result.off).toEqual({ x: r.top.x - 40, w: 40 });
    });

    test('within six it is perfect: nothing is lost, for two points', async ({ page }) => {
        for (const by of [0, 6, -6]) {
            const r = await dropAt(page, by);
            expect(r.result.kind).toBe('perfect');
            expect(r.placed).toEqual(r.top);
            expect(r.score).toBe(2);
        }
        expect((await dropAt(page, 7)).result.kind).toBe('cut');
    });

    test('a perfect drop gives back some width, up to that of the stage', async ({ page }) => {
        await page.evaluate(() => newGame(0));
        await lay(page, 1, 30);
        const widths = await page.evaluate(() => [0, 0, 0, 0, 0].map(() => {
            game.timber.x = topOf(game.tower).x;
            drop();
            return topOf(game.tower).w;
        }));
        expect(widths).toEqual([98, 106, 114, 120, 120]);
    });

    test('a stack at the wall does not grow out of the yard', async ({ page }) => {
        for (const right of [false, true]) {
            const r = await page.evaluate((atRight) => {
                newGame(0);
                const x = atRight ? YARD_W - 40 : 0;
                game.tower = [{ x, w: 40 }];
                game.timber.w = 40;
                const kinds = [];
                for (let i = 0; i < 5; i++) {
                    game.timber.x = atRight ? YARD_W - game.timber.w : 0; // as near as the walls allow
                    kinds.push(drop().kind);
                }
                return { kinds, top: topOf(game.tower), yard: YARD_W };
            }, right);
            expect(r.kinds).toEqual(Array(5).fill('perfect'));
            expect(r.top.x).toBeGreaterThanOrEqual(0);
            expect(r.top.x + r.top.w).toBeLessThanOrEqual(r.yard);
        }
    });

    test('a miss ends the game and lays nothing', async ({ page }) => {
        for (const by of [120, -120, 119.5]) { // the last would leave a timber too thin to see
            const r = await dropAt(page, by);
            expect(r).toMatchObject({ phase: 'over', laid: 0, score: 0 });
            expect(r.result.kind).toBe('miss');
        }
    });

    test('a second tap by accident, while the timber is still at the wall, does nothing', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            game.tower = [{ x: 140, w: 40 }];
            game.timber.w = 40;
            advance(80);
            const stray = drop();
            const after = game.phase;
            advance(400);
            return [stray, after, drop().kind];
        });
        expect(r).toEqual([null, 'building', 'miss']);
    });

    test('but an early drop that would land does land', async ({ page }) => {
        expect(await page.evaluate(() => {
            newGame(0);
            game.tower = [{ x: 0, w: 120 }];
            advance(20);
            return drop().kind;
        })).toBe('perfect');
    });

    test('nothing can be dropped before, between or after stages', async ({ page }) => {
        expect(await page.evaluate(() => ['idle', 'cleared', 'over'].map((phase) => {
            newGame(0);
            game.phase = phase;
            return drop();
        }))).toEqual([null, null, null]);
    });
});

test.describe('from stage to stage', () => {
    test('the last timber clears the stage, for ten points more, and opens the next', async ({ page }) => {
        await page.evaluate(() => newGame(0));
        const target = await page.evaluate(() => STAGES[0].target);
        await lay(page, target - 1);
        expect(await page.evaluate(() => game.phase)).toBe('building');
        await lay(page, 1);
        const r = await page.evaluate(() => ({ phase: game.phase, score: game.score, gained: game.gained, reached: loadReached() }));
        expect(r).toEqual({ phase: 'cleared', score: target * 2 + 10, gained: target * 2 + 10, reached: 2 });
        const next = await page.evaluate(() => { goOn(); return { stage: game.stage, phase: game.phase, laid: game.tower.length - 1, score: game.score, w: game.tower[0].w, full: STAGES[1].width }; });
        expect(next).toMatchObject({ stage: 1, phase: 'building', laid: 0, score: target * 2 + 10, w: next.full });
    });

    test('the twelfth is the end, and won', async ({ page }) => {
        const r = await page.evaluate(() => {
            saveReached(12);
            newGame(11);
            while (game.phase === 'building') { game.timber.x = topOf(game.tower).x; drop(); }
            return [game.phase, game.won, loadReached()];
        });
        expect(r).toEqual(['over', true, 12]);
    });

    test('goOn does nothing in the middle of a stage', async ({ page }) => {
        expect(await page.evaluate(() => { newGame(2); goOn(); return game.stage; })).toBe(2);
    });
});

test.describe('what the browser remembers', () => {
    test('five scores, best first, and between equals the older ahead', async ({ page }) => {
        const r = await page.evaluate((list) => {
            store.set(SCORES_KEY, JSON.stringify(list));
            return [rankOf(50), rankOf(0), rankOf(51), addScore('  Ham \n  of  Ararat ', 80, 3), loadScores()];
        }, five);
        expect(r.slice(0, 4)).toEqual([-1, -1, 4, 2]);
        expect(r[4]).toHaveLength(5);
        expect(r[4][2]).toEqual({ name: 'Ham of Arara', score: 80, stage: 3 });
    });

    test('an empty name is Friend, and a name is cut between letters', async ({ page }) => {
        expect(await page.evaluate(() => [cleanName('   '), cleanName('🕊'.repeat(20))])).toEqual(['Friend', '🕊'.repeat(12)]);
    });

    test('nonsense in the scores is left out', async ({ page }) => {
        for (const bad of ['{', 'null', '7', '[null,1,{"name":"x"}]', '[{"name":"x","score":-1,"stage":1}]', '[{"name":"x","score":5,"stage":13}]']) {
            expect(await page.evaluate(([key, v]) => { localStorage.setItem(key, v); return loadScores(); }, [KEYS.scores, bad]), bad).toEqual([]);
        }
    });

    test('stages reached stays between one and twelve', async ({ page }) => {
        for (const [kept, want] of [['0', 1], ['-3', 1], ['99', 12], ['2.5', 1], ['x', 1], ['7', 7]]) {
            expect(await page.evaluate(([key, v]) => { localStorage.setItem(key, v); return loadReached(); }, [KEYS.reached, kept]), kept).toBe(want);
        }
    });

    test('a stack comes back timber for timber', async ({ page }) => {
        await page.evaluate(() => newGame(2));
        await lay(page, 3, 10);
        const before = await page.evaluate(() => ({ tower: game.tower, score: game.score, stage: game.stage, w: game.timber.w }));
        await page.reload();
        expect(await page.evaluate(() => ({ tower: game.tower, score: game.score, stage: game.stage, w: game.timber.w }))).toEqual(before);
        expect(await page.evaluate(() => game.phase)).toBe('building');
    });

    test('a save that makes no sense is not used', async ({ page }) => {
        const good = { stage: 0, score: 3, base: 0, tower: [{ x: 140, w: 120 }] };
        const bad = ['{', '[]', { ...good, stage: 12 }, { ...good, score: -1 }, { ...good, base: 4 }, { ...good, tower: [] }, { ...good, tower: 'x' },
            { ...good, tower: [null] }, { ...good, tower: [{ x: 300, w: 120 }] }, { ...good, tower: [{ x: 0, w: 500 }] },
            { ...good, tower: [{ x: 0, w: 0 }] }, { ...good, tower: Array(10).fill({ x: 140, w: 120 }) }];
        const load = (save) => page.evaluate(([key, v]) => {
            localStorage.setItem(key, typeof v === 'string' ? v : JSON.stringify(v));
            game.phase = 'idle';
            restoreGame();
            return game.phase;
        }, [KEYS.save, save]);
        expect(await load(good)).toBe('building');
        for (const save of bad) expect(await load(save), JSON.stringify(save)).toBe('idle');
    });
});
