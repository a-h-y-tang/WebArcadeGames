// The twelve places: well made, winnable, and harder as they go.
const { test, expect } = require('@playwright/test');
const { open, playPlace } = require('./helpers');

test.describe.configure({ mode: 'parallel' });

test('there are twelve, each with a name, a verse and a note of its own', async ({ page }) => {
    await open(page);
    const places = await page.evaluate(() => PLACES);
    expect(places).toHaveLength(12);
    for (const key of ['name', 'verse', 'ref', 'note']) expect(new Set(places.map((p) => p[key])).size).toBe(12);
    expect(places[11].ref).toBe('Isaiah 31:5');
});

test('every ledge stays on the board and above the highest water, wherever it swings', async ({ page }) => {
    await open(page);
    const bad = await page.evaluate(() => PLACES.flatMap((p) => p.ledges.filter(([x, y, w, by = 0]) => (
        x - Math.abs(by) < 0 || x + w + Math.abs(by) > W || y < 60 || y + 16 > (p.flood || WATER_Y) || w < 80
    )).map((l) => `${p.name} ${l}`)));
    expect(bad).toEqual([]);
});

test('no two ledges lie across each other', async ({ page }) => {
    await open(page);
    const bad = await page.evaluate(() => PLACES.flatMap((p) => p.ledges.flatMap(([x, y, w, by = 0], i) => (
        p.ledges.slice(i + 1).filter(([a, b, c, d = 0]) => {
            const reach = Math.abs(by) + Math.abs(d);
            return Math.abs(y - b) < 50 && x < a + c + reach && a < x + w + reach;
        }).map((o) => `${p.name}: ${y} and ${o[1]}`)))));
    expect(bad).toEqual([]);
});

test('the nest is never on a moving ledge', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => PLACES.every((p) => !p.ledges[0][3]))).toBe(true);
});

test('water that rises stops at its mark', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => PLACES.map((p, i) => {
        if (!p.flood) return null;
        startGame(i + 1);
        const from = water;
        for (let t = 0; t < 120000; t += 10) { swallow.y = 100; swallow.vy = 0; swallow.shelter = 1e9; step(10); }
        return [from, water, p.flood];
    }).filter(Boolean));
    expect(r.length).toBeGreaterThan(1);
    for (const [from, to, mark] of r) {
        expect(from).toBeGreaterThan(mark);
        expect(to).toBe(mark);
    }
});

for (let n = 1; n <= 12; n++) {
    test(`place ${n} can be cleared by an ordinary player`, async ({ page }) => {
        test.setTimeout(60_000);
        await open(page);
        const results = [];
        for (let seed = 1; seed <= 24; seed++) results.push(await page.evaluate(playPlace, { n, seed: seed * 7919 }));
        expect(results.filter((r) => r.cleared).length, JSON.stringify(results)).toBeGreaterThanOrEqual(3);
        for (const r of results) expect(r.seconds).toBeLessThan(400); // nobody is stuck for ever
    });
}

test('the last four places are harder than the first four', async ({ page }) => {
    test.setTimeout(90_000);
    await open(page);
    const lost = async (places) => {
        let sum = 0;
        for (const n of places) for (let seed = 1; seed <= 6; seed++) sum += 3 - (await page.evaluate(playPlace, { n, seed: seed * 104729 })).lives;
        return sum;
    };
    expect(await lost([9, 10, 11])).toBeGreaterThan(await lost([1, 2, 3]));
});

test('sitting on the nest does not clear a place', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => { startGame(1); for (let t = 0; t < 180000 && state === 'playing'; t += 10) step(10); return [state, won]; });
    expect(r).toEqual(['over', false]);
});
