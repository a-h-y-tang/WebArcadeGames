// The rules, the twelve fields and what the browser remembers.
const { test, expect } = require('@playwright/test');
const { KEYS, open, stored } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('walking', () => {
    test('goes the way it is told at an even speed, and stops when let go', async ({ page }) => {
        const moved = await page.evaluate(() => ['up', 'down', 'left', 'right'].map((dir) => {
            const r = bare();
            Object.assign(r.keeper, { x: middle(4), y: middle(7), dir });
            runFor(r, 0.5, { dir, fire: false });
            const { x, y } = r.keeper;
            runFor(r, 0.5);
            return [Math.round(x - middle(4)), Math.round(y - middle(7)), r.keeper.x === x && r.keeper.y === y];
        }));
        expect(moved).toEqual([[0, -52, true], [0, 52, true], [-52, 0, true], [52, 0, true]].map(([x, y, s]) => [expect.closeTo(x, -0.5), expect.closeTo(y, -0.5), s]));
    });

    test('hedge, stone, the vine, a boar and the edge all stop the keeper', async ({ page }) => {
        const gaps = await page.evaluate(() => {
            const walk = (r, dir, seconds = 2) => { runFor(r, seconds, { dir, fire: false }); return r.keeper; };
            const at = (r, cx, cy) => { Object.assign(r.keeper, { x: middle(cx), y: middle(cy) }); return r; };
            return {
                hedge: walk(at(bare([[4, 5, HEDGE]]), 4, 8), 'up').y - 6 * CELL,
                stone: walk(at(bare([[4, 5, STONE]]), 4, 8), 'up').y - 6 * CELL,
                vine: VINE[0] * CELL - walk(bare(), 'right').x,
                boar: walk(at(bare([], [[4, 5]]), 4, 8), 'up').y - middle(5),
                edge: walk(at(bare(), 2, 8), 'left').x,
            };
        });
        for (const k of ['hedge', 'stone', 'vine', 'edge']) expect(gaps[k], k).toBeCloseTo(14, 0);
        expect(gaps.boar).toBeCloseTo(26, 0);
    });

    test('turning lines up with the lane, so a gap one cell wide can be walked into', async ({ page }) => {
        const x = await page.evaluate(() => {
            const r = bare([[3, 6, STONE], [5, 6, STONE]]);
            Object.assign(r.keeper, { x: middle(4) + 11, y: middle(7), dir: 'right' });
            runFor(r, 0.5, { dir: 'up', fire: false });
            return [r.keeper.x - middle(4), r.keeper.y < middle(6)];
        });
        expect(x).toEqual([0, true]);
    });
});

test.describe('slinging', () => {
    test('one stone at a time, the way the keeper faces', async ({ page }) => {
        const seen = await page.evaluate(() => {
            const r = bare();
            step(r, { dir: null, fire: true });
            const first = { ...r.shots[0] };
            runFor(r, 0.3, { dir: null, fire: true });
            return { dir: first.dir, count: r.shots.length, up: r.shots[0].y < first.y, x: r.shots[0].x === r.keeper.x };
        });
        expect(seen).toEqual({ dir: 'up', count: 1, up: true, x: true });
    });

    test('a stone breaks one piece of hedge, and wall stops it', async ({ page }) => {
        const seen = await page.evaluate(() => [HEDGE, STONE].map((tile) => {
            const r = bare([[4, 9, tile], [4, 8, tile]]);
            step(r, { dir: null, fire: true });
            const { broke } = runFor(r, 1);
            return [broke, r.grid[9][4] === OPEN, r.grid[8][4] === tile, r.shots.length];
        }));
        expect(seen).toEqual([[[[4, 9]], true, true, 0], [[], false, true, 0]]);
    });

    test('a stone that leaves the field is gone, and another can follow', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            step(r, { dir: null, fire: true });
            runFor(r, 2);
            const gone = r.shots.length;
            step(r, { dir: null, fire: true });
            return [gone, r.shots.length];
        })).toEqual([0, 1]);
    });

    test('a boar that is hit runs off, for 100 points times the field', async ({ page }) => {
        expect(await page.evaluate(() => [0, 4].map((field) => {
            const r = bare([], [[4, 8], [12, 2]]);
            r.field = field;
            step(r, { dir: null, fire: true });
            const { hit } = runFor(r, 1);
            return [hit, r.score, r.left, r.boars.length];
        }))).toEqual([[1, 100, 1, 1], [1, 500, 1, 1]]);
    });
});

test.describe('boars', () => {
    test('come from the wood at the top, one after another, no more than the field holds', async ({ page }) => {
        const seen = await page.evaluate(() => {
            const r = newRun(0);
            r.keeper.shield = 1e9;
            const places = new Set();
            let most = 0;
            let before = 0;
            for (let i = 0; i < 20 / DT && r.vine; i++) {
                step(r, STILL);
                if (r.boars.length > before) { const b = r.boars.at(-1); places.add(Math.floor(b.x / CELL)); }
                before = r.boars.length;
                most = Math.max(most, before);
            }
            return { places: [...places].sort((a, b) => a - b), most, limit: mostAtOnce(0) };
        });
        expect(seen.places).toEqual([0, 7, 14]);
        expect(seen.most).toBe(seen.limit);
    });

    test('a clod breaks hedge, spares other boars, and costs the keeper a life', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([[4, 11, HEDGE]], [[4, 9]]);
            r.keeper.y = middle(13);
            const toss = (x, y) => r.shots.push({ x, y, dir: 'down', mine: false, by: null });
            toss(middle(4), middle(7));
            const first = runFor(r, 1);
            toss(middle(4), middle(11));
            const second = runFor(r, 1);
            return [first.broke, first.hit, first.hurt, second.hurt, r.lives];
        })).toEqual([[[4, 11]], 0, 0, 1, 2]);
    });

    test('a field holds every boar it promises', async ({ page }) => {
        const seen = await page.evaluate(() => {
            const r = newRun(0);
            r.keeper.shield = 1e9;
            let came = 0;
            for (let i = 0; i < 200 / DT; i++) {
                r.boars.forEach((b) => { b.toss = 1e9; });
                const now = step(r, STILL);
                if (now.end) return { end: now.end, came, promised: boarsIn(0) };
                if (r.boars.length) { r.shots.push({ x: r.boars[0].x, y: r.boars[0].y, dir: 'up', mine: true, by: null }); came++; }
            }
            return null;
        });
        expect(seen.end).toBe('cleared');
        expect(seen.came).toBe(seen.promised);
    });
});

test.describe('the keeper hurt', () => {
    test('is away for a second and comes back sheltered for two', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            const clod = () => r.shots.push({ x: r.keeper.x, y: r.keeper.y - 20, dir: 'down', mine: false, by: null });
            clod();
            runFor(r, 0.2);
            const away = r.keeper.down > 0;
            runFor(r, 1);
            const back = [r.keeper.down, Math.floor(r.keeper.x / CELL), Math.floor(r.keeper.y / CELL)];
            clod();
            runFor(r, 0.5);
            const sheltered = r.lives;
            runFor(r, 1.5);
            clod();
            runFor(r, 0.5);
            return [away, back, sheltered, r.lives];
        })).toEqual([true, [0, 4, 14], 2, 1]);
    });

    test('never comes back on top of a boar', async ({ page }) => {
        const seen = await page.evaluate(() => {
            const r = bare([], [[4, 14]]);
            r.keeper.down = 0.1;
            runFor(r, 0.5);
            const beside = [r.keeper.down, Math.floor(r.keeper.x / CELL)];
            const x = r.keeper.x;
            runFor(r, 0.2, { dir: 'right', fire: false });
            return [beside, r.keeper.x > x];
        });
        expect(seen).toEqual([[0, 10], true]);
    });

    test('the last life ends it', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            r.lives = 1;
            r.shots.push({ x: r.keeper.x, y: r.keeper.y - 20, dir: 'down', mine: false, by: null });
            return [runFor(r, 1).end, r.lives];
        })).toEqual(['hurt', 0]);
    });
});

test.describe('the vine', () => {
    test('a clod that reaches it ends the game, whatever lives are left', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            r.shots.push({ x: middle(7), y: middle(12), dir: 'down', mine: false, by: null });
            return [runFor(r, 1).end, r.vine, r.lives];
        })).toEqual(['wasted', false, 3]);
    });

    test('so does the keeper’s own stone', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            r.keeper.dir = 'right';
            step(r, { dir: null, fire: true });
            return runFor(r, 1).end;
        })).toBe('own');
    });
});

test.describe('the end of a field', () => {
    const clear = (page, field, lives) => page.evaluate(([f, l]) => {
        const r = bare([[1, 1, HEDGE], [2, 1, HEDGE], [3, 1, STONE]], [[4, 9]]);
        Object.assign(r, { field: f, lives: l });
        step(r, { dir: null, fire: true });
        let now;
        do { now = step(r, STILL); } while (!now.end);
        return { end: now.end, gained: now.gained, score: r.score, lives: r.lives };
    }, [field, lives]);

    test('each piece of hedge still standing is worth 20', async ({ page }) => {
        expect(await clear(page, 0, 3)).toEqual({ end: 'cleared', gained: false, score: 100 + 40, lives: 3 });
    });

    test('fields 4 and 8 give a life, up to five', async ({ page }) => {
        expect(await clear(page, 3, 3)).toMatchObject({ gained: true, lives: 4 });
        expect(await clear(page, 7, 5)).toMatchObject({ gained: false, lives: 5 });
    });

    test('the last field pays 500 for each life', async ({ page }) => {
        expect(await clear(page, 11, 2)).toMatchObject({ gained: false, score: 1200 + 40 + 1000 });
    });
});

test.describe('the twelve fields', () => {
    test('are twelve, all different, each with its verse', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS);
        expect(fields).toHaveLength(12);
        expect(new Set(fields.map((f) => f.name)).size).toBe(12);
        expect(new Set(fields.map((f) => f.half.join())).size).toBe(12);
        for (const f of fields) {
            expect(f.verse.length, f.name).toBeGreaterThan(20);
            expect(f.ref, f.name).toMatch(/^([1-3] )?[A-Z][A-Za-z ]+ \d+:\d+$/);
        }
    });

    test('are whole: 15 by 15, a hedge round the vine, and a way from the wood without breaking anything', async ({ page }) => {
        const all = await page.evaluate(() => FIELDS.map((f, i) => {
            const { grid } = newRun(i);
            const open = reach(grid, HOMES[0]);
            const near = reach(grid, GATES[0]);
            return {
                name: f.name,
                shape: f.half.length === ROWS && f.half.every((row) => /^[.#o]{8}$/.test(row)),
                fort: FORT.every(([cx, cy]) => grid[cy][cx] === HEDGE) && grid[VINE[1]][VINE[0]] === OPEN,
                ways: [...GATES, ...HOMES].every((c) => open.has(c.join())),
                closed: grid.flat().filter((t) => t === OPEN).length - 1 - near.size,
                hedge: countHedge(grid),
                stone: grid.flat().filter((t) => t === STONE).length,
            };
        }));
        for (const f of all) {
            expect(f, f.name).toMatchObject({ shape: true, fort: true, ways: true, closed: 0 });
            expect(f.hedge, f.name).toBeGreaterThan(15);
        }
        expect(all[0].stone).toBeLessThan(all[11].stone);
    });

    test('grow harder, and a boar never outruns the keeper', async ({ page }) => {
        const all = await page.evaluate(() => FIELDS.map((_, i) => [boarsIn(i), boarSpeed(i), -tossEvery(i), mostAtOnce(i)]));
        for (let i = 1; i < 12; i++) for (let k = 0; k < 4; k++) expect(all[i][k]).toBeGreaterThanOrEqual(all[i - 1][k]);
        expect(all[11][1]).toBeLessThan(await page.evaluate(() => KEEPER_SPEED));
    });

    test('an ordinary player can clear every one, and the first more often than not', async ({ page }) => {
        test.setTimeout(120_000);
        const wins = await page.evaluate(() => FIELDS.map((_, i) => {
            let won = 0;
            for (let seed = 1; seed <= 20; seed++) if (playField(i, seed).end === 'cleared') won++;
            return won;
        }));
        console.log('fields cleared out of 20:', wins.join(' '));
        expect(wins[0]).toBeGreaterThanOrEqual(13);
        for (const [i, won] of wins.entries()) expect(won, `field ${i + 1}`).toBeGreaterThanOrEqual(3);
    });

    test('the same seed plays the same, another does not', async ({ page }) => {
        const [a, b, c] = await page.evaluate(() => [5, 5, 6].map((seed) => {
            const r = newRun(2, 0, 3, seed);
            runFor(r, 6);
            return r.boars.map((o) => [o.x, o.y]);
        }));
        expect(a).toEqual(b);
        expect(a).not.toEqual(c);
    });
});

test.describe('what the browser remembers', () => {
    test('keeps five, best first, and the older ahead of an equal', async ({ page }) => {
        const ranks = await page.evaluate(() => [300, 100, 500, 300, 200, 50, 400].map((s, i) => addScore(`N${i}`, s, 1)));
        expect(ranks).toEqual([0, 1, 0, 2, 3, -1, 1]);
        expect((await stored(page, KEYS.scores)).map((s) => [s.name, s.score])).toEqual([['N2', 500], ['N6', 400], ['N0', 300], ['N3', 300], ['N4', 200]]);
        expect(await page.evaluate(() => addScore('Zero', 0, 1))).toBe(-1);
    });

    test('names are trimmed to twelve letters, and an empty one becomes Keeper', async ({ page }) => {
        expect(await page.evaluate(() => ['  Ruth   of Moab and Bethlehem ', '   ', null, '🍇'.repeat(20)].map(cleanName)))
            .toEqual(['Ruth of Moab', 'Keeper', 'Keeper', '🍇'.repeat(12)]);
    });

    for (const bad of ['{', 'null', '7', '[null, 3, {"name":"x"}, {"name":"y","score":-4,"field":1}, {"name":"z","score":9,"field":99}]']) {
        test(`copes with ${bad.slice(0, 20)} where the scores should be`, async ({ page }) => {
            await open(page, { [KEYS.scores]: bad, [KEYS.save]: bad, [KEYS.reached]: bad === '7' ? '99' : bad });
            expect(await page.evaluate(() => [loadScores(), loadRun(), loadReached()])).toEqual([[], null, bad === '7' ? 12 : 1]);
        });
    }

    test('works without storage at all', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.reload();
        expect(await page.evaluate(() => { addScore('Ruth', 10, 1); return loadScores(); })).toEqual([{ name: 'Ruth', score: 10, field: 1 }]);
    });
});
