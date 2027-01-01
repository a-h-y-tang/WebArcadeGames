// The twelve roads: what is on them, and whether they can be driven.
const { test, expect } = require('@playwright/test');
const { open, playRoad } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve, each with its own name, verse and note', async ({ page }) => {
    const roads = await page.evaluate(() => ROADS);
    expect(roads).toHaveLength(12);
    expect(new Set(roads.map((r) => r.name)).size).toBe(12);
    for (const r of roads) {
        expect(r.ref, r.name).toMatch(/^Genesis \d+:\d+$/);
        expect(r.verse.length, r.name).toBeGreaterThan(20);
        expect(r.note.length, r.name).toBeGreaterThan(10);
    }
});

test('they get faster, up to the old top speed', async ({ page }) => {
    const speeds = await page.evaluate(() => ROADS.map((r) => r.speed));
    for (let i = 1; i < speeds.length; i++) expect(speeds[i][0]).toBeGreaterThan(speeds[i - 1][0]);
    expect(speeds[11][1]).toBe(460);
});

test('every hazard planned turns up, never closer together than a leap', async ({ page }) => {
    const roads = await page.evaluate(() => ROADS.map((r, i) => {
        seedRng(7);
        layRoad(i + 1);
        const air = (-2 * JUMP_V) / GRAVITY;
        const plan = [...ahead].sort((a, b) => a.at - b.at);
        const gaps = plan.slice(1).map((h, k) => (h.at - plan[k].at - (plan[k].w || 0)) / roadSpeed(h.at));
        const wanted = Object.values(r.hazards).reduce((a, b) => a + b, 0);
        return { count: plan.length, wanted, closest: Math.min(...gaps), air, last: plan.at(-1).kind, room: roadLength - plan.at(-1).at, wide: r.pitWidth[1], slow: r.speed[0] };
    }));
    for (const [i, r] of roads.entries()) {
        const at = `road ${i + 1}`;
        expect(r.count, at).toBe(r.wanted);
        expect(r.closest, at).toBeGreaterThan(r.air);
        expect(r.last, at).not.toBe('bird');
        expect(r.room, at).toBeGreaterThan(600); // the last one is passed before the end
        // A quarter of a second, at least, in which a leap clears the widest pit.
        expect((r.slow * r.air - 34 - r.wide) / r.slow, at).toBeGreaterThan(0.25);
    }
});

test('two journeys are not alike, and the same seed gives the same road', async ({ page }) => {
    const r = await page.evaluate(() => {
        const lay = (s) => { if (s) seedRng(s); layRoad(5); return JSON.stringify(ahead); };
        return [lay() === lay(), lay(9) === lay(9)];
    });
    expect(r).toEqual([false, true]);
});

test('an ordinary driver can finish each road, and takes a sensible time', async ({ page }) => {
    test.setTimeout(60_000);
    for (let n = 1; n <= 12; n++) {
        const runs = [];
        for (const seed of [11, 22, 33, 44, 55, 66]) runs.push(await page.evaluate(playRoad, { n, seed }));
        const cleared = runs.filter((r) => r.cleared);
        expect(cleared.length, `road ${n}: ${JSON.stringify(runs)}`).toBeGreaterThanOrEqual(4);
        for (const r of cleared) {
            expect(r.seconds, `road ${n}`).toBeGreaterThan(20);
            expect(r.seconds, `road ${n}`).toBeLessThan(75);
        }
    }
});

test('doing nothing finishes no road', async ({ page }) => {
    const r = await page.evaluate(() => ROADS.map((_, i) => {
        startGame(i + 1);
        for (let t = 0; t < 9000 && state === 'playing'; t++) step(1 / 60);
        return state;
    }));
    expect(r).toEqual(Array(12).fill('over'));
});
