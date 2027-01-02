// The twelve hills: that they are all there, that they get harder, and that they are fair.
const { test, expect } = require('@playwright/test');
const { HILL_COUNT, open, skiHill } = require('./helpers');

const numbers = Array.from({ length: HILL_COUNT }, (_, i) => i + 1);

test.describe('the hills', () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each with a name and a verse of its own', async ({ page }) => {
        const hills = await page.evaluate(() => HILLS);
        expect(hills).toHaveLength(HILL_COUNT);
        for (const key of ['name', 'ref', 'verse']) {
            expect(new Set(hills.map((h) => h[key])).size, key).toBe(HILL_COUNT);
        }
        for (const h of hills) expect(h.ref).toMatch(/^[1-3]?\s?[A-Z][a-z]+ \d+:\d+$/);
    });

    test('a hill is the same every time, and no two are alike', async ({ page }) => {
        const same = await page.evaluate(() => JSON.stringify(buildCourse(3)) === JSON.stringify(buildCourse(3)));
        expect(same).toBe(true);
        const lays = await page.evaluate(() => HILLS.map((_, i) => JSON.stringify(buildCourse(i + 1).gates.slice(0, 4).map((g) => g.x))));
        expect(new Set(lays).size).toBe(HILL_COUNT);
    });

    test('no hill is easier than the one before', async ({ page }) => {
        const hills = await page.evaluate(() => HILLS);
        for (let i = 1; i < hills.length; i++) {
            expect(hills[i].half).toBeLessThanOrEqual(hills[i - 1].half);
            expect(hills[i].trees).toBeGreaterThan(hills[i - 1].trees);
            expect(hills[i].gates).toBeGreaterThanOrEqual(hills[i - 1].gates);
        }
    });

    for (const n of numbers) {
        test.describe(`hill ${n}`, () => {
            test('has all its gates and trees, and none in the way of another', async ({ page }) => {
                const { c, hill, w } = await page.evaluate((no) => ({ c: buildCourse(no), hill: HILLS[no - 1], w: COURSE_W }), n);
                expect(c.gates).toHaveLength(hill.gates);
                expect(c.trees).toHaveLength(hill.trees);
                c.gates.forEach((g, i) => {
                    expect(g.x - g.half).toBeGreaterThan(20);
                    expect(g.x + g.half).toBeLessThan(w - 20);
                    expect(g.y - (i ? c.gates[i - 1].y : 0)).toBe(260);
                    if (i) expect(g.color).not.toBe(c.gates[i - 1].color);
                    for (const t of c.trees) {
                        expect(Math.abs(t.y - g.y) < 20 && Math.abs(t.x - g.x) < g.half + 9, 'a tree in a gate').toBe(false);
                    }
                });
                expect(c.length).toBeGreaterThan(c.gates.at(-1).y);
                expect(Math.min(...c.trees.map((t) => t.y))).toBeGreaterThanOrEqual(160);
            });

            test('can be skied clean by someone quick, and by someone slow to turn', async ({ page }) => {
                for (const late of [0, 0.1, 0.2]) {
                    const r = await page.evaluate(skiHill, { n, late });
                    expect({ late, done: r.state === 'cleared' || r.won, missed: r.missed }).toEqual({ late, done: true, missed: 0 });
                    expect(r.lives, `no tree was hit, ${late} s late`).toBeGreaterThanOrEqual(3);
                }
            });

            test('pays a time bonus to someone who tucks on the straights', async ({ page }) => {
                const r = await page.evaluate(skiHill, { n, tuck: true });
                expect(r.missed).toBe(0);
                expect(r.seconds).toBeLessThan(r.par);
            });

            test('is no good to someone who only slides down', async ({ page }) => {
                expect((await page.evaluate(skiHill, { n, idle: true })).missed).toBeGreaterThan(0);
            });
        });
    }
});
