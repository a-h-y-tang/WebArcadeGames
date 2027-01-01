const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

const score = (page, dice) => page.evaluate((d) => scoreDice([...d].map(Number)), dice);

test.describe('Handfuls of Purpose: the rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    for (const [dice, points, allUsed] of [
        ['1', 100, true], ['5', 50, true], ['11', 200, true], ['15', 150, true], ['55', 100, true],
        ['2', 0, false], ['22', 0, false], ['12', 100, false], ['', 0, false],
        ['111', 1000, true], ['222', 200, true], ['333', 300, true], ['444', 400, true], ['555', 500, true], ['666', 600, true],
        ['1111', 1000, true], ['2222', 1000, true], ['33333', 2000, true], ['444444', 3000, true], ['111111', 3000, true],
        ['2225', 250, true], ['2223', 200, false], ['222333', 500, true], ['555511', 1200, true],
        ['123456', 1500, true], ['654321', 1500, true], ['12345', 150, false],
        ['223344', 1500, true], ['115566', 1500, true], ['2233', 0, false],
    ]) {
        test(`${dice || 'no dice'} is worth ${points}${allUsed ? '' : ', not using every die'}`, async ({ page }) => {
            expect(await score(page, dice)).toEqual({ score: points, allUsed });
        });
    }

    test('knows which dice of a throw can score', async ({ page }) => {
        const scorersOf = (dice) => page.evaluate((d) => scorers([...d].map(Number)).map(Number).join(''), dice);
        expect(await scorersOf('123446')).toBe('100000');
        expect(await scorersOf('244465')).toBe('011101');
        expect(await scorersOf('223344')).toBe('111111');
        expect(await scorersOf('22334')).toBe('00000');
    });

    test('the chance of an empty throw is exact', async ({ page }) => {
        // 4/6, 4²/6², (4³-4)/6³, (4⁴-4-4·4·3)/6⁴ and so on: the well known table.
        expect(await page.evaluate(() => EMPTY_PERCENT)).toEqual([0, 67, 44, 28, 16, 8, 2]);
    });

    test('a throw is so many dice, each 1 to 6, and all six turn up', async ({ page }) => {
        const faces = await page.evaluate(() => Array.from({ length: 100 }, () => rollDice(6)));
        expect(faces.every((t) => t.length === 6)).toBe(true);
        expect([...new Set(faces.flat())].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    });

    test('there are twelve fields, and they ask for more and more', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS);
        expect(fields).toHaveLength(12);
        expect(new Set(fields.map((f) => f.name)).size).toBe(12);
        for (const f of fields) {
            expect(f.goal % 50, f.name).toBe(0);
            expect(f.verse && f.ref && f.tip, f.name).toBeTruthy();
        }
        const pace = fields.map((f) => f.goal / f.days);
        expect(pace[11]).toBe(Math.max(...pace));
        expect(pace[0]).toBe(Math.min(...pace));
    });

    test('an ordinary player can win every field, and none is a walkover at the end', async ({ page }) => {
        const wins = await page.evaluate(() => {
            // Picks everything that scores, and stops sooner with fewer dice left.
            const stopAt = [0, 250, 300, 400, 800, 2500, Infinity];
            const day = (need, least, last) => {
                let load = 0, left = 6;
                for (;;) {
                    const dice = rollDice(left);
                    const picked = dice.filter((_, i) => scorers(dice)[i]);
                    if (!picked.length) return 0;
                    load += scoreDice(picked).score;
                    left = left - picked.length || 6;
                    if (load >= least && (load >= need || (!last && load >= stopAt[left]))) return load;
                }
            };
            return FIELDS.map(({ goal, days, least }) => {
                let won = 0;
                for (let g = 0; g < 1500; g++) {
                    let home = 0;
                    for (let d = 1; d <= days && home < goal; d++) home += day(goal - home, least, d === days);
                    if (home >= goal) won++;
                }
                return won / 1500;
            });
        });
        expect(wins[0]).toBeGreaterThan(0.93);
        for (const w of wins) expect(w).toBeGreaterThan(0.45);
        expect(wins[11]).toBeLessThan(0.75);
    });
});
