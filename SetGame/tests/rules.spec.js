const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.describe('the pieces and the twelve works', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a trio is alike or different in every feature', async ({ page }) => {
        const wrong = await page.evaluate(() => {
            const bad = [];
            for (let a = 0; a < 81; a++) for (let b = a + 1; b < 81; b++) for (let c = b + 1; c < 81; c++) {
                const plain = FEATURES.every((f) => new Set([a, b, c].map((id) => featuresOf(id)[f])).size !== 2);
                if (isTrio(a, b, c) !== plain) bad.push([a, b, c]);
            }
            return bad;
        });
        expect(wrong).toEqual([]);
    });

    test('any two pieces have exactly one third', async ({ page }) => {
        expect(await page.evaluate(() => {
            for (let a = 0; a < 81; a++) for (let b = 0; b < 81; b++) {
                if (a !== b && (!isTrio(a, b, thirdOf(a, b)) || thirdOf(a, b) === a || thirdOf(a, b) === b)) return [a, b];
            }
            return null;
        })).toBeNull();
    });

    test('a wrong trio is explained', async ({ page }) => {
        const why = (ids) => page.evaluate((i) => whyNot(i), ids);
        expect(await why([0, 9, 1])).toBe('two are blue and one is purple');
        expect(await why([0, 1, 3])).toBe('two are pomegranates and one is a bell');
        expect(await why([0, 1, 27])).toBe('two show one and one shows two');
        expect(await why([0, 1, 1 + 27 + 9])).toBe('two are blue and one is purple');
        expect(await why([0, 3, 7])).toBe('two are full and one is striped');
        expect(await why([0, 1, 2])).toBe('');
    });

    test('pieces have plain names', async ({ page }) => {
        expect(await page.evaluate(() => [0, 80, 40].map(pieceName))).toEqual([
            '1 blue pomegranate, full', '3 scarlet almonds, open', '2 purple bells, striped',
        ]);
    });

    test('every work can always be dealt fairly', async ({ page }) => {
        test.setTimeout(40_000);
        const faults = await page.evaluate(() => {
            const bad = [];
            WORKS.forEach((work, w) => {
                const cards = cardsOf(work);
                for (let run = 0; run < 15; run++) {
                    let table = dealTable(work, Array(work.size).fill(null), []);
                    for (let step = 0; step < work.goal * 2; step++) {
                        const trios = triosIn(table);
                        if (!trios.length || new Set(table).size !== work.size || table.some((id) => !cards.includes(id))) bad.push([w + 1, table]);
                        if (!trios.length) break;
                        const gone = trios[step % trios.length];
                        const taken = gone.map((s) => table[s]);
                        const next = dealTable(work, table.map((id, s) => (gone.includes(s) ? null : id)), taken);
                        if (next.some((id, s) => !gone.includes(s) && id !== table[s])) bad.push([w + 1, 'moved']);
                        table = next;
                    }
                }
            });
            return bad;
        });
        expect(faults).toEqual([]);
    });

    test('a deal that finds no trio by luck makes one', async ({ page }) => {
        expect(await page.evaluate(() => {
            for (let i = 0; i < 300; i++) {
                const work = WORKS[11];
                const table = dealTable(work, Array(work.size).fill(null), [], 0);
                if (!triosIn(table).length || new Set(table).size !== work.size) return table;
            }
            return null;
        })).toBeNull();
    });

    test('there are twelve works, each with a verse, and they grow', async ({ page }) => {
        const works = await page.evaluate(() => WORKS.map((w) => ({ ...w, cards: cardsOf(w).length })));
        expect(works).toHaveLength(12);
        expect(new Set(works.map((w) => w.name)).size).toBe(12);
        for (const w of works) {
            expect(w.verse.length).toBeGreaterThan(20);
            expect(w.ref).toMatch(/^Exodus \d+:\d+$/);
            expect(w.cards).toBeGreaterThanOrEqual(w.size + 3);
        }
        expect(works[0].cards).toBe(9);
        expect(works[11].cards).toBe(81);
        for (let i = 1; i < 12; i++) expect(works[i].goal).toBeGreaterThanOrEqual(works[i - 1].goal);
    });

    test('the robe is all of blue', async ({ page }) => {
        expect(await page.evaluate(() => {
            const robe = WORKS.find((w) => w.name === 'The Robe');
            return cardsOf(robe).every((id) => featuresOf(id).colour === 0);
        })).toBe(true);
    });
});
