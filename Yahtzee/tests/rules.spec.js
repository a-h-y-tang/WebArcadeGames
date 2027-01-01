const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');
const { PLACES, CARD, winRate } = require('./player');

test.describe('Twelve Baskets: the rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    // The scores of the classic game, unchanged.
    for (const [key, dice, points] of [
        ['ones', '11341', 3], ['twos', '22256', 6], ['threes', '12456', 0], ['fours', '44444', 20], ['fives', '55123', 10], ['sixes', '66123', 12],
        ['threeAlike', '55523', 20], ['threeAlike', '12345', 0], ['threeAlike', '66666', 30],
        ['fourAlike', '66662', 26], ['fourAlike', '66622', 0],
        ['threeTwo', '33322', 25], ['threeTwo', '33332', 0], ['threeTwo', '33333', 0], ['threeTwo', '33221', 0],
        ['fourInOrder', '12346', 30], ['fourInOrder', '33456', 30], ['fourInOrder', '12345', 30], ['fourInOrder', '12356', 0],
        ['fiveInOrder', '23456', 40], ['fiveInOrder', '54321', 40], ['fiveInOrder', '12346', 0],
        ['fiveLoaves', '44444', 50], ['fiveLoaves', '44442', 0],
        ['fragments', '12345', 15],
    ]) {
        test(`${dice} is worth ${points} in ${key}`, async ({ page }) => {
            expect(await page.evaluate(([k, d]) => scoreFor(k, [...d].map(Number)), [key, dice])).toBe(points);
        });
    }

    test('the two fishes add 35 when the first six rows make 63', async ({ page }) => {
        const [short, enough, other] = await page.evaluate(() => [
            { ones: 2, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 },
            { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18, fiveLoaves: 50 },
            { fragments: 30, fiveLoaves: 50 },
        ].map(cardTotal));
        expect([short, enough, other]).toEqual([62, 63 + 35 + 50, 80]);
    });

    test('a throw is so many dice, each 1 to 6, and all six turn up', async ({ page }) => {
        const throws = await page.evaluate(() => Array.from({ length: 100 }, () => rollDice(5)));
        expect(throws.every((t) => t.length === 5)).toBe(true);
        expect([...new Set(throws.flat())].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    });
});

test.describe('Twelve Baskets: the places', () => {
    test('there are twelve, each with rows to fill, a goal and a verse', () => {
        expect(PLACES).toHaveLength(12);
        expect(new Set(PLACES.map((p) => p.name)).size).toBe(12);
        for (const p of PLACES) {
            expect(p.verse && p.ref && p.tip, p.name).toBeTruthy();
            expect([...p.rows], p.name).toEqual(CARD.rows.filter((k) => p.rows.includes(k))); // known, in order, once each
        }
        expect(CARD.rows).toHaveLength(13);
        expect([...PLACES[11].rows]).toEqual([...CARD.rows]);
    });

    test('a careful player can win them all, and the later ones are harder', () => {
        const wins = PLACES.map((p) => winRate(p, 800));
        for (const [i, w] of wins.entries()) expect(w, PLACES[i].name).toBeGreaterThan(0.6);
        expect(wins[0]).toBeGreaterThan(0.94);
        expect(wins[11]).toBe(Math.min(...wins));
        expect(wins[11]).toBeLessThan(0.75);
    });
});
