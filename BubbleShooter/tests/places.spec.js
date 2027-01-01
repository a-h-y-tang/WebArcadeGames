const { test, expect } = require('@playwright/test');
const { open, playPlace } = require('./helpers');

test.describe('The twelve places', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('each has a name, a verse and its own vine', async ({ page }) => {
        const places = await page.evaluate(() => PLACES);
        expect(places).toHaveLength(12);
        for (const key of ['name', 'verse', 'ref']) expect(new Set(places.map((p) => p[key])).size, key).toBe(12);
        expect(new Set(places.map((p) => p.vine.join('/'))).size).toBe(12);
        for (const p of places) expect(p.ref).toMatch(/^[1-3]?[A-Z][a-z]+ \d+:\d+$/);
    });

    test('every vine is drawn on the lattice and hangs from the branch', async ({ page }) => {
        const bad = await page.evaluate(() => PLACES.flatMap((p, i) => {
            const wrong = [];
            p.vine.forEach((row, r) => {
                if (row.length !== colsInRow(r)) wrong.push(`${i + 1}: row ${r} is ${row.length} long`);
                if (/[^a-f#.]/.test(row)) wrong.push(`${i + 1}: row ${r} has an unknown letter`);
            });
            // Leaves tied to the branch itself could never be brought down.
            if (p.vine[0].includes('#')) wrong.push(`${i + 1}: a leaf on the branch`);
            startGame(i + 1);
            if (getFloating().length) wrong.push(`${i + 1}: something hangs from nothing`);
            if (gridToPixel(p.vine.length + 2, 0).y > DEATH_Y) wrong.push(`${i + 1}: no room under it`);
            return wrong;
        }));
        expect(bad).toEqual([]);
    });

    test('they get harder: more kinds of fruit, and a branch that sags sooner', async ({ page }) => {
        const rows = await page.evaluate(() => PLACES.map((p) => ({
            kinds: new Set(p.vine.join('').replace(/[#.]/g, '')).size, sagEvery: p.sagEvery,
        })));
        for (let i = 1; i < rows.length; i++) {
            expect(rows[i].kinds, `place ${i + 1}`).toBeGreaterThanOrEqual(rows[i - 1].kinds);
            expect(rows[i].sagEvery, `place ${i + 1}`).toBeLessThanOrEqual(rows[i - 1].sagEvery);
        }
        expect([rows[0].kinds, rows[11].kinds]).toEqual([3, 6]);
    });

    for (let n = 1; n <= 12; n++) {
        test(`place ${n} can be cleared by a careful player`, async ({ page }) => {
            test.setTimeout(40_000);
            const runs = [];
            for (const seed of [11, 222, 3333]) runs.push(await page.evaluate(playPlace, { n, seed }));
            expect(runs.filter((r) => r.cleared).length, JSON.stringify(runs)).toBeGreaterThanOrEqual(2);
        });
    }
});
