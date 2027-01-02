const { test, expect } = require('@playwright/test');
const { GAME_URL, open, start, clear } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const rows = (page) => page.locator('#scores tbody tr');
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const five = [3000, 2800, 2600, 2400, 2200].map((score, i) => ({ name: `P${i}`, score, board: i + 1 }));

test.describe('the menu', () => {
    test('opens with one board to play, and says what the game is', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Mahjong Solitaire');
        await expect(title(page)).toHaveText('Mahjong Solitaire');
        await expect(page.locator('#overlay-detail')).toContainText('nothing lies on it');
        await expect(page.locator('#picker')).toBeHidden();
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#number')).toHaveText('1/12');
        await expect(page.locator('#board-name')).toHaveText('Altar of Stones');
        await expect(page.locator('#left')).toHaveText('64');
    });

    test('any board cleared, and the next, can be picked', async ({ page }) => {
        await open(page, { 'mahjong-boards': [{ score: 900, time: 61000 }, { score: 1000, time: 125000 }] });
        await expect(page.locator('#pick-name')).toHaveText('3. Tent near Bethel');
        await page.locator('#btn-next').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('3. Tent near Bethel');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-best')).toHaveText('best 1000, fastest 2:05');
        await page.locator('#btn-start').click();
        await expect(page.locator('#number')).toHaveText('2/12');
    });

    test('the best time of the older game still counts', async ({ page }) => {
        await open(page, { 'mahjong-best': '200.4' });
        await expect(page.locator('#pick-name')).toHaveText('2. Two Tables');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-best')).toHaveText('fastest 3:20');
        await start(page);
        await clear(page);
        const [first] = await saved(page, 'mahjong-boards');
        expect(first.score).toBeGreaterThan(0);
        expect(first.time).toBeLessThan(200000);
    });

    test('a game in hand is asked about before it is given up, from the menu or by N', async ({ page }) => {
        await open(page);
        await start(page);
        await clear(page, 30);
        await page.keyboard.press('n');
        await expect(page.locator('#btn-deal')).toHaveText('Give up your game?');
        await expect(page.locator('#overlay-score')).toHaveText('Altar of Stones, 60 tiles left');
        await page.locator('#btn-start').click();
        await expect(page.locator('#left')).toHaveText('60');
        await page.keyboard.press('n');
        await page.keyboard.press('n');
        await expect(page.locator('#left')).toHaveText('64');
    });
});

test.describe('the end of a board', () => {
    test('clearing a board opens the next', async ({ page }) => {
        await open(page);
        await start(page);
        await clear(page);
        await expect(title(page)).toHaveText('Cleared!');
        await expect(page.locator('#btn-start')).toHaveText('Next: Two Tables');
        await page.waitForTimeout(550);
        await page.locator('#btn-start').click();
        await expect(page.locator('#number')).toHaveText('2/12');
    });

    test('a key meant for the board does not press the buttons that come up', async ({ page }) => {
        await open(page, { 'mahjong-scores': five });
        await start(page);
        await page.evaluate(() => { game.undos = 100; });
        await clear(page);
        await page.keyboard.press('Enter');
        await expect(title(page)).toHaveText('Cleared!');
        await page.waitForTimeout(550);
        await page.keyboard.press('Enter');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('the last board is followed by a new deal of it', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await clear(page);
        await expect(page.locator('#btn-start')).toHaveText('New deal');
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
        await page.waitForTimeout(550);
        await page.locator('#btn-home').click();
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(title(page)).toHaveText('High Scores');
        await expect(rows(page)).toHaveText([`1Ruth nu12${score}1`]);
        await expect(page.locator('#best')).toHaveText(String(score));
    });

    test('a score is kept if the page is closed before it is signed', async ({ page }) => {
        await open(page, { 'mahjong-name': 'Boaz' });
        await start(page);
        await clear(page);
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        expect((await saved(page, 'mahjong-scores'))[0].name).toBe('Boaz');
        await expect(page.locator('#overlay-score')).toHaveText('');
    });

    test('only five are kept, and a lower score is not asked for a name', async ({ page }) => {
        await open(page, { 'mahjong-scores': five });
        await start(page);
        await page.evaluate(() => { game.undos = 100; });
        await clear(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        expect(await page.evaluate(() => [addScore('Tie', 2200, 1), addScore('Eve', 2700, 1)])).toEqual([-1, 2]);
        expect((await saved(page, 'mahjong-scores')).map((s) => s.score)).toEqual([3000, 2800, 2700, 2600, 2400]);
    });

    test('a name is shown as it is written', async ({ page }) => {
        await open(page, { 'mahjong-scores': [{ name: '<b>x</b>', score: 9, board: 2 }] });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1<b>x</b>92']);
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
        await clear(page, 20);
        await page.evaluate(() => { giveHint(); undo(); });
        const now = () => page.evaluate(() => JSON.stringify([gone, deal.faces, { ...game, time: 0 }]));
        const before = await now();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await now()).toBe(before);
    });

    const good = { board: 1, number: 642, turns: [], undos: 0, hints: 0, time: 5000, before: null };
    for (const [what, value] of Object.entries({
        'not JSON': '{', 'a number': 5, 'a pair against the rules': { ...good, turns: [[0, 1]] }, 'turns that are not pairs': { ...good, turns: [7] },
        'turns that are not a list': { ...good, turns: 'x' }, 'no such board': { ...good, board: 13 }, 'board nought': { ...good, board: 0 }, 'a charge that is not a count': { ...good, hints: -1 },
        'no time': { ...good, time: null }, 'a restart that is not a list': { ...good, before: 7 },
    })) {
        test(`a damaged save is passed over: ${what}`, async ({ page }) => {
            await open(page, { 'mahjong-game': value, 'mahjong-scores': value, 'mahjong-boards': value, 'mahjong-best': 'x' });
            await expect(page.locator('#btn-start')).toHaveText('Deal');
            await page.locator('#btn-start').click();
            await expect(page.locator('#left')).toHaveText('64');
        });
    }

    test('the same save undamaged is read', async ({ page }) => {
        await open(page, { 'mahjong-game': good });
        await expect(page.locator('#btn-start')).toHaveText('Continue');
    });

    test('it plays when the browser refuses to store anything', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
        await open(page);
        await start(page);
        await clear(page);
        await expect(title(page)).toHaveText('Cleared!');
    });

    test('a move in another tab is followed', async ({ page, context }) => {
        await open(page);
        await start(page);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.evaluate(() => { resumeGame(); way[0].forEach(chooseTile); });
        await expect(title(page)).toBeVisible();
        await page.locator('#btn-start').click();
        await expect(page.locator('#left')).toHaveText('62');
    });
});

for (const [width, height] of [[320, 568], [568, 320], [390, 664], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
    test(`everything is in view at ${width} by ${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, { 'mahjong-boards': [{ score: 900, time: 61000 }] });
        for (let n = 1; n <= 12; n++) {
            await start(page, n);
            const { out, size } = await page.evaluate(() => {
                const boxes = [...document.querySelectorAll('.hud, .stat, .tile, #board-name, #status, .tools button')].map((el) => [el.id || el.className, el.getBoundingClientRect()]);
                const bad = boxes.filter(([, b]) => b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5).map(([name]) => name);
                const stage = document.querySelector('#stage').getBoundingClientRect();
                for (const el of document.querySelectorAll('.tile')) {
                    const b = el.getBoundingClientRect();
                    if (b.top < stage.top - 0.5 || b.bottom > stage.bottom + 0.5 || b.right > stage.right + 0.5) bad.push('a tile is off the stage');
                }
                if (document.documentElement.scrollWidth > innerWidth) bad.push('scrolls sideways');
                return { out: bad, size: document.querySelector('.tile').getBoundingClientRect() };
            });
            expect(out, `board ${n}`).toEqual([]);
            expect(size.width, `board ${n}`).toBeGreaterThanOrEqual(30);
            expect(size.height, `board ${n}`).toBeGreaterThanOrEqual(36);
        }
    });
}
