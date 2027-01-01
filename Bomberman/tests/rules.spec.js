// The rules, the twelve fields and what the browser remembers.
const { test, expect } = require('@playwright/test');
const { KEYS, open, stored } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('walking', () => {
    test('goes from cell to cell at an even speed, and stops on one', async ({ page }) => {
        const moved = await page.evaluate(() => ['up', 'down', 'left', 'right'].map((dir) => {
            const r = bare();
            stand(r, 6, 5);
            runFor(r, 0.3, go(dir));
            const going = place(r.farmer);
            runFor(r, 0.5);
            const { x, y } = place(r.farmer);
            return [Math.hypot(going.x - 6, going.y - 5), x - 6, y - 5];
        }));
        for (const [far] of moved) expect(far).toBeCloseTo(0.3 / 0.13, 1);
        expect(moved.map(([, x, y]) => [x + 0, y + 0])).toEqual([[0, -3], [0, 3], [-3, 0], [3, 0]]);
    });

    test('stone, thorns and a bundle stop the farmer', async ({ page }) => {
        expect(await page.evaluate(() => ['stone', 'thorns', 'bundle'].map((what) => {
            const r = bare(what === 'bundle' ? [] : [[5, 3, what === 'stone' ? STONE : THORNS]]);
            if (what === 'bundle') r.bundles.push(bundle(5, 3, 99));
            stand(r, 3, 3);
            runFor(r, 1, go('right'));
            return [r.farmer.col, r.farmer.dir];
        }))).toEqual([[4, 'right'], [4, 'right'], [4, 'right']]);
    });

    test('a turn can be held ready until there is a gap to take', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([[2, 2, STONE], [3, 2, STONE]]);
            runFor(r, 1, go('down', 'right'));
            return [r.farmer.col, r.farmer.row];
        })).toEqual([1, 9]);
        expect(await page.evaluate(() => {
            const r = bare([[1, 2, STONE], [2, 2, STONE], [3, 2, STONE]]);
            runFor(r, 1, go('down', 'right'));
            return [r.farmer.col, r.farmer.row > 1];
        })).toEqual([4, true]);
    });
});

test.describe('bundles of sticks', () => {
    test('lie where the farmer is, one at a time at first', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            stand(r, 5, 5);
            step(r, { ways: [], lay: true });
            step(r, { ways: [], lay: true });
            runFor(r, 0.3, go('right'));
            step(r, { ways: [], lay: true });
            return r.bundles.map((b) => [b.col, b.row, b.reach]);
        })).toEqual([[5, 5, 1]]);
    });

    test('never two in one cell, however many may lie', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            r.most = 3;
            step(r, { ways: [], lay: true });
            step(r, { ways: [], lay: true });
            const one = r.bundles.length;
            runFor(r, 0.2, go('right'));
            step(r, { ways: [], lay: true });
            return [one, r.bundles.length];
        })).toEqual([1, 2]);
    });

    test('blaze after two seconds, each way, for half a second', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            r.reach = 2;
            stand(r, 6, 5);
            step(r, { ways: [], lay: true });
            stand(r, 1, 1);
            runFor(r, 1.9);
            const before = burning(r).length;
            runFor(r, 0.15);
            const during = burning(r);
            runFor(r, 0.5);
            return [before, during, burning(r).length, r.bundles.length];
        })).toEqual([0, ['4,5', '5,5', '6,3', '6,4', '6,5', '6,6', '6,7', '7,5', '8,5'], 0, 0]);
    });

    test('stone stops the fire; thorns burn and stop it too', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([[7, 5, STONE], [5, 5, THORNS], [4, 5, THORNS]]);
            r.reach = 3;
            r.bundles = [bundle(6, 5, 0, 3)];
            const { burnt } = runFor(r, 0.1);
            return [burnt, r.score, tileAt(r.grid, 5, 5) === OPEN, tileAt(r.grid, 4, 5) === THORNS, burning(r).includes('8,5')];
        })).toEqual([['5,5'], 10, true, true, false]);
    });

    test('fire sets off another bundle, and the two burn only one depth of thorns', async ({ page }) => {
        for (const order of [[0, 1], [1, 0]]) {
            expect(await page.evaluate((o) => {
                const r = bare([[6, 5, THORNS], [7, 5, THORNS]]);
                const two = [bundle(5, 5, 0, 3), bundle(4, 5, 9, 3)];
                r.bundles = o.map((i) => two[i]);
                const { burnt } = runFor(r, 0.1);
                return [burnt, r.bundles.length, r.score];
            }, order)).toEqual([['6,5'], 0, 10]);
        }
    });
});

test.describe('gifts', () => {
    test('come to light when their thorns burn, and the fire leaves them', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([[6, 5, THORNS]]);
            r.gifts.set('6,5', 'oil');
            r.bundles = [bundle(5, 5)];
            runFor(r, 1);
            return [tileAt(r.grid, 6, 5) === OPEN, r.gifts.get('6,5')];
        })).toEqual([true, 'oil']);
    });

    test('oil makes the fire reach further, a bundle lets one more lie, up to six', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            r.gifts.set('2,1', 'oil').set('3,1', 'sticks');
            const { found } = runFor(r, 0.5, go('right'));
            const first = [found, r.reach, r.most, r.score, r.gifts.size];
            Object.assign(r, { reach: 6, most: 6 });
            r.gifts.set('1,1', 'oil').set('2,1', 'sticks');
            runFor(r, 1, go('left'));
            return [first, r.reach, r.most, r.score];
        })).toEqual([[['oil', 'sticks'], 2, 2, 100, 0], 6, 6, 200]);
    });

    test('every field hides three of oil and two of sticks, all under thorns', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            FIELDS.forEach((_, f) => {
                for (let seed = 0; seed < 40; seed++) {
                    const r = newRun(f, 0, 3, seed);
                    const kinds = [...r.gifts.values()].sort().join();
                    const hidden = [...r.gifts.keys()].every((k) => tileAt(r.grid, ...k.split(',').map(Number)) === THORNS);
                    if (kinds !== 'oil,oil,oil,sticks,sticks' || !hidden) wrong.push([f, seed, kinds]);
                }
            });
            return wrong;
        });
        expect(bad).toEqual([]);
    });
});

test.describe('serpents', () => {
    test('go straight on, and turn only when something is in the way', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([], [lively(3, 5, 'right')]);
            runFor(r, serpentStep(0) * 5.5);
            const straight = [r.serpents[0].col, r.serpents[0].row];
            runFor(r, serpentStep(0) * 6);
            return [straight, r.serpents[0].dir !== 'right', canWalk(r, r.serpents[0].col, r.serpents[0].row)];
        })).toEqual([[9, 5], true, true]);
    });

    test('one shut in waits, and goes when the way is open', async ({ page }) => {
        expect(await page.evaluate(() => {
            const walls = [[4, 5, THORNS], [6, 5, THORNS], [5, 4, THORNS], [5, 6, THORNS]];
            const r = bare(walls, [lively(5, 5, 'left')]);
            runFor(r, 2);
            const shut = [r.serpents[0].col, r.serpents[0].row];
            r.grid[5][6] = OPEN;
            runFor(r, 0.3);
            return [shut, r.serpents[0].col];
        })).toEqual([[5, 5], 6]);
    });

    test('fire drives them off for 100, all that it reaches', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([], [quiet(5, 4), quiet(6, 5), quiet(9, 9)]);
            r.bundles = [bundle(5, 5)];
            return [runFor(r, 0.1).caught, r.serpents.length, r.score];
        })).toEqual([2, 1, 200]);
    });

    test('their touch costs a life, and they cannot be walked through', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([], [lively(5, 5, 'left'), quiet(11, 9)]);
            stand(r, 4, 5);
            return runFor(r, 0.3, go('right')).hurt;
        })).toBe(1);
    });
});

test.describe('lives', () => {
    test('fire costs one; the farmer comes back sheltered, with what was gathered', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            Object.assign(r, { reach: 3, most: 2 });
            stand(r, 5, 5);
            const burn = () => { r.flames = [{ col: r.farmer.col, row: r.farmer.row, left: 0.05 }]; };
            burn();
            const { hurt } = runFor(r, 0.5);
            const back = [hurt, r.lives, r.farmer.col, r.farmer.row, r.reach, r.most];
            burn();
            runFor(r, 1);
            const sheltered = r.lives;
            runFor(r, 1);
            burn();
            runFor(r, 0.1);
            return [back, sheltered, r.lives];
        })).toEqual([[1, 2, 1, 1, 3, 2], 2, 1]);
    });

    test('the shelter does not end in the middle of a fire', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare();
            r.farmer.shield = 2;
            r.bundles = [bundle(1, 1, 1.9)];
            runFor(r, 3);
            return [r.lives, r.farmer.shield];
        })).toEqual([3, 0]);
    });

    test('the last one ends it, even if the last serpent goes with it', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([], [quiet(3, 1)]);
            r.lives = 1;
            r.bundles = [bundle(2, 1)];
            return [runFor(r, 1).end, r.lives];
        })).toEqual(['hurt', 0]);
    });
});

test.describe('the end of a field', () => {
    const clear = (page, field, lives) => page.evaluate(([f, l]) => {
        const r = bare([], [quiet(6, 5)]);
        Object.assign(r, { field: f, lives: l });
        r.bundles = [bundle(5, 5)];
        const { end, gained } = runFor(r, 1);
        return { end, gained, score: r.score, lives: r.lives };
    }, [field, lives]);

    test('comes when the last serpent is gone', async ({ page }) => {
        expect(await clear(page, 0, 3)).toEqual({ end: 'cleared', gained: false, score: 100, lives: 3 });
    });

    test('fields 4 and 8 give a life, up to five', async ({ page }) => {
        expect(await clear(page, 3, 3)).toMatchObject({ gained: true, lives: 4 });
        expect(await clear(page, 7, 5)).toMatchObject({ gained: false, lives: 5 });
    });

    test('the last field pays 500 for each life', async ({ page }) => {
        expect(await clear(page, 11, 2)).toMatchObject({ gained: false, score: 1100 });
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

    test('are whole: stone all round, no ground cut off, a first corner to step out of', async ({ page }) => {
        const wrong = await page.evaluate(() => {
            const bad = [];
            FIELDS.forEach((f, i) => {
                if (f.half.length !== ROWS - 2 || !f.half.every((row) => /^[.#o_]{6}$/.test(row))) bad.push([f.name, 'shape']);
                for (let seed = 0; seed < 20; seed++) {
                    const { grid, serpents } = newRun(i, 0, 3, seed);
                    const all = grid.flat().filter((t) => t !== STONE).length;
                    if (grid.some((row, y) => row.some((t, x) => edge(x, y) && t !== STONE))) bad.push([f.name, 'wall']);
                    if (reach(grid, HOME, (t) => t !== STONE).size !== all) bad.push([f.name, 'cut off']);
                    if (![[1, 1], [2, 1], [1, 2]].every(([x, y]) => grid[y][x] === OPEN)) bad.push([f.name, 'corner']);
                    if (serpents.length !== serpentsIn(i)) bad.push([f.name, 'serpents']);
                    if (serpents.some((s) => s.col + s.row - 2 < 6 || grid[s.row][s.col] !== OPEN)) bad.push([f.name, 'too near']);
                }
            });
            return bad;
        });
        expect(wrong).toEqual([]);
    });

    test('grow harder, and a serpent never outruns the farmer', async ({ page }) => {
        const all = await page.evaluate(() => FIELDS.map((_, i) => [serpentsIn(i), serpentStep(i)]));
        expect(all[0]).toEqual([3, 0.42]);
        for (let i = 1; i < 12; i++) {
            expect(all[i][0]).toBe(all[i - 1][0] + 1);
            expect(all[i][1]).toBeLessThan(all[i - 1][1]);
        }
        expect(all[11][1]).toBeGreaterThan(2 * await page.evaluate(() => FARMER_STEP));
    });

    test('an ordinary player can clear every one, and the first more often than not', async ({ page }) => {
        test.setTimeout(120_000);
        const wins = await page.evaluate(() => FIELDS.map((_, i) => {
            let won = 0;
            for (let seed = 1; seed <= 20; seed++) if (playField(i, seed).end === 'cleared') won++;
            return won;
        }));
        expect(wins[0]).toBeGreaterThan(10);
        for (const [i, won] of wins.entries()) expect(won, `field ${i + 1}`).toBeGreaterThanOrEqual(4);
    });

    test('the same seed plays the same, another does not', async ({ page }) => {
        const [a, b, c] = await page.evaluate(() => [5, 5, 6].map((seed) => {
            const r = newRun(2, 0, 3, seed);
            runFor(r, 6);
            return [r.grid, r.serpents.map(place)];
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

    test('names are trimmed to twelve letters, and an empty one becomes Farmer', async ({ page }) => {
        expect(await page.evaluate(() => ['  Ruth   of Moab and Bethlehem ', '   ', null, '🌾'.repeat(20)].map(cleanName)))
            .toEqual(['Ruth of Moab', 'Farmer', 'Farmer', '🌾'.repeat(12)]);
    });

    test('a journey comes back with what was gathered, and a spoilt one not at all', async ({ page }) => {
        const good = { field: 4, score: 900, lives: 2, reach: 3, most: 2 };
        const seen = await page.evaluate(([g, key]) => [
            {}, { field: 12 }, { lives: 0 }, { lives: 6 }, { reach: 7 }, { reach: 0 }, { most: 'x' }, { score: -1 },
        ].map((change) => {
            localStorage.setItem(key, JSON.stringify({ ...g, ...change }));
            return loadRun();
        }), [good, KEYS.save]);
        expect(seen).toEqual([good, ...Array(7).fill(null)]);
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
