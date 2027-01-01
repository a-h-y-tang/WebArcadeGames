// The rules by themselves: sheep, hurdles, closing land off, and points.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('towns', () => {
    test('there are twelve, and they get no easier in flock or pace', async ({ page }) => {
        const towns = await page.evaluate(() => TOWNS.map((t) => [t.ewes + t.lambs, t.speed]));
        expect(towns).toHaveLength(12);
        for (let i = 1; i < towns.length; i++) expect(towns[i][1]).toBeGreaterThanOrEqual(towns[i - 1][1]);
        expect(towns[11][0]).toBeGreaterThan(towns[0][0]);
    });

    test('every pasture is one piece, ringed with stone, and none of it is closed yet', async ({ page }) => {
        const bad = await page.evaluate(() => TOWNS.map((_, i) => {
            const f = emptyField(i + 1);
            const start = f.grid.flat().indexOf(OPEN);
            addSheep(f, 'lamb', ((start % COLS) + 0.5) * TILE, (Math.floor(start / COLS) + 0.5) * TILE, 0, 0);
            const ring = f.grid.every((row, r) => row.every((v, c) => !isBorder(c, r) || v === SOLID));
            const open = f.grid.flat().filter((v) => v === OPEN).length;
            return ring && open === f.size && emptyRegions(f).length === 0 && percentClosed(f) === 0;
        }).flatMap((ok, i) => (ok ? [] : [TOWNS[i].name])));
        expect(bad).toEqual([]);
    });

    test('the flock starts on open grass, each in its own cell, at the town\'s pace', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            for (let i = 0; i < 120; i++) {
                const n = (i % TOWNS.length) + 1;
                const f = newField(n);
                const cells = new Set();
                for (const s of f.sheep) {
                    const c = Math.floor(s.x / TILE);
                    const r = Math.floor(s.y / TILE);
                    cells.add(`${c},${r}`);
                    if (f.grid[r][c] !== OPEN) out.push(`town ${n}: in something solid`);
                    const pace = TOWNS[n - 1].speed * KINDS[s.kind].pace;
                    if (Math.abs(Math.hypot(s.vx, s.vy) - pace) > 0.001) out.push(`town ${n}: wrong pace`);
                }
                if (cells.size !== TOWNS[n - 1].ewes + TOWNS[n - 1].lambs) out.push(`town ${n}: shared a cell`);
            }
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('every town can be finished', async ({ page }) => {
        // A player who can see one hurdle ahead: tries spots on a copy, and
        // sets the best one that stands.
        const unfinished = await page.evaluate(() => {
            let seed = 7;
            const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
            const copy = (f) => JSON.parse(JSON.stringify(f));
            const settle = (f) => {
                for (let i = 0; i < 400; i++) {
                    const what = stepField(f);
                    if (what) return what;
                }
                return { type: 'fell' };
            };
            return TOWNS.filter((_, i) => {
                const f = newField(i + 1, random);
                while (f.time < 120) {
                    let best = null;
                    for (let k = 0; k < 15; k++) {
                        const at = [1 + Math.floor(random() * 28), 1 + Math.floor(random() * 18), random() < 0.5 ? 'v' : 'h'];
                        const g = copy(f);
                        if (!setHurdle(g, ...at) || settle(g).type === 'fell') continue;
                        if (!best || g.closed > best.closed) best = { closed: g.closed, at };
                    }
                    if (best) {
                        setHurdle(f, ...best.at);
                        if (settle(f).cleared) return false;
                    } else {
                        for (let s = 0; s < 30; s++) stepField(f);
                    }
                }
                return true;
            }).map((t) => t.name);
        });
        expect(unfinished).toEqual([]);
    });
});

test.describe('sheep', () => {
    test('walk at their own speed and turn at a wall', async ({ page }) => {
        const got = await page.evaluate(() => {
            const f = emptyField(1);
            const s = addSheep(f, 'ewe', 300, 240, 120, 0);
            for (let i = 0; i < 60; i++) stepField(f);
            const x = s.x;
            s.x = 28.5 * TILE;
            for (let i = 0; i < 30; i++) stepField(f);
            return { x, vx: s.vx, inside: s.x + s.radius <= 29 * TILE };
        });
        expect(got.x).toBeCloseTo(360, 3);
        expect(got.vx).toBe(-120);
        expect(got.inside).toBe(true);
    });

    test('turn both ways in a corner', async ({ page }) => {
        const v = await page.evaluate(() => {
            const f = emptyField(1);
            const s = addSheep(f, 'ewe', 1.5 * TILE, 1.5 * TILE, -100, -100);
            for (let i = 0; i < 30; i++) stepField(f);
            return [s.vx, s.vy];
        });
        expect(v).toEqual([100, 100]);
    });

    test('never end up inside anything solid, in any town, for a minute', async ({ page }) => {
        const inside = await page.evaluate(() => TOWNS.some((_, i) => {
            const f = newField(i + 1);
            for (let k = 0; k < 7200; k++) {
                stepField(f);
                if (f.sheep.some((s) => touches(f, s.x, s.y, s.radius, SOLID))) return true;
            }
            return false;
        }));
        expect(inside).toBe(false);
    });
});

test.describe('hurdles', () => {
    test('grow from both ends, sixteen cells a second', async ({ page }) => {
        const cells = await page.evaluate(() => {
            const f = emptyField(1);
            addSheep(f, 'ewe', 60, 60, 0, 0);
            setHurdle(f, 12, 10, 'h');
            for (let i = 0; i < 31; i++) stepField(f);
            return f.wall.cells.map(([c]) => c).sort((a, b) => a - b);
        });
        expect(cells).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16]);
    });

    test('stand as soon as both ends meet something', async ({ page }) => {
        const got = await page.evaluate(() => {
            const f = emptyField(1);
            addSheep(f, 'ewe', 60, 60, 0, 0);
            setHurdle(f, 12, 1, 'v');           // seventeen cells to go, one way only
            let n = 0;
            while (f.wall && n < 1000) { stepField(f); n++; }
            return { seconds: n / 120, kind: f.kind[18][12] };
        });
        expect(got.kind).toBe('hurdle-v');
        expect(got.seconds).toBeCloseTo(17 / 16, 1);
    });

    test('are refused on stone, on a sheep, and while another is going up', async ({ page }) => {
        const got = await page.evaluate(() => {
            const f = emptyField(3);
            addSheep(f, 'ewe', 5.5 * TILE, 5.5 * TILE, 0, 0);
            const [, c, r] = TOWNS[2].things[0];
            return [setHurdle(f, 0, 5, 'v'), setHurdle(f, c, r, 'v'), setHurdle(f, 5, 5, 'v'), setHurdle(f, -3, 99, 'h'),
                setHurdle(f, 15, 5, 'v'), setHurdle(f, 20, 5, 'v')];
        });
        expect(got).toEqual([false, false, false, false, true, false]);
    });

    test('end against a rock', async ({ page }) => {
        const got = await page.evaluate(() => {
            const f = emptyField(3);
            const [, c, r] = TOWNS[2].things[0];
            return { seen: reach(f, c, r + 5, 'v')[0], top: r + 2, c };
        });
        expect(got.seen).toEqual([got.c, got.top]);
    });

    test('fall when a sheep runs into them, and give the grass back', async ({ page }) => {
        const got = await page.evaluate(() => {
            const f = emptyField(1);
            addSheep(f, 'ewe', 10.5 * TILE, 10.5 * TILE, 120, 0);
            setHurdle(f, 12, 10, 'v');
            let what = null;
            while (!what) what = stepField(f);
            const open = f.grid.flat().filter((v) => v === OPEN).length;
            return { type: what.type, open, size: f.size, wall: f.wall, fallen: f.fallen.length };
        });
        expect(got).toEqual({ type: 'fell', open: 504, size: 504, wall: null, fallen: 1 });
    });

    test('fall when they grow into a sheep that is standing still', async ({ page }) => {
        expect(await page.evaluate(() => {
            const f = emptyField(1);
            addSheep(f, 'ewe', 12.5 * TILE, 3.5 * TILE, 0, 0);
            setHurdle(f, 12, 10, 'v');
            let what = null;
            while (!what) what = stepField(f);
            return what.type;
        })).toBe('fell');
    });
});

test.describe('closing land off', () => {
    const shutOff = (page, sheep) => page.evaluate((flock) => {
        const f = emptyField(1);
        for (const [c, r] of flock) addSheep(f, 'ewe', (c + 0.5) * TILE, (r + 0.5) * TILE, 0, 0);
        setHurdle(f, 20, 10, 'v');
        let what = null;
        while (!what) what = stepField(f);
        return { shut: what.shut.length, percent: percentClosed(f), town: f.kind[5][25], left: f.grid[5][5], cleared: what.cleared };
    }, sheep);

    test('the side with no sheep in it is closed', async ({ page }) => {
        const got = await shutOff(page, [[5, 10]]);
        expect(got.shut).toBe(8 * 18);
        expect(got.percent).toBeCloseTo((9 * 18 / 504) * 100, 5);
        expect(got.town).toBe('town');
        expect(got.left).toBe(0);
        expect(got.cleared).toBe(false);
    });

    test('nothing is closed when there are sheep on both sides', async ({ page }) => {
        expect((await shutOff(page, [[5, 10], [25, 10]])).shut).toBe(0);
    });
});

test.describe('points', () => {
    test('a finished town pays for its number, for land past the goal, and for daylight', async ({ page }) => {
        expect(await page.evaluate(() => {
            const f = emptyField(4);
            f.closed = Math.floor(f.size * 0.7999);  // 75 needed, 79 and a bit closed
            f.time = 30;
            return townPoints(f);
        })).toEqual({ town: 1000, over: 200, daylight: 600 });
    });

    test('daylight runs out but never costs anything', async ({ page }) => {
        expect(await page.evaluate(() => { const f = emptyField(1); f.time = 500; return daylightPoints(f); })).toBe(0);
    });
});
