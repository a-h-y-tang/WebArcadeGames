// The twelve roads: what is on them, and that each can really be ridden.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('twelve roads carry 127 letters, on the four mounts of Esther 8:10', async ({ page }) => {
    const roads = await page.evaluate(() => ROADS.map((r, i) => ({ ...r, built: buildRoad(i + 1).letters.length })));
    expect(roads).toHaveLength(12);
    expect(new Set(roads.map((r) => r.name)).size).toBe(12);
    for (const r of roads) {
        expect(r.verse.length).toBeGreaterThan(20);
        expect(r.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
        expect(r.built, r.name).toBe(r.letters);
    }
    expect(roads.reduce((sum, r) => sum + r.built, 0)).toBe(127);
    expect(roads.map((r) => r.mount)).toEqual(['horse', 'mule', 'camel', 'dromedary'].flatMap((m) => [m, m, m]));
});

test('a road is the same every time', async ({ page }) => {
    expect(await page.evaluate(() => JSON.stringify(buildRoad(7)) === JSON.stringify(buildRoad(7)))).toBe(true);
});

test('roads only get faster, and each new mount meets something new', async ({ page }) => {
    const { speeds, kinds } = await page.evaluate(() => ({
        speeds: ROADS.map((r) => r.speed),
        kinds: ROADS.map((_, i) => [...new Set(buildRoad(i + 1).things.map((t) => t.kind))]),
    }));
    for (let i = 1; i < 12; i++) expect(speeds[i]).toBeGreaterThan(speeds[i - 1]);
    expect(kinds[0].sort()).toEqual(['cart', 'stones']);
    for (const [road, kind] of [[4, 'flock'], [7, 'camels'], [10, 'chariot']]) {
        expect(kinds[road - 1]).toContain(kind);
        for (let n = 1; n < road; n++) expect(kinds[n - 1]).not.toContain(kind);
    }
});

test('every road can be ridden with no stumble and every letter delivered', async ({ page }) => {
    const rides = await page.evaluate(() => ROADS.map((_, i) => {
        startGame(i + 1);
        let ms = 0;
        for (; state === 'running' && ms < 180000; ms += 10) {
            // Goes to a row's gap only once the row before it is behind.
            const row = road.rows.find((r) => r.end > dist);
            if (row) headFor(row.lane);
            step(10);
        }
        return { state, lives, won, delivered, letters: ROADS[i].letters, seconds: ms / 1000 };
    }));
    rides.forEach((r, i) => {
        const where = `road ${i + 1}`;
        expect(r.won || r.state === 'cleared', where).toBe(true);
        expect(r.lives, where).toBeGreaterThanOrEqual(3);
        expect(r.delivered, where).toBe(r.letters);
        expect(r.seconds, where).toBeGreaterThan(20);
        expect(r.seconds, where).toBeLessThan(60);
    });
});

test('nothing on a road passes through anything else in its lane', async ({ page }) => {
    const clashes = await page.evaluate(() => {
        const found = [];
        for (let n = 1; n <= ROADS.length; n++) {
            const built = buildRoad(n);
            const all = [...built.things, ...built.letters];
            for (let d = 0; d < built.length; d += 25) {
                const seen = all.map((t) => ({ t, top: topOf(t, d), x: xOf(t, d) }))
                    .filter((s) => s.top < H && s.top + KINDS[s.t.kind].len > 0);
                seen.forEach((a, i) => seen.slice(i + 1).forEach((b) => {
                    if (Math.abs(a.x - b.x) < 40 && a.top < b.top + KINDS[b.t.kind].len && b.top < a.top + KINDS[a.t.kind].len) {
                        found.push([n, d, a.t.kind, b.t.kind]);
                    }
                }));
            }
        }
        return found;
    });
    expect(clashes).toEqual([]);
});
