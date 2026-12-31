const { test, expect } = require('@playwright/test');
const { open, lay, board } = require('./helpers');

const WASTE = 7, STOCK = 8, SPADES = 9, HEARTS = 10, DIAMONDS = 11;
// Read off the older version, so that nobody's numbered game changes.
const OLD_GAME_1 = { cols: ['7D', 'AS / AD', 'TC 8C / AH'], stock: '2D 7C KD' };

test.beforeEach(async ({ page }) => { await open(page); });
const play = (page, move) => page.evaluate((m) => makeMoves([m]), move);

test.describe('the deal', () => {
    test('is 52 cards: seven columns of one to seven, the last of each face up, and 24 in the stock', async ({ page }) => {
        const at = await page.evaluate(() => dealCards(5));
        expect(at.cols.map((c) => c.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
        expect(at.down).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(at.stock).toHaveLength(24);
        expect(at.waste).toEqual([]);
        expect(new Set([...at.cols.flat(), ...at.stock]).size).toBe(52);
    });

    test('a number deals the cards it did in the older version', async ({ page }) => {
        await page.evaluate(() => newGame(0, 1));
        const at = await board(page);
        expect(at.cols.slice(0, 3)).toEqual(OLD_GAME_1.cols);
        expect(at.stock.split(' ').slice(-3).join(' ')).toBe(OLD_GAME_1.stock);
    });
});

test.describe('the stock', () => {
    test('turns one card at a time, and goes round as often as you like', async ({ page }) => {
        await lay(page, ['KS'], { stock: '2C 3C 4C' });
        await play(page, [STOCK, WASTE, 1]);
        expect(await board(page)).toMatchObject({ stock: '2C 3C', waste: '4C' });
        for (let i = 0; i < 2; i++) await play(page, [STOCK, WASTE, 1]);
        expect(await board(page)).toMatchObject({ stock: '', waste: '4C 3C 2C' });
        await play(page, [STOCK, WASTE, 1]);
        expect(await board(page)).toMatchObject({ stock: '2C 3C 4C', waste: '' });
    });

    test('has nothing to turn when it and the waste are empty', async ({ page }) => {
        await lay(page, ['KS']);
        expect(await play(page, [STOCK, WASTE, 1])).toBe(false);
    });
});

test.describe('columns', () => {
    test('build down in turn of colour', async ({ page }) => {
        const tries = async (waste) => {
            await lay(page, ['KD 9S'], { waste });
            return play(page, [WASTE, 0, 1]);
        };
        expect(await tries('8H')).toBe(true);
        expect(await tries('8D')).toBe(true);
        expect(await tries('8C')).toBe(false);
        expect(await tries('7H')).toBe(false);
        expect(await tries('TH')).toBe(false);
    });

    test('take only a king when empty', async ({ page }) => {
        await lay(page, ['', '2C / QH'], { waste: 'KS' });
        expect(await play(page, [1, 0, 1])).toBe(false);
        expect(await play(page, [WASTE, 0, 1])).toBe(true);
        expect(await play(page, [1, 0, 1])).toBe(true);
    });

    test('let a run, or part of one, move together', async ({ page }) => {
        await lay(page, ['TH', '2C / 9S 8H 7S', '9C']);
        expect(await play(page, [1, 2, 2])).toBe(true);
        expect((await board(page)).cols.slice(0, 3)).toEqual(['TH', '2C / 9S', '9C 8H 7S']);
        expect(await play(page, [1, 0, 1])).toBe(true);
        expect((await board(page)).cols.slice(0, 2)).toEqual(['TH 9S', '2C']);
    });

    test('keep face-down cards where they are, and turn up one that is uncovered', async ({ page }) => {
        await lay(page, ['TH', '4D 2C / 9S']);
        expect(await play(page, [1, 0, 2])).toBe(false);
        expect(await play(page, [1, 0, 1])).toBe(true);
        expect((await board(page)).cols[1]).toBe('4D / 2C');
    });
});

test.describe('home', () => {
    test('builds each suit up from the ace in its own place', async ({ page }) => {
        await lay(page, ['AS 2S', '2H'], { waste: 'AH' });
        expect(await play(page, [0, SPADES, 1])).toBe(false);
        expect(await play(page, [WASTE, SPADES, 1])).toBe(false);
        expect(await play(page, [WASTE, HEARTS, 1])).toBe(true);
        expect(await play(page, [1, HEARTS, 1])).toBe(true);
        expect((await board(page)).home).toEqual([0, 2, 0, 0]);
    });

    test('gives a card back to a column', async ({ page }) => {
        await lay(page, ['4S', '4H'], { home: [0, 3, 0, 0] });
        expect(await play(page, [HEARTS, 1, 1])).toBe(false);
        expect(await play(page, [HEARTS, 0, 1])).toBe(true);
        expect(await board(page)).toMatchObject({ cols: ['4S 3H', '4H', '', '', '', '', ''], home: [0, 2, 0, 0] });
    });
});

test.describe('Auto', () => {
    const next = (page) => page.evaluate(() => autoMove(at));

    test('leaves a card while anything could need it', async ({ page }) => {
        // The 5 of spades may be wanted by a red 4, or by a black 3 with a red 4 between.
        await lay(page, ['2C / KD', '5S'], { home: [4, 4, 3, 4] });
        expect(await next(page)).toBe(null);
        await lay(page, ['2C / KD', '5S'], { home: [4, 4, 4, 1] });
        expect(await next(page)).toBe(null);
        await lay(page, ['2C / KD', '5S'], { home: [4, 4, 4, 2] });
        expect(await next(page)).toEqual([1, SPADES, 1]);
        await lay(page, ['2C / KD'], { waste: '2D', home: [0, 0, 1, 0] });
        expect(await next(page)).toEqual([WASTE, DIAMONDS, 1]);
    });

    test('plays the game out once every card is face up', async ({ page }) => {
        await lay(page, ['KS QH', 'KH QS', 'KD', 'KC'], { stock: 'QD', waste: 'QC', home: [11, 11, 11, 11] });
        await page.evaluate(() => autoHome());
        await expect(page.locator('#overlay-title')).toHaveText('You win!');
    });
});

test.describe('the way to win', () => {
    test('says for certain when there is none', async ({ page }) => {
        // The two of spades lies under the ace's only way out.
        await lay(page, ['AS / KS', 'AH / KH', 'AD / KD', 'AC / KC'], { stock: '9S 9C' });
        expect(await page.evaluate(() => [findWay(at), isLost(at)])).toEqual([false, true]);
        await lay(page, ['AS / KS', 'AH / KH', 'AD / KD', 'AC / KC', ''], { stock: '9S 9C' });
        expect(await page.evaluate(() => isLost(at))).toBe(false);
    });

    test('wins every one of the twelve deals within the rules', async ({ page }) => {
        const results = await page.evaluate(() => DEALS.map(({ number }) => {
            const start = dealCards(number);
            return isWon(findWay(start).reduce((position, move) => play(position, move), start));
        }));
        expect(results).toEqual(Array(12).fill(true));
    });

    test('random games can all be won', async ({ page }) => {
        const results = await page.evaluate(() => Array.from({ length: 5 }, () => Array.isArray(findWay(dealCards(randomNumber())))));
        expect(results).toEqual(Array(5).fill(true));
    });
});

test('the twelve deals are all different, named and quoted', async ({ page }) => {
    const deals = await page.evaluate(() => DEALS);
    expect(deals).toHaveLength(12);
    for (const key of ['number', 'name', 'ref', 'verse']) expect(new Set(deals.map((d) => d[key])).size).toBe(12);
});
