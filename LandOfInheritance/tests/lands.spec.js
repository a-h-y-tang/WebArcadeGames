// The twelve lands, and the making and reasoning behind them.
const { test, expect } = require('@playwright/test');
const { open, start, countAnswers } = require('./helpers');

const SEEDS = [1, 2, 3, 77, 4096, 123456789, 4294967295, 0];

test.describe('lands', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there is one for each of twelve tribes, with a verse and names of its own', async ({ page }) => {
        const lands = await page.evaluate(() => LANDS);
        expect(lands).toHaveLength(12);
        expect(new Set(lands.map((l) => l.name)).size).toBe(12);
        for (const land of lands) {
            expect(land.verse.length, land.name).toBeGreaterThan(20);
            expect(land.ref, land.name).toMatch(/^(Genesis|Deuteronomy|Joshua) \d+:\d+$/);
            expect(new Set(land.towns).size, land.name).toBe(land.towns.length);
        }
    });

    test('they grow and never shrink', async ({ page }) => {
        const lands = await page.evaluate(() => LANDS);
        expect([lands[0].size, lands.at(-1).size]).toEqual([7, 11]);
        for (let i = 1; i < 12; i++) expect(lands[i].size).toBeGreaterThanOrEqual(lands[i - 1].size);
    });

    for (let n = 1; n <= 12; n++) {
        test(`land ${n} is divided completely, lawfully and in one way only`, async ({ page }) => {
            const made = await page.evaluate(([i, seeds]) => seeds.map((seed) => ({
                size: LANDS[i].size, most: LANDS[i].most, ...makeLand(LANDS[i].size, LANDS[i].most, seed),
            })), [n - 1, SEEDS]);
            for (const { size, most, stones, answer } of made) {
                const owners = new Array(size * size).fill(0);
                answer.forEach((f, i) => {
                    expect(f.w * f.h).toBe(stones[i].n);
                    expect(f.w * f.h).toBeGreaterThanOrEqual(2);
                    expect(f.w * f.h).toBeLessThanOrEqual(most);
                    for (let r = f.r; r < f.r + f.h; r++) for (let c = f.c; c < f.c + f.w; c++) owners[r * size + c]++;
                });
                expect(owners.every((k) => k === 1)).toBe(true);
                expect(countAnswers(stones, size)).toBe(1);
            }
        });
    }

    test('a seed always makes the same land, and another seed another', async ({ page }) => {
        const [a, b, c] = await page.evaluate(() => [makeLand(7, 6, 5), makeLand(7, 6, 5), makeLand(7, 6, 6)]);
        expect(a).toEqual(b);
        expect(a).not.toEqual(c);
    });

    test('a land is different each time it is begun', async ({ page }) => {
        const [a, b] = await page.evaluate(() => [0, 1].map(() => { startJourney(1); return stones; }));
        expect(a).not.toEqual(b);
    });

    test('a land that needs a guess is not accepted', async ({ page }) => {
        // Two stones on a diagonal: the land can be cut across or down.
        expect(await page.evaluate(() => solveLand([{ r: 0, c: 0, n: 2 }, { r: 1, c: 1, n: 2 }], 2))).toBeNull();
    });
});

test.describe('hints', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('reason their way through every land, whatever is already marked', async ({ page }) => {
        const ends = await page.evaluate(() => LANDS.map((_, i) => {
            startJourney(i + 1, 11);
            answer.filter((_a, k) => k % 3 === 1).forEach((a) => markField(a));
            let guard = 99;
            while (state === 'playing' && guard-- > 0) {
                const before = fields.length;
                const found = giveHint();
                if (!found || found.kind !== 'field' || (state === 'playing' && fields.length !== before + 1)) return 'stuck';
            }
            return state;
        }));
        expect(ends).toEqual([...Array(11).fill('cleared'), 'over']);
    });

    test('give a true reason', async ({ page }) => {
        await start(page, 9);
        const reasons = await page.evaluate(() => {
            const seen = [];
            while (state === 'playing') {
                const open = stones.map((s) => (fields.some((f) => holds(f, s.r, s.c)) ? []
                    : fieldsFor(s, stones, size).filter((x) => !fields.some((f) => overlaps(f, x)))));
                const h = giveHint();
                const choices = open[h.stone].length;
                const reaching = open.flat().filter((f) => holds(f, h.r, h.c)).length;
                seen.push(h.r === undefined ? choices === 1 : reaching === 1 && holds(h.field, h.r, h.c));
            }
            return seen;
        });
        expect(reasons.length).toBeGreaterThan(10);
        expect(reasons.every(Boolean)).toBe(true);
    });
});
