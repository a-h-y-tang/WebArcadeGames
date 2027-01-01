const { test, expect } = require('@playwright/test');
const { GAME_URL, open, start, finish, board } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const rows = (page) => page.locator('#scores tbody tr');
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const five = [3000, 2800, 2600, 2400, 2200].map((score, i) => ({ name: `P${i}`, score, deal: i }));

test.describe('the menu', () => {
    test('opens with one deal to play, and says what the game is', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Klondike Solitaire');
        await expect(title(page)).toHaveText('Klondike Solitaire');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#deal')).toHaveText('1/12');
        await expect(page.locator('#deal-name')).toHaveText('Seek and Find (game 264)');
    });

    test('nothing on the board shows through the menu', async ({ page }) => {
        await open(page);
        const covered = () => page.evaluate(() => {
            const box = document.querySelector('.panel').getBoundingClientRect();
            const points = [0.05, 0.3, 0.5, 0.7, 0.95].flatMap((a) => [0.05, 0.3, 0.5, 0.7, 0.95].map((b) => [box.left + a * box.width, box.top + b * box.height]));
            return points.every(([x, y]) => document.elementFromPoint(x, y).closest('#overlay'));
        });
        // The board is inert behind the menu, and so unseen by elementFromPoint, unless that is lifted.
        await page.evaluate(() => { main.inert = false; });
        expect(await covered()).toBe(true);
    });

    test('any deal won, and the next, can be picked', async ({ page }) => {
        await open(page, { 'solitaire.wins': [90, 100] });
        await expect(page.locator('#pick-name')).toHaveText('3. The Lighted Candle');
        await page.locator('#btn-next').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('3. The Lighted Candle');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-best')).toHaveText('won in 100 moves');
        await page.locator('#btn-start').click();
        await expect(page.locator('#deal')).toHaveText('2/12');
    });

    test('a random deal is a numbered game', async ({ page }) => {
        await open(page);
        await page.locator('#btn-random').click();
        await expect(page.locator('#deal')).toHaveText('Random');
        await expect(page.locator('#deal-name')).toHaveText(/^Random deal \(game \d+\)$/);
    });

    test('a game in hand is asked about before it is given up', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await page.evaluate(() => turnStock());
        await page.locator('#btn-menu').click();
        await expect(page.locator('#overlay-score')).toHaveText('Seek and Find, 1 move so far');
        await page.locator('#btn-random').click();
        await expect(page.locator('#btn-random')).toHaveText('Give up your game?');
        await page.locator('#btn-deal').click();
        await expect(page.locator('#btn-random')).toHaveText('Random deal');
        await expect(page.locator('#overlay')).toBeVisible();
        await page.locator('#btn-deal').click();
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#moves')).toHaveText('0');
    });
});

test.describe('winning', () => {
    test('pays by deal, moves and hints, and opens the next deal', async ({ page }) => {
        await open(page, { 'solitaire.wins': [90, 100] });
        await start(page, 3);
        await page.evaluate(() => giveHint());
        await finish(page);
        const moves = await page.evaluate(() => game.moves);
        await expect(title(page)).toHaveText('You win!');
        await expect(page.locator('#overlay-score')).toHaveText(`${2300 - 5 * moves - 50} points`);
        await expect(page.locator('#overlay-detail')).toContainText('less 50 for 1 hint');
        await expect(page.locator('#overlay-sub')).toContainText('Luke 15:8');
        expect(await saved(page, 'solitaire.wins')).toEqual([90, 100, moves, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        expect(await saved(page, 'solitaire.game')).toBe(null);
        await expect(page.locator('#btn-start')).toHaveText('Next: Hid Three Months');
        await page.locator('#btn-start').click();
        await expect(page.locator('#deal')).toHaveText('4/12');
    });

    test('a win never pays less than 100', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await page.evaluate(() => { game.moves = 5000; });
        await finish(page);
        await expect(page.locator('#overlay-score')).toHaveText('100 points');
    });

    test('the old best is kept until it is beaten', async ({ page }) => {
        await open(page, { 'solitaire.best': '60' });
        await start(page, 1);
        await expect(page.locator('#best')).toHaveText('60');
        await finish(page);
        expect(await saved(page, 'solitaire.best')).toBe(60);
        await page.evaluate(() => addWin(1, 55));
        expect(await saved(page, 'solitaire.best')).toBe(55);
    });

    test('the last deal and random deals lead to another random deal', async ({ page }) => {
        await open(page);
        for (const [deal, number] of [[12], [0, 264]]) {
            await start(page, deal, number);
            await finish(page);
            await expect(page.locator('#btn-start')).toHaveText('Random deal');
        }
        expect((await saved(page, 'solitaire.wins'))[0]).toBe(0); // the random game was number 264
    });
});

test.describe('high scores', () => {
    test('a top five score takes a name, and is on the menu after', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await finish(page);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth <b>');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(1);
        await expect(page.locator('.mine td').nth(1)).toHaveText('Ruth <b>');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).first()).toContainText('Ruth <b>');
        await page.locator('#btn-home').click();
        await start(page, 1);
        await finish(page);
        await expect(page.locator('#name-input')).toHaveValue('Ruth <b>');
    });

    test('only five are kept, and a lower score asks for no name', async ({ page }) => {
        await open(page, { 'solitaire.scores': five });
        await start(page, 1);
        await finish(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await page.evaluate(() => addScore('Boaz', 2600, 12));
        const names = (await saved(page, 'solitaire.scores')).map((s) => s.name);
        expect(names).toEqual(['P0', 'P1', 'P2', 'Boaz', 'P3']); // an equal score comes after
    });

    test('a score is kept if the page closes before it is named', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await finish(page);
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        await page.locator('#btn-scores').click();
        await expect(rows(page).first()).toContainText('Friend');
    });

    test('says so when there are none', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
    });
});

test.describe('saving', () => {
    test('a game goes on after a reload', async ({ page }) => {
        await open(page);
        await start(page, 2);
        await finish(page, 30);
        const before = await board(page);
        const moves = await page.locator('#moves').textContent();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await board(page)).toEqual(before);
        await expect(page.locator('#moves')).toHaveText(moves);
        await page.locator('#btn-undo').click();
    });

    const bad = {
        'not JSON': '{oops',
        'a deal there is not': { deal: 99, number: 1, turns: [], moves: 0 },
        'the wrong game for its deal': { deal: 1, number: 7, turns: [], moves: 0 },
        'a game out of range': { deal: 0, number: 1e12, turns: [], moves: 0 },
        'a list': [1, 2],
    };
    for (const [what, value] of Object.entries(bad)) {
        test(`a save that is ${what} is passed over`, async ({ page }) => {
            await open(page, { 'solitaire.game': value, 'solitaire.scores': '7', 'solitaire.wins': '"x"', 'solitaire.best': 'abc' });
            await expect(page.locator('#btn-start')).toHaveText('Deal');
            await page.locator('#btn-start').click();
            await expect(page.locator('#best')).toHaveText('—');
        });
    }

    test('moves that break the rules are left out of a save', async ({ page }) => {
        await open(page, { 'solitaire.game': { deal: 1, number: 264, turns: [[[8, 7, 1]], [[0, 0, 1]], [[8, 7, 1]], 5], moves: -3, shelved: 'x' } });
        await page.locator('#btn-start').click();
        await expect(page.locator('#moves')).toHaveText('1');
        expect((await board(page)).waste.split(' ')).toHaveLength(1);
    });

    for (const move of [[0.5, 8, 1], [0, 0.5, 1], [8, 7, 1.5], [8, 7, 2], [0, -1, 1], [99, 7, 1], ['8', 7, 1], [8, 7], null]) {
        test(`a saved move of ${JSON.stringify(move)} does no harm`, async ({ page }) => {
            await open(page, { 'solitaire.game': { deal: 1, number: 264, turns: [[move]], moves: 1 } });
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [...at.cols.flat(), ...at.stock].length)).toBe(52);
            expect(await page.evaluate(() => game.turns)).toEqual([]);
        });
    }

    test('plays on when the browser blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await start(page, 1);
        await finish(page);
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(1);
    });

    test('a game moved on in another tab is taken up from there', async ({ page, context }) => {
        await open(page);
        await start(page, 1);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.locator('#btn-start').click();
        await other.evaluate(() => turnStock());
        await expect(page.locator('#overlay')).toBeVisible();
        await page.locator('#btn-start').click();
        await expect(page.locator('#moves')).toHaveText('1');
    });
});
