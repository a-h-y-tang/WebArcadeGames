const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.describe('The twelve trials', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each with its own name and verse', async ({ page }) => {
        const list = await page.evaluate(() => TRIALS.map(({ name, verse, ref }) => ({ name, verse, ref })));
        expect(list).toHaveLength(12);
        expect(new Set(list.map((t) => t.name)).size).toBe(12);
        for (const t of list) {
            expect(t.ref).toMatch(/^2 Chronicles 26:\d+$/);
            expect(t.verse.length).toBeGreaterThan(20);
        }
    });

    test('marks stand clear of the ground, on the board, three a side', async ({ page }) => {
        const bad = await page.evaluate(() => TRIALS.flatMap((t, i) => {
            loadTrial(i + 1);
            return [...marks.you, ...marks.rival]
                .filter((m) => m.x < t.size || m.x > W - t.size || m.h > BASE - t.size || m.h - t.size < groundAt(m.x))
                .map((m) => [t.name, m.x, m.h]);
        }));
        expect(bad).toEqual([]);
    });

    test('every mark can be hit by both sides, with a whole-number aim, in any wind of its trial', async ({ page }) => {
        test.setTimeout(60_000);
        const missed = await page.evaluate(() => TRIALS.flatMap((t, i) => {
            loadTrial(i + 1);
            const out = [];
            for (const w of new Set([-t.wind, 0, t.wind])) {
                wind = w;
                for (const [owner, foe] of [['you', 'rival'], ['rival', 'you']]) {
                    marks[foe].forEach((m, k) => {
                        const a = solve(owner, m);
                        if (fly(owner, a.angle, a.power).hit !== m) out.push(`${t.name}, wind ${w}, ${owner} at ${k}`);
                    });
                }
            }
            return out;
        }));
        expect(missed).toEqual([]);
    });

    test('the wind is a whole number within its limit, and only changes in a trial from the ninth', async ({ page }) => {
        const r = await page.evaluate(() => TRIALS.map((t, i) => {
            const seen = new Set();
            let within = true;
            for (let n = 0; n < 40; n++) {
                startGame(i + 1);
                within = within && Number.isInteger(wind) && Math.abs(wind) <= t.wind;
            }
            seen.add(wind);
            for (let n = 0; n < 30; n++) { passTurn(); seen.add(wind); within = within && Math.abs(wind) <= t.wind; }
            return [within, seen.size > 1];
        }));
        r.forEach(([within, changes], i) => {
            expect(within, `trial ${i + 1}`).toBe(true);
            expect(changes, `trial ${i + 1}`).toBe(i >= 8);
        });
    });

    test('the rival hits now and then at first, and more often later', async ({ page }) => {
        test.setTimeout(60_000);
        const rates = await page.evaluate(() => {
            let seed = 7; // the same shots every run
            Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
            const slow = solve;
            const known = new Map(); // the true aim is the same each time: work it out once
            solve = (owner, m) => {
                const key = [level, wind, m.x].join();
                if (!known.has(key)) known.set(key, slow(owner, m));
                return known.get(key);
            };
            return TRIALS.map((t, i) => {
                let hits = 0;
                for (let n = 0; n < 1500; n++) {
                    if (n % 10 === 0) startGame(i + 1);
                    const a = rivalAim();
                    if (fly('rival', a.angle, a.power).hit) hits++;
                }
                return hits / 1500;
            });
        });
        const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
        for (const r of rates) {
            expect(r, rates.join()).toBeGreaterThan(0.04);
            expect(r, rates.join()).toBeLessThan(0.32);
        }
        expect(mean(rates.slice(0, 4))).toBeLessThan(mean(rates.slice(4, 8)));
        expect(mean(rates.slice(4, 8))).toBeLessThan(mean(rates.slice(8)));
    });
});
