const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test('a deal is seven columns of five, sixteen in the stock and one turned up', async ({ page }) => {
    const deal = await page.evaluate(() => dealCards(642));
    expect(deal.cols.map((col) => col.length)).toEqual([5, 5, 5, 5, 5, 5, 5]);
    expect(deal.stock).toHaveLength(16);
    const all = [...deal.cols.flat(), ...deal.stock, deal.top].sort((a, b) => a - b);
    expect(all).toEqual(Array.from({ length: 52 }, (_, i) => i));
    expect(await page.evaluate(() => dealCards(642))).toEqual(deal);
    expect(await page.evaluate(() => dealCards(643))).not.toEqual(deal);
});

test('a card goes on one a rank higher or lower, and an ace does not meet a king', async ({ page }) => {
    const wrong = await page.evaluate(() => {
        const bad = [];
        for (let a = 0; a < 52; a++) {
            for (let b = 0; b < 52; b++) {
                if (goesOn(a, b) !== (Math.abs(rankOf(a) - rankOf(b)) === 1)) bad.push([a, b]);
            }
        }
        return { bad, king: goesOn(51, 0), ace: goesOn(0, 51), queen: goesOn(51, 47) };
    });
    expect(wrong).toEqual({ bad: [], king: false, ace: false, queen: true });
});

test('a move gives a new position and leaves the old one alone', async ({ page }) => {
    const r = await page.evaluate(() => {
        const at = { cols: [[0, 8], [20], [], [], [], [], []], stock: [48, 4], top: 12, run: 1, points: 10, under: null };
        const before = JSON.stringify(at);
        return {
            played: play(at, 0), refused: play(at, 1), empty: play(at, 2), nowhere: play(at, 9), odd: play(at, 'x'), flipped: play(at, FLIP),
            none: play({ ...at, stock: [] }, FLIP), same: JSON.stringify(at) === before,
        };
    });
    expect(r.played).toEqual({ cols: [[0], [20], [], [], [], [], []], stock: [48, 4], top: 8, run: 2, points: 30, under: 12 });
    expect(r.flipped).toEqual({ cols: [[0, 8], [20], [], [], [], [], []], stock: [48], top: 4, run: 0, points: 10, under: 12 });
    expect([r.refused, r.empty, r.nowhere, r.odd, r.none]).toEqual([null, null, null, null, null]);
    expect(r.same).toBe(true);
});

test('stuck means cards left, no stock, and none that goes', async ({ page }) => {
    const r = await page.evaluate(() => {
        const at = (col, stock) => isStuck({ cols: [col, [], [], [], [], [], []], stock, top: 12, run: 0 });
        return [at([48], []), at([48], [0]), at([8], []), at([], [])];
    });
    expect(r).toEqual([true, false, false, false]);
});

test('each of the twelve holes can be cleared, by moves within the rules', async ({ page }) => {
    const left = await page.evaluate(() => HOLES.map(({ number }) => {
        const deal = dealCards(number);
        return cardsLeft(findWay(deal).reduce(play, deal));
    }));
    expect(left).toEqual(Array(12).fill(0));
});

test('the search finds a way exactly when there is one', async ({ page }) => {
    // Checked against a plain search with no memory, on small tables.
    const differ = await page.evaluate(() => {
        const plain = (at) => !cardsLeft(at) || [0, 1, 2, 3, 4, 5, 6, FLIP].some((m) => { const next = play(at, m); return next && plain(next); });
        const seen = { yes: 0, no: 0 };
        const bad = [];
        for (let n = 1; n <= 300; n++) {
            const deal = dealCards(n);
            const at = { ...deal, cols: deal.cols.map((col, i) => (i < 4 ? col.slice(0, 2) : [])), stock: deal.stock.slice(0, 5) };
            const way = findWay(at);
            seen[way ? 'yes' : 'no']++;
            if (Boolean(way) !== plain(at) || (way && cardsLeft(way.reduce(play, at)))) bad.push(n);
        }
        return { bad, both: seen.yes > 10 && seen.no > 10 };
    });
    expect(differ).toEqual({ bad: [], both: true });
});

test('a random deal can always be cleared', async ({ page }) => {
    const ok = await page.evaluate(() => {
        const real = Math.random;
        const numbers = [1, 2, 4]; // the first two cannot be cleared, the third can
        const can = numbers.map((n) => Boolean(findWay(dealCards(n))));
        Math.random = () => (numbers.shift() - 1) / 1e6;
        const chosen = randomNumber();
        Math.random = real;
        return { can, chosen };
    });
    const first = ok.can.indexOf(true);
    expect(first).toBeGreaterThan(0);
    expect(ok.chosen).toBe([1, 2, 4][first]);
});
