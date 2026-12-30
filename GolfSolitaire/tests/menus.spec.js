const { test, expect } = require('@playwright/test');
const { GAME_URL, open, start, clear } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const rows = (page) => page.locator('#scores tbody tr');
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const five = [3000, 2800, 2600, 2400, 2200].map((score, i) => ({ name: `P${i}`, score, hole: i }));

test.describe('the menu', () => {
    test('opens with one hole to play, and says what the game is', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Golf Solitaire');
        await expect(title(page)).toHaveText('Golf Solitaire');
        await expect(page.locator('#overlay-detail')).toContainText('one rank higher or lower');
        await expect(page.locator('#picker')).toBeHidden();
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#hole')).toHaveText('1/12');
        await expect(page.locator('#hole-name')).toHaveText('Green Pastures');
    });

    test('any hole cleared, and the next, can be picked', async ({ page }) => {
        await open(page, { 'golf-solitaire-holes': [900, 1000] });
        await expect(page.locator('#pick-name')).toHaveText('3. Lilies of the Field');
        await page.locator('#btn-next').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('3. Lilies of the Field');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-best')).toHaveText('best 1000');
        await page.locator('#btn-start').click();
        await expect(page.locator('#hole')).toHaveText('2/12');
    });

    test('a random deal is numbered', async ({ page }) => {
        await open(page);
        await page.locator('#btn-random').click();
        await expect(page.locator('#hole')).toHaveText('Random');
        await expect(page.locator('#hole-name')).toHaveText(/^Random deal \d+$/);
    });

    test('a game in hand is asked about before it is given up, from the menu or by N', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.press('Space');
        await page.keyboard.press('n');
        await expect(page.locator('#btn-random')).toHaveText('Give up your game?');
        await expect(page.locator('#overlay-score')).toHaveText('Green Pastures, 35 cards left');
        await page.locator('#btn-hole').click();
        await expect(page.locator('#btn-random')).toHaveText('Random deal');
        await page.locator('#btn-start').click();
        await expect(page.locator('#stock-count')).toHaveText('15');
        await page.keyboard.press('n');
        await page.keyboard.press('n');
        await expect(page.locator('#hole')).toHaveText('Random');
    });
});

test.describe('high scores', () => {
    test('a top five score takes a name, and is on the menu after', async ({ page }) => {
        await open(page);
        await start(page);
        await clear(page);
        await expect(page.locator('#name-input')).toBeFocused();
        const score = await page.evaluate(() => score());
        await page.keyboard.type('Ruth nu12');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveText([`1Ruth nu12${score}1`]);
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(title(page)).toHaveText('High Scores');
        await expect(rows(page)).toHaveCount(1);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText([`1Ruth nu12${score}1`]);
        await expect(page.locator('#best')).toHaveText(String(score));
    });

    test('a score is kept if the page is closed before it is signed', async ({ page }) => {
        await open(page, { 'golf-solitaire-name': 'Boaz' });
        await start(page);
        await clear(page);
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        expect((await saved(page, 'golf-solitaire-scores'))[0].name).toBe('Boaz');
        await expect(page.locator('#overlay-score')).toHaveText(''); // the hole is not dealt again
    });

    test('only five are kept, and a lower score is not asked for a name', async ({ page }) => {
        await open(page, { 'golf-solitaire-scores': five });
        await start(page);
        await page.evaluate(() => { game.hints = 100; });
        await clear(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await expect(page.locator('#btn-start')).toBeFocused();
        expect(await page.evaluate(() => [addScore('Tie', 2200, 1), addScore('Eve', 2700, 1)])).toEqual([-1, 2]);
        expect((await saved(page, 'golf-solitaire-scores')).map((s) => s.score)).toEqual([3000, 2800, 2700, 2600, 2400]);
    });

    test('a name is shown as it is written', async ({ page }) => {
        await open(page, { 'golf-solitaire-scores': [{ name: '<b>x</b>', score: 9, hole: 0 }] });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1<b>x</b>9Random']);
    });

    test('no scores yet', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toHaveText('No scores yet. Yours could be the first!');
    });
});

test.describe('saving', () => {
    test('a game goes on after the page is closed', async ({ page }) => {
        await open(page);
        await start(page, 4);
        await page.evaluate(() => { giveHint(); makeMove(FLIP); makeMove(FLIP); undo(); });
        const before = await page.evaluate(() => JSON.stringify([at, game]));
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => JSON.stringify([at, game]))).toBe(before);
    });

    test('a game out of moves comes back out of moves', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { while (state === 'playing') makeMove(FLIP); });
        await page.reload();
        await page.locator('#btn-start').click();
        await expect(title(page)).toHaveText('Out of moves');
    });

    test('the best of each hole, and the most cleared, only go up', async ({ page }) => {
        await open(page, { 'golf-solitaire-best': '20', 'golf-solitaire-holes': [5000] });
        await expect(page.locator('#overlay-detail')).toContainText('Most cleared: 20 of 35.');
        await start(page);
        await page.evaluate(() => { while (state === 'playing') makeMove(FLIP); });
        expect(await saved(page, 'golf-solitaire-best')).toBe(20);
        await start(page);
        await clear(page);
        expect(await saved(page, 'golf-solitaire-best')).toBe(35);
        expect((await saved(page, 'golf-solitaire-holes'))[0]).toBe(5000);
    });

    const good = { hole: 1, number: 642, turns: [7], undos: 0, hints: 0, before: null };
    for (const [what, value] of Object.entries({
        'not JSON': '{', 'a number': 5, 'a move against the rules': { ...good, turns: [7, 99] }, 'moves that are not a list': { ...good, turns: 'x' },
        'the wrong deal for the hole': { ...good, number: 3 }, 'no such hole': { ...good, hole: 13 }, 'a charge that is not a count': { ...good, hints: -1 },
        'a restart that is not a list': { ...good, turns: [], before: 7 },
    })) {
        test(`a damaged save is passed over: ${what}`, async ({ page }) => {
            await open(page, { 'golf-solitaire-game': value, 'golf-solitaire-scores': value, 'golf-solitaire-holes': value, 'golf-solitaire-best': 'x' });
            await expect(page.locator('#btn-start')).toHaveText('Deal');
            await page.locator('#btn-start').click();
            await expect(page.locator('#stock-count')).toHaveText('16');
        });
    }

    test('the same save undamaged is read', async ({ page }) => {
        await open(page, { 'golf-solitaire-game': good });
        await expect(page.locator('#btn-start')).toHaveText('Continue');
    });

    test('it plays when the browser refuses to store anything', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
        await open(page);
        await start(page);
        await clear(page);
        await expect(title(page)).toHaveText('Cleared!');
        await expect(page.locator('#btn-start')).toHaveText('Next: Straight Paths');
    });

    test('a move in another tab is followed', async ({ page, context }) => {
        await open(page);
        await start(page);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.evaluate(() => { resumeGame(); makeMove(FLIP); });
        await expect(title(page)).toBeVisible();
        await page.locator('#btn-start').click();
        await expect(page.locator('#stock-count')).toHaveText('15');
    });
});

for (const [width, height] of [[320, 568], [568, 320], [390, 664], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
    test(`everything is in view at ${width} by ${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, { 'golf-solitaire-holes': [900] });
        await start(page, 2);
        const bad = await page.evaluate(() => {
            const out = [];
            const boxes = [...document.querySelectorAll('.hud, .column, #stock, #foundation, #status, .tools button')].map((el) => [el.id || el.className, el.getBoundingClientRect()]);
            for (const [name, b] of boxes) if (b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5) out.push(name);
            const col = document.querySelector('.column').getBoundingClientRect();
            if (col.bottom > document.querySelector('#stock').getBoundingClientRect().top) out.push('columns lie over the stock');
            if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways');
            return out;
        });
        expect(bad).toEqual([]);
        // Every rank in a column can be read: no corner is covered by the card on it.
        const clear = await page.evaluate(() => [...document.querySelectorAll('.column')].every((c) => {
            const cards = [...c.querySelectorAll('.card')];
            return cards.slice(0, -1).every((card, i) => card.querySelector('.corner').getBoundingClientRect().bottom <= cards[i + 1].getBoundingClientRect().top + 1);
        }));
        expect(clear).toBe(true);
    });
}
