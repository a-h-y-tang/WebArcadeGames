// The twelve camps, and Hobab's way of finishing them.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.describe('The twelve camps', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each with a name, a verse and a plan of its own', async ({ page }) => {
        const camps = await page.evaluate(() => CAMPS);
        expect(camps).toHaveLength(12);
        for (const key of ['name', 'verse', 'plan']) {
            expect(new Set(camps.map((c) => JSON.stringify(c[key]))).size, key).toBe(12);
        }
        for (const c of camps) expect(c.ref, c.name).toMatch(/^(Numbers|Deuteronomy) \d+:\d+$/);
    });

    test('every plan is a full rectangle with tents 1 to n, a tabernacle and an empty place', async ({ page }) => {
        const camps = await page.evaluate(() => CAMPS);
        for (const { name, plan } of camps) {
            expect(new Set(plan.map((r) => r.length)).size, name).toBe(1);
            const marks = plan.flat();
            const tents = marks.map(Number).filter(Boolean).sort((a, b) => a - b);
            expect(tents, name).toEqual(tents.map((_, i) => i + 1));
            expect(tents.length, name).toBeLessThanOrEqual(16);
            expect(marks, name).toContain('T');
            expect(marks, name).toContain('.');
        }
    });

    test('no tent can be shut in a dead end', async ({ page }) => {
        const least = await page.evaluate(() => CAMPS.map((c) => {
            const made = makeCamp(c);
            return Math.min(...made.goal.map((v, i) => (v === WALL ? 9 : DIRS.filter((d) => made.next[d][i] >= 0).length)));
        }));
        for (const n of least) expect(n).toBeGreaterThanOrEqual(2);
    });

    test('the last camp is laid out as Numbers 2 and 3 say, with north at the top', async ({ page }) => {
        const sides = await page.evaluate(() => {
            const { plan: rows } = CAMPS[11];
            const names = (marks) => marks.map(Number).filter(Boolean).map((n) => TENTS[n - 1]).sort();
            const column = (c) => rows.map((r) => r[c]);
            return {
                north: names(rows[0]), east: names(column(4)), south: names(rows[4]), west: names(column(0)),
                near: [rows[1][2], rows[2][3], rows[3][2], rows[2][1]].map((n) => TENTS[n - 1]),
            };
        });
        expect(sides).toEqual({
            north: ['Asher', 'Dan', 'Naphtali'],
            east: ['Issachar', 'Judah', 'Zebulun'],
            south: ['Gad', 'Reuben', 'Simeon'],
            west: ['Benjamin', 'Ephraim', 'Manasseh'],
            near: ['Merari', 'Aaron', 'Kohath', 'Gershon'],
        });
    });

    for (let n = 1; n <= 12; n++) {
        test(`camp ${n} can always be finished, and Hobab's way finishes it`, async ({ page }) => {
            const bad = await page.evaluate((level) => {
                let s = 7;
                const seeded = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
                const made = makeCamp(CAMPS[level - 1]);
                const failures = [];
                for (let k = 0; k < 6; k++) {
                    const mixed = mixUp(made, CAMPS[level - 1].mix, seeded);
                    if (isPitched(made, mixed)) failures.push('already finished');
                    const route = solve(made, mixed);
                    if (!route) { failures.push(`no way for ${mixed}`); continue; }
                    let at = mixed;
                    for (const { from, dir } of route) {
                        if (gapFrom(made, at, from, dir) < 0) failures.push(`cannot push ${from} ${dir}`);
                        at = push(made, at, from, dir);
                    }
                    if (!isPitched(made, at)) failures.push(`left at ${at}`);
                }
                return failures;
            }, n);
            expect(bad).toEqual([]);
        });
    }

    test('a board that can never be finished gets no way, not a wrong one', async ({ page }) => {
        // Kadesh has one empty place, so two tents swapped can never be put right.
        const route = await page.evaluate(() => {
            const made = makeCamp(CAMPS[5]);
            const swapped = made.goal.slice();
            [swapped[1], swapped[2]] = [swapped[2], swapped[1]];
            return [canFinish(made, swapped), solve(made, swapped), canFinish(made, mixUp(made, 101))];
        });
        expect(route).toEqual([false, null, true]);
    });
});
