// The twelve camps, one test each, and the journey through them.
const { test, expect } = require('@playwright/test');
const { open, start, solve } = require('./helpers');

test.describe('Feast of Booths camps', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each with a name of its own and a verse', async ({ page }) => {
        const camps = await page.evaluate(() => CAMPS);
        expect(camps).toHaveLength(12);
        expect(new Set(camps.map((c) => c.name)).size).toBe(12);
        for (const c of camps) {
            expect(c.verse.length, c.name).toBeGreaterThan(20);
            expect(c.ref, c.name).toMatch(/^(Numbers|Joshua|Nehemiah) \d+:\d+$/);
        }
    });

    test('they grow, and no two are alike', async ({ page }) => {
        const [sizes, boards] = await page.evaluate(() => [CAMPS.map((c) => c.board.length), CAMPS.map((c) => c.board.join())]);
        expect(sizes[0]).toBeLessThan(8);
        expect(sizes.at(-1)).toBe(12);
        expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
        expect(new Set(boards).size).toBe(12);
    });

    for (let n = 1; n <= 12; n++) {
        test(`camp ${n} is sound: one answer, and no guess needed`, async ({ page }) => {
            const found = await page.evaluate((i) => {
                const p = readCamp(CAMPS[i]);
                return {
                    square: CAMPS[i].board.every((row) => row.length === p.size && /^[.PB]+$/.test(row)),
                    palms: truthyCells(p.trees).length === cellsWith(p.solution, BOOTH).length,
                    solved: isSolved(p, p.solution),
                    answers: countSolutions(p.trees, p.rowClue, p.colClue, 2),
                    reasoned: deduceCamp(p).solved,
                };
            }, n - 1);
            expect(found).toEqual({ square: true, palms: true, solved: true, answers: 1, reasoned: true });
        });
    }

    test('hints alone finish every camp, and are never wrong', async ({ page }) => {
        test.setTimeout(30_000);
        const wrong = await page.evaluate(() => {
            const out = [];
            for (let n = 1; n <= CAMPS.length; n++) {
                startJourney(n);
                for (let i = 0; i < 40 && state === 'playing'; i++) {
                    giveHint();
                    cellsWith(marks, BOOTH).forEach(([r, c]) => { if (!puzzle.solution[r][c]) out.push([n, r, c]); });
                    cellsWith(marks, SAND).forEach(([r, c]) => { if (puzzle.solution[r][c]) out.push([n, r, c]); });
                }
                if (state === 'playing') out.push(`${n} unfinished`);
                if (score !== 0) out.push(`${n} paid ${score} for hints alone`);
            }
            return out;
        });
        expect(wrong).toEqual([]);
    });

    test('a journey goes from the first camp to the last', async ({ page }) => {
        await start(page);
        for (let n = 1; n <= 12; n++) {
            await expect(page.locator('#level')).toHaveText(`${n}/12`);
            await solve(page);
            if (n < 12) await page.evaluate(() => nextCamp());
        }
        const [final, most, reachedNow] = await page.evaluate(() => [score, mostBefore(13), reached]);
        expect(final).toBe(most);
        expect(reachedNow).toBe(12);
        await expect(page.locator('#overlay-title')).toHaveText('Very great gladness');
    });
});
