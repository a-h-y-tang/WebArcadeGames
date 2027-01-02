const { test, expect } = require('@playwright/test');
const { open, start, lay, board } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('dealing', () => {
    test('game 1 is the well known game 1', async ({ page }) => {
        await start(page, 0, 1);
        const { cols, cells, home } = await board(page);
        expect(cols.map((c) => c.split(' ')[0]).join(' ')).toBe('JD 2D 9H JC 5D 7H 7C 5H');
        expect(cols.map((c) => c.split(' ').length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
        expect(new Set(cols.join(' ').split(' ')).size).toBe(52);
        expect(cells).toBe('-- -- -- --');
        expect(home).toEqual([0, 0, 0, 0]);
    });

    test('random deals keep to numbered games that can be won', async ({ page }) => {
        const got = await page.evaluate(() => {
            const real = Math.random;
            const values = [(UNWINNABLE[0] - 1) / LAST_NUMBER + 1e-9, 0.5];
            Math.random = () => values.shift();
            const number = randomNumber();
            Math.random = real;
            return number;
        });
        expect(got).toBe(500001);
    });
});

test.describe('moves', () => {
    const fault = (page, move) => page.evaluate((m) => fault(at, m), move);

    test('a card goes on one a rank higher and of the other colour', async ({ page }) => {
        await lay(page, ['6H', '7S', '7D', '8S', '5C']);
        expect(await fault(page, [0, 1, 1])).toBe(null);
        expect(await fault(page, [0, 2, 1])).toBe('fit');
        expect(await fault(page, [0, 3, 1])).toBe('fit');
        expect(await fault(page, [0, 4, 1])).toBe('fit');
        expect(await fault(page, [0, 7, 1])).toBe(null);
        expect(await fault(page, [7, 0, 1])).toBe('lift');
        expect(await fault(page, [0, 0, 1])).toBe('lift');
    });

    test('homes build up from the ace in one suit', async ({ page }) => {
        await lay(page, ['AH', '2S', '3H', '4C'], '2H', [3, 0, 0, 0]);
        expect(await fault(page, [0, 12, 1])).toBe(null);
        expect(await fault(page, [1, 12, 1])).toBe('fit');
        expect(await fault(page, [3, 12, 1])).toBe(null);
        await page.evaluate(() => makeMoves([[0, 12, 1], [8, 12, 1], [2, 12, 1]]));
        expect((await board(page)).home).toEqual([3, 0, 3, 0]);
    });

    test('a free cell holds one card', async ({ page }) => {
        await lay(page, ['9S 8H', '3C'], '2C');
        expect(await fault(page, [1, 8, 1])).toBe('room');
        expect(await fault(page, [0, 9, 2])).toBe('room');
        expect(await fault(page, [0, 9, 1])).toBe(null);
        expect(await fault(page, [8, 9, 1])).toBe(null);
    });

    test('only cards in order move together', async ({ page }) => {
        await lay(page, ['KC 9S 8H 7S', 'TD', '4C']);
        expect(await page.evaluate(() => at.cols.map(runLength))).toEqual([3, 1, 1, 0, 0, 0, 0, 0]);
        expect(await fault(page, [0, 1, 3])).toBe(null);
        expect(await fault(page, [0, 7, 4])).toBe('lift');
        await page.evaluate(() => makeMoves([[0, 1, 3]]));
        expect((await board(page)).cols.slice(0, 2)).toEqual(['KC', 'TD 9S 8H 7S']);
    });

    test('empty cells and columns decide how many cards move at once', async ({ page }) => {
        const full = ['KS', 'KS', 'KS', 'KS', 'KS', 'KS', 'KS'];
        const most = (to) => page.evaluate((t) => mostAtOnce(at, t), to);
        await lay(page, [...full, 'KS']);
        expect(await most(0)).toBe(5);
        await lay(page, full);
        expect(await most(0)).toBe(10);
        expect(await most(7)).toBe(5); // an empty column cannot help to fill itself
        await lay(page, full.slice(2), '2C 3C 4C');
        expect(await most(0)).toBe(16);
        await lay(page, [...full, 'KS'], '2C 3C 4C 5C');
        expect(await most(0)).toBe(1);
    });

    test('being stuck means no card can move at all', async ({ page }) => {
        const stuck = ['KS', 'KC', 'KD', 'KH', 'JS', 'JC', 'JD', 'JH'];
        await lay(page, stuck, '9C 9S 9D 9H');
        expect(await page.evaluate(() => isStuck(at))).toBe(true);
        await lay(page, stuck, '9C 9S 9D');
        expect(await page.evaluate(() => isStuck(at))).toBe(false);
    });
});

test.describe('safe cards', () => {
    test('a card waits while one of the other colour could still lie on it', async ({ page }) => {
        const safe = () => page.evaluate(() => safeMove(at));
        await lay(page, ['5H', 'KS 4C'], '', [3, 0, 4, 4]);
        await page.evaluate(() => { at = { ...at, cols: [at.cols[0], [51], [], [], [], [], [], []] }; });
        expect(await safe()).toBe(null); // the 4 of clubs is still out
        await lay(page, ['5H'], '', [4, 0, 4, 4]);
        expect(await safe()).toEqual([0, 12, 1]);
        await lay(page, ['2H'], '', [0, 0, 1, 0]);
        expect(await safe()).toEqual([0, 12, 1]);
    });
});

test.describe('the way to win', () => {
    test('says for certain when there is none', async ({ page }) => {
        const found = await page.evaluate(() => [findWay(dealCards(781948)), findWay(dealCards(1150), 3)]);
        expect(found).toEqual([false, null]);
    });

    test('each of the twelve deals can be won, and quickly enough for a hint', async ({ page }) => {
        const results = await page.evaluate(() => DEALS.map(({ number }) => {
            let position = dealCards(number);
            for (const move of findWay(position, HINT_SEARCH) || []) position = play(position, move);
            return isWon(position);
        }));
        expect(results).toEqual(Array(12).fill(true));
    });
});

test('the twelve deals are all different, named and quoted', async ({ page }) => {
    const deals = await page.evaluate(() => DEALS);
    expect(deals).toHaveLength(12);
    for (const key of ['number', 'name', 'ref', 'verse']) expect(new Set(deals.map((d) => d[key])).size).toBe(12);
});
