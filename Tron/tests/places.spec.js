// The twelve places: fair, open, and possible for an ordinary player.
const { test, expect } = require('@playwright/test');
const { open, playPlace } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve, each with its own name and verse', async ({ page }) => {
    const places = await page.evaluate(() => PLACES.map(({ name, verse, ref, note }) => ({ name, verse, ref, note })));
    expect(places).toHaveLength(12);
    for (const key of ['name', 'verse', 'ref', 'note']) {
        expect(new Set(places.map((f) => f[key])).size, key).toBe(12);
        expect(places.every((f) => f[key]), key).toBe(true);
    }
});

test('they get quicker and the neighbour more careful, never the other way', async ({ page }) => {
    const f = await page.evaluate(() => PLACES.map(({ pace, care }) => ({ pace, care })));
    for (let i = 1; i < f.length; i++) {
        expect(f[i].pace, `place ${i + 1}`).toBeLessThanOrEqual(f[i - 1].pace);
    }
    expect(f[11].pace).toBe(60); // the pace of the first game
    expect(f[0].care).toBeLessThan(f[11].care);
});

test('each is the same from the left as from the right, all one piece, with a clear start', async ({ page }) => {
    const bad = await page.evaluate(() => PLACES.flatMap((f, i) => {
        startGame(i + 1);
        const faults = [];
        const starts = walkers.map((t) => ({ x: t.x, y: t.y, dir: t.dir }));
        for (const { x, y, dir } of starts) ground[y][x] = EMPTY;
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (ground[y][x] !== ground[y][COLS - 1 - x]) faults.push(`uneven at ${x},${y}`);
        for (const { x, y, dir } of starts) for (let k = 0; k < 7; k++) if (ground[y + dir.dy * k][x + dir.dx * k] !== EMPTY) faults.push(`blocked start ${x},${y}`);
        const seen = new Set(['5,20']);
        const queue = [[5, 20]];
        for (const [x, y] of queue) for (const d of Object.values(DIRS)) {
            const key = `${x + d.dx},${y + d.dy}`;
            if (isOpen(x + d.dx, y + d.dy) && !seen.has(key)) { seen.add(key); queue.push([x + d.dx, y + d.dy]); }
        }
        const open = ground.flat().filter((v) => v === EMPTY).length;
        if (seen.size !== open) faults.push(`${open - seen.size} squares cut off`);
        return faults.map((t) => `${i + 1}: ${t}`);
    }));
    expect(bad).toEqual([]);
});

test('open sides are clear of anything in the way, and some places have them', async ({ page }) => {
    const r = await page.evaluate(() => {
        const blocked = [];
        PLACES.forEach((p, i) => {
            startGame(i + 1);
            for (let y = 0; y < ROWS; y++) if (inside(p.sides, y) && !(isOpen(0, y) && isOpen(COLS - 1, y))) blocked.push(`${p.name} side ${y}`);
            for (let x = 0; x < COLS; x++) if (inside(p.ends, x) && !(isOpen(x, 0) && isOpen(x, ROWS - 1))) blocked.push(`${p.name} end ${x}`);
        });
        return { blocked, open: PLACES.filter((p) => p.sides || p.ends).length, first: Boolean(PLACES[0].sides || PLACES[0].ends) };
    });
    expect(r.blocked).toEqual([]);
    expect(r.open).toBeGreaterThanOrEqual(4);
    expect(r.first).toBe(false);
});

test('an ordinary player can win every place, and not every time', async ({ page }) => {
    test.setTimeout(120_000);
    const wins = [];
    for (let n = 1; n <= 12; n++) {
        const tries = await page.evaluate(`(() => { const play = ${playPlace}; return Array.from({ length: 24 }, (_, i) => play({ n: ${n}, seed: i + 1 })); })()`);
        wins.push(tries.filter((t) => t.cleared).length);
    }
    console.log(`places won of 24: ${wins.join(' ')}`);
    for (const [i, w] of wins.entries()) expect(w, `place ${i + 1}`).toBeGreaterThanOrEqual(4);
    expect(wins[0]).toBeGreaterThanOrEqual(18);
    expect(wins[11]).toBeLessThan(wins[0]);
});
