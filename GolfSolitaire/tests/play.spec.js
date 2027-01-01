const { test, expect } = require('@playwright/test');
const { open, start, lay, clear, column } = require('./helpers');

const status = (page) => page.locator('#status');
const score = (page) => page.locator('#score');
const left = (page) => page.locator('#left');
const label = (page) => page.locator('#foundation');

test.describe('playing', () => {
    test.beforeEach(({ page }) => open(page));

    test('clicking a column anywhere plays its bottom card', async ({ page }) => {
        await lay(page, ['KH 2H 5H', '9C'], '4S', '8D');
        await column(page, 1).click({ position: { x: 10, y: 5 } });
        await expect(label(page)).toHaveAttribute('aria-label', 'Foundation: 5 of hearts');
        await expect(left(page)).toHaveText('3');
        await expect(column(page, 1)).toHaveAttribute('aria-label', 'Column 1: 2 of hearts. Under it: king of hearts.');
        await expect(status(page)).toHaveText('Played the 5 of hearts. 10 points.');
    });

    test('a run pays 10, 20, 30, and a flip ends it', async ({ page }) => {
        await lay(page, ['9C 6H', '7H', '9H 8H'], '5S', '8D 2D');
        for (const [n, points] of [[1, 10], [2, 30], [3, 60], [3, 100]]) {
            await column(page, n).click();
            await expect(score(page)).toHaveText(String(points));
        }
        await expect(status(page)).toHaveText('Played the 9 of hearts. A run of 4: 40 points.');
        await page.locator('#stock').click();
        await expect(status(page)).toHaveText('Turned up the 2 of diamonds. 1 left in the stock.');
        await expect(score(page)).toHaveText('100');
        await page.locator('#stock').click();
        await column(page, 1).click();
        await expect(page.locator('#overlay-title')).toHaveText('Cleared!');
    });

    test('a card that does not go says what would', async ({ page }) => {
        await lay(page, ['7H', '2S'], '4S', '8D KC');
        await column(page, 1).click();
        await expect(status(page)).toHaveText('The 7 of hearts does not go. The 4 of spades takes a 3 or a 5.');
        await expect(left(page)).toHaveText('2');
        await page.locator('#stock').click();
        await column(page, 1).click();
        await expect(status(page)).toHaveText('The 7 of hearts does not go. The king of clubs takes a queen.');
    });

    test('cards that go are marked, by look and by name', async ({ page }) => {
        await lay(page, ['5H', '7H', 'KS 3C'], '4S', '8D');
        await expect(page.locator('.column.goes')).toHaveCount(2);
        await expect(column(page, 1)).toHaveAttribute('aria-label', 'Column 1: 5 of hearts, goes.');
        await expect(column(page, 4)).toHaveAttribute('aria-label', 'Column 4: empty');
    });

    test('number keys play columns, and Space or Enter flips', async ({ page }) => {
        await lay(page, ['5H', 'KH', '6S'], '4S', '8D 2D');
        await page.keyboard.press('1');
        await page.keyboard.press('3');
        await expect(left(page)).toHaveText('1');
        await page.keyboard.press('Space');
        await expect(page.locator('#stock-count')).toHaveText('1');
        await page.keyboard.press('Enter');
        await expect(page.locator('#overlay-title')).toHaveText('Out of moves');
    });

    test('after a click on a card or a button, Space still flips the stock', async ({ page }) => {
        await lay(page, ['6H 5H', 'KH'], '4S', '8D 2D 9D');
        await column(page, 1).click();
        await page.keyboard.press('Space');
        await expect(page.locator('#stock-count')).toHaveText('2');
        await expect(left(page)).toHaveText('2');
        await page.locator('#btn-undo').click();
        await page.keyboard.press('Space');
        await expect(page.locator('#stock-count')).toHaveText('2');
    });

    test('Tab reaches every column, and Enter plays the one in focus', async ({ page }) => {
        await lay(page, ['KH', '5H', '9S'], '4S', '8D');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(column(page, 2)).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(left(page)).toHaveText('2');
        await expect(page.locator('#stock-count')).toHaveText('1');
    });

    test('a key held down does nothing more, and shortcuts are left to the browser', async ({ page }) => {
        await lay(page, ['KH', '9S'], '4S', '8D 2D AD');
        await page.keyboard.down('Space');
        await page.keyboard.down('Space');
        await page.keyboard.up('Space');
        await expect(page.locator('#stock-count')).toHaveText('2');
        await page.evaluate(() => {
            for (const key of ['r', 'n', 'h', '1']) document.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }));
        });
        expect(await page.evaluate(() => [game.turns.length, game.hints])).toEqual([1, 0]);
        await expect(page.locator('#overlay')).toBeHidden();
    });
});

test.describe('undo, restart and hint', () => {
    test.beforeEach(({ page }) => open(page));

    test('undo takes back a play or a flip, for 20 points', async ({ page }) => {
        await lay(page, ['KH 5H', '3H'], '4S', '8D 9D');
        await column(page, 1).click();
        await page.locator('#stock').click();
        await page.keyboard.press('u');
        await expect(page.locator('#stock-count')).toHaveText('2');
        await page.keyboard.press('Control+z');
        await expect(left(page)).toHaveText('3');
        await expect(label(page)).toHaveAttribute('aria-label', 'Foundation: 4 of spades');
        await expect(score(page)).toHaveText('0'); // never less than nothing
        await column(page, 1).click();
        expect(await page.evaluate(() => [at.points, game.undos])).toEqual([10, 2]);
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'false');
    });

    test('undo with nothing to undo costs nothing', async ({ page }) => {
        await start(page);
        await page.keyboard.press('u');
        await expect(status(page)).toHaveText('There is nothing to undo.');
        expect(await page.evaluate(() => game.undos)).toBe(0);
    });

    test('restart deals the same cards, keeps what was charged, and can be undone', async ({ page }) => {
        await start(page, 2);
        const deal = await page.evaluate(() => JSON.stringify(at));
        await page.evaluate(() => giveHint());
        await page.keyboard.press('Space');
        await page.keyboard.press('Space');
        await page.locator('#btn-restart').click();
        expect(await page.evaluate(() => JSON.stringify(at))).toBe(deal);
        expect(await page.evaluate(() => game.hints)).toBe(1);
        await page.keyboard.press('u');
        await expect(page.locator('#stock-count')).toHaveText('14');
        expect(await page.evaluate(() => game.undos)).toBe(0);
    });

    test('hints lead to a cleared hole, each for 50 points', async ({ page }) => {
        await start(page, 12);
        await page.keyboard.press('h');
        await expect(status(page)).toHaveText(/^(Play the .+ from column \d|Flip the stock)\.$/);
        await expect(page.locator('.hinted')).toHaveCount(1);
        await page.keyboard.press('h'); // the same hint again is free
        expect(await page.evaluate(() => game.hints)).toBe(1);
        const hints = await page.evaluate(() => {
            while (state === 'playing') { giveHint(); makeMove(advice); }
            return [cardsLeft(at), game.hints === game.turns.length];
        });
        expect(hints).toEqual([0, true]);
    });

    test('a hint says when the hole can no longer be cleared, for nothing', async ({ page }) => {
        await lay(page, ['KH 5H', '9H'], '4S', '8D 2D');
        await page.locator('#btn-hint').click();
        await expect(status(page)).toHaveText('This can no longer be cleared. Undo to go back, or play on for points.');
        expect(await page.evaluate(() => game.hints)).toBe(0);
    });
});

test.describe('the end of a hole', () => {
    test.beforeEach(({ page }) => open(page));

    test('clearing pays 500, 50 for each card in the stock and 100 for each hole number', async ({ page }) => {
        await lay(page, ['5H', '3H'], '4S', '8D 9D 4D', 3);
        await column(page, 1).click();
        await page.locator('#stock').click();
        await column(page, 2).click();
        await expect(page.locator('#overlay-title')).toHaveText('Cleared!');
        await expect(page.locator('#overlay-score')).toHaveText('920 points');
        await expect(page.locator('#overlay-detail')).toHaveText('20 for cards, 500 for clearing them, 300 for hole 3, 100 for 2 cards in the stock.');
        expect(await page.evaluate(() => localStorage.getItem('golf-solitaire-best'))).toBe('35');
    });

    test('a cleared hole never pays less than 100', async ({ page }) => {
        await lay(page, ['5H'], '4S');
        await page.evaluate(() => { game.hints = 90; });
        await column(page, 1).click();
        await expect(page.locator('#overlay-score')).toHaveText('100 points');
    });

    test('out of moves can be taken back', async ({ page }) => {
        await lay(page, ['KH 5H', '3H'], '4S', '8D');
        await column(page, 1).click();
        await page.locator('#stock').click();
        await expect(page.locator('#overlay-title')).toHaveText('Out of moves');
        await expect(page.locator('#overlay-detail')).toContainText('2 cards are left');
        await expect(page.locator('#btn-start')).toHaveText('Undo');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#stock-count')).toHaveText('1');
    });

    test('out of moves can be tried again, or finished for its points', async ({ page }) => {
        await lay(page, ['KH 5H', '3H'], '4S');
        await column(page, 1).click();
        await page.locator('#btn-again').click();
        await expect(left(page)).toHaveText('3');
        await column(page, 1).click();
        await page.locator('#btn-finish').click();
        await expect(page.locator('#overlay-title')).toHaveText('Hole over');
        await expect(page.locator('#overlay-score')).toHaveText('10 points');
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#btn-start')).toHaveText('Try again');
        expect(await page.evaluate(() => loadReached())).toBe(1);
    });

    test('a tap or key already on its way does not press a button that has just appeared', async ({ page }) => {
        await lay(page, ['KH', '3H'], '9S', '8D');
        await page.keyboard.press('Space');
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay-title')).toHaveText('Out of moves');
        expect(await page.evaluate(() => [state, game.undos])).toEqual(['stuck', 0]);
    });

    test('a hole can be played from the menu to a win by clicks alone', async ({ page }) => {
        await page.locator('#btn-start').click();
        for (const move of await page.evaluate(() => findWay(at))) {
            await (move === 7 ? page.locator('#stock') : column(page, move + 1)).click();
        }
        await expect(page.locator('#overlay-title')).toHaveText('Cleared!');
        await expect(page.locator('#btn-start')).toHaveText('Next: Straight Paths');
    });
});
