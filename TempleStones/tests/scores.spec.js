// The top five, and everything else the browser remembers.
const { test, expect } = require('@playwright/test');
const { open, startStill, finish, row } = require('./helpers');

const FIVE = [row('Ann', 5000, 5), row('Ben', 4000, 4), row('Cal', 3000, 3), row('Dot', 2000, 2), row('Eve', 1000, 1)];
const SCORES = 'temple-stones-scores';
const GAME = 'temple-stones-game';
const names = (page) => page.locator('#scores tbody tr td:nth-child(2)').allTextContents();

test.describe('Temple Stones: top five scores', () => {
    test('the list opens from the menu and closes again', async ({ page }) => {
        await open(page, { [SCORES]: FIVE });
        await expect(page.locator('#scores')).toBeHidden();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toBeVisible();
        expect(await names(page)).toEqual(['Ann', 'Ben', 'Cal', 'Dot', 'Eve']);
        await expect(page.locator('#scores tbody tr').first()).toContainText('5000');
        await page.locator('#btn-menu').click();
        await expect(page.locator('#scores')).toBeHidden();
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
    });

    test('an empty list says so', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('a top five score asks for a name and keeps it', async ({ page }) => {
        await open(page, { [SCORES]: FIVE });
        await startStill(page);
        await finish(page, 3500);
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#name-input')).toBeFocused();
        await page.locator('#name-input').fill('  Hiram   of Tyre ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await names(page)).toEqual(['Ann', 'Ben', 'Hiram of Tyr', 'Cal', 'Dot']);
        await expect(page.locator('#scores tr.new')).toContainText('Hiram');
        await page.reload();
        await page.locator('#btn-scores').click();
        expect(await names(page)).toEqual(['Ann', 'Ben', 'Hiram of Tyr', 'Cal', 'Dot']);
    });

    test('the last name is offered next time', async ({ page }) => {
        await open(page);
        await startStill(page);
        await finish(page, 100);
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').click();
        await page.locator('#btn-start').click();
        await finish(page, 200);
        await expect(page.locator('#name-input')).toHaveValue('Ruth');
    });

    test('a score is in the list even if the page closes before it is signed', async ({ page }) => {
        await open(page);
        await startStill(page);
        await finish(page, 700);
        await page.reload();
        await page.locator('#btn-scores').click();
        expect(await names(page)).toEqual(['Friend']);
    });

    test('a sixth-best score, or none at all, does not ask', async ({ page }) => {
        await open(page, { [SCORES]: FIVE });
        await startStill(page);
        await finish(page, 1000); // a tie goes to the older score
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#name-form')).toBeHidden();
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await startStill(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('typing a name does not play the game', async ({ page }) => {
        await open(page);
        await startStill(page);
        await finish(page, 700);
        await page.waitForTimeout(700);
        await page.locator('#name-input').fill('');
        await page.keyboard.type('Pop C');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#name-input')).toHaveValue('Pop C');
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page, { [SCORES]: [row('<b>x</b>', 10)] });
        await page.locator('#btn-scores').click();
        expect(await names(page)).toEqual(['<b>x</b>']);
        await expect(page.locator('#scores td b')).toHaveCount(0);
    });

    test('damaged storage is ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        for (const bad of ['{', '7', 'null', '[null,{"name":5,"score":9},{"name":"A","score":-1},{"name":"B","score":"9"}]']) {
            await open(page, { [SCORES]: bad, [GAME]: bad, 'temple-stones-reached': bad });
            expect(await page.evaluate(() => loadScores())).toEqual([]);
            await expect(page.locator('#btn-start')).toHaveText('Start Game');
        }
        expect(errors).toEqual([]);
    });

    test('the game plays, and remembers for the visit, when storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } });
        });
        await open(page);
        await startStill(page);
        await finish(page, 900);
        await page.locator('#name-input').fill('Amos');
        await page.keyboard.press('Enter');
        expect(await names(page)).toEqual(['Amos']);
    });

    test('an old best score comes over once, and best follows the score as it passes', async ({ page }) => {
        await open(page, { 'temple-stones-best': '500' });
        await expect(page.locator('#best')).toHaveText('500');
        await startStill(page);
        await page.evaluate(() => { score = 640; updateHud(); });
        await expect(page.locator('#best')).toHaveText('640');
    });
});

test.describe('Temple Stones: carrying on later', () => {
    test('a game left behind can be continued exactly as it was', async ({ page }) => {
        await open(page);
        await startStill(page);
        const snapshot = () => page.evaluate(() => JSON.stringify({ board, current, held, holdUsed, nextQueue, bag, score, lines, level }));
        await page.keyboard.press('c');
        await page.keyboard.press('Space');
        await page.evaluate(() => { spawn('T'); });
        for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(k);
        const before = await snapshot();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        await page.evaluate(() => cancelAnimationFrame(animId));
        expect(await snapshot()).toBe(before);
    });

    test('a finished game is not offered again', async ({ page }) => {
        await open(page);
        await startStill(page);
        await finish(page, 50);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
    });

    test('a new game over an old one keeps the old score', async ({ page }) => {
        await open(page);
        await startStill(page);
        await page.evaluate(() => { score = 1200; updateHud(); });
        await page.reload();
        await page.locator('#btn-new').click();
        await expect(page.locator('#score')).toHaveText('0');
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 1200, course: 1 }]);
    });

    test('a saved game that cannot be right is not offered', async ({ page }) => {
        await open(page);
        await startStill(page);
        await page.evaluate(() => saveGame());
        const good = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), GAME));
        const bad = [
            { ...good, board: good.board.slice(1) },
            { ...good, board: good.board.map(() => 'QQQQQQQQQQ') },
            { ...good, queue: ['I'] },
            { ...good, bag: ['nope'] },
            { ...good, held: 'constructor' },
            { ...good, stone: { ...good.stone, x: -40 } },
            { ...good, stone: { ...good.stone, y: -1e9 } },
            { ...good, stone: null },
            { ...good, lines: -3 },
            { ...good, start: 21 },
        ];
        const verdicts = await page.evaluate(({ k, list }) => list.map((g) => {
            localStorage.setItem(k, JSON.stringify(g));
            return loadGame();
        }), { k: GAME, list: bad });
        expect(verdicts).toEqual(bad.map(() => null));
        expect(await page.evaluate(({ k, g }) => { localStorage.setItem(k, JSON.stringify(g)); return !!loadGame(); }, { k: GAME, g: good })).toBe(true);
    });

    test('a paused game can be ended, and its score counts', async ({ page }) => {
        await open(page);
        await startStill(page);
        await page.evaluate(() => { score = 800; updateHud(); });
        await page.keyboard.press('p');
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeVisible();
        expect(await page.evaluate(() => loadScores()[0].score)).toBe(800);
    });
});
