// The twelve waters: what they hold, and that a fair player can clear each one.
const { test, expect } = require('@playwright/test');
const { open, playWater } = require('./helpers');

test.describe.configure({ mode: 'parallel' });

test('there are twelve, each with its own name and verse', async ({ page }) => {
    await open(page);
    const all = await page.evaluate(() => WATERS);
    expect(all).toHaveLength(12);
    for (const key of ['name', 'ref', 'verse']) expect(new Set(all.map((w) => w[key])).size, key).toBe(12);
    for (const w of all) {
        expect(w.ref).toMatch(/^[A-Z][A-Za-z ]+ \d+:\d+$/);
        expect(w.water).toHaveLength(2);
    }
});

test('they only get faster, and new things come one at a time', async ({ page }) => {
    await open(page);
    const all = await page.evaluate(() => WATERS);
    all.forEach((w, i) => { if (i) expect(w.pace).toBeGreaterThanOrEqual(all[i - 1].pace); });
    const first = (has) => all.findIndex(has) + 1;
    expect([first((w) => w.floes.blue), first((w) => w.floes.green), first((w) => w.wind)]).toEqual([4, 6, 7]);
});

for (let n = 1; n <= 12; n++) {
    test(`water ${n} can be cleared by a player of ordinary speed`, async ({ page }) => {
        await open(page);
        for (const slow of [120, 200, 300]) {
            const run = await page.evaluate(playWater, { n, slow });
            expect(run.cleared, `thinking every ${slow} ms: ${JSON.stringify(run)}`).toBe(true);
            expect(run.hits, `thinking every ${slow} ms: ${JSON.stringify(run)}`).toBeLessThanOrEqual(n <= 6 ? 3 : 6);
        }
    });
}
