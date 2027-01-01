// The twelve fields: well formed, different, harder as they go, and all winnable.
const { test, expect } = require('@playwright/test');
const { open, playField } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve, each with its own name, crop, swarm and verse', async ({ page }) => {
    const fields = await page.evaluate(() => FIELDS);
    expect(fields).toHaveLength(12);
    for (const key of ['name', 'swarm', 'ref']) {
        expect(new Set(fields.map((f) => JSON.stringify(f[key]))).size, key).toBe(12);
    }
    for (const f of fields) {
        expect(f.verse.length).toBeGreaterThan(20);
        expect(f.ref).toMatch(/^Joel [12]:\d+$/);
    }
});

test('every swarm fits the grid and starts inside the field', async ({ page }) => {
    const bad = await page.evaluate(() => FIELDS.flatMap((f, i) => {
        const out = [];
        if (f.swarm.length > 5) out.push(`${f.name}: too many rows`);
        for (const row of f.swarm) if (!/^[.abcHL]{11}$/.test(row)) out.push(`${f.name}: ${row}`);
        startGame(i + 1);
        if (locusts.some((l) => l.x < 0 || l.x + l.w > WIDTH || l.y + l.h > 220)) out.push(`${f.name}: outside`);
        if (new Set(locusts.map((l) => `${l.x},${l.y}`)).size !== locusts.length) out.push(`${f.name}: overlap`);
        return out;
    }));
    expect(bad).toEqual([]);
});

test('new things come one at a time: hardy at four, leapers at six', async ({ page }) => {
    const first = await page.evaluate(() => ['H', 'L'].map((k) => FIELDS.findIndex((f) => f.swarm.join('').includes(k)) + 1));
    expect(first).toEqual([4, 6]);
    // A field with leapers must let them leap, and one without must not try.
    expect(await page.evaluate(() => FIELDS.every((f) => f.swarm.join('').includes('L') === f.leapEvery > 0))).toBe(true);
});

test('the pace only ever rises', async ({ page }) => {
    const f = await page.evaluate(() => FIELDS);
    for (let i = 1; i < f.length; i++) {
        expect(f[i].speed, f[i].name).toBeGreaterThanOrEqual(f[i - 1].speed);
        expect(f[i].huskEvery, f[i].name).toBeLessThanOrEqual(f[i - 1].huskEvery);
        expect(f[i].huskSpeed, f[i].name).toBeGreaterThanOrEqual(f[i - 1].huskSpeed);
    }
});

test('a plain player can clear every field', async ({ page }) => {
    test.setTimeout(60_000);
    const runs = [];
    for (let n = 1; n <= 12; n++) runs.push(await page.evaluate(playField, { n }));
    for (const [i, r] of runs.entries()) {
        expect(r.cleared, `field ${i + 1}: ${JSON.stringify(r)}`).toBe(true);
        expect(r.hits, `field ${i + 1}: ${JSON.stringify(r)}`).toBeLessThanOrEqual(5);
    }
    expect(runs[0].hits).toBeLessThanOrEqual(1);
});
