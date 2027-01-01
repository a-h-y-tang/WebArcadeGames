const { test, expect } = require('@playwright/test');
const { open, start, lay, clear, tile } = require('./helpers');

const status = (page) => page.locator('#status');
const left = (page) => page.locator('#left');
const ROW = ['1.1.1.1.1'];

test.describe('playing', () => {
    test.beforeEach(({ page }) => open(page));

    test('two free tiles that match are taken', async ({ page }) => {
        await lay(page, ROW, 'fish bee fish bee sun');
        await tile(page, 0).click();
        await expect(tile(page, 0)).toHaveAttribute('aria-pressed', 'true');
        await expect(status(page)).toHaveText('The fish. Now find another.');
        await tile(page, 2).click();
        await expect(left(page)).toHaveText('3');
        await expect(tile(page, 0)).toBeHidden();
        await expect(page.locator('#score')).toHaveText('20');
        await expect(status(page)).toHaveText('Two fish taken. 3 tiles left.');
    });

    test('a tile that does not match becomes the chosen one', async ({ page }) => {
        await lay(page, ROW, 'fish bee fish bee sun');
        await tile(page, 0).click();
        await tile(page, 1).click();
        await expect(left(page)).toHaveText('5');
        await expect(page.locator('[aria-pressed="true"]')).toHaveCount(1);
        await expect(tile(page, 1)).toHaveAttribute('aria-pressed', 'true');
        await tile(page, 1).click();
        await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
    });

    test('a tile that is held says why, and the chosen one stays chosen', async ({ page }) => {
        await lay(page, ['111.2', '1....'], 'fish bee sun lion fish bee');
        await tile(page, 0).click();
        await tile(page, 1).click();
        await expect(status(page)).toHaveText('The bee is held on both sides.');
        await tile(page, 3).click({ position: { x: 62, y: 76 }, force: true }); // the edge that shows under the tile on it
        await expect(status(page)).toHaveText('The lion is under another tile.');
        await expect(tile(page, 0)).toHaveAttribute('aria-pressed', 'true');
        await expect(left(page)).toHaveText('6');
    });

    test('free tiles are marked, by look and by name', async ({ page }) => {
        await lay(page, ['111'], 'fish bee fish');
        await expect(page.locator('.tile.free')).toHaveCount(2);
        await expect(tile(page, 0)).toHaveAttribute('aria-label', 'fish, free, row 1, column 1, level 1');
        await expect(tile(page, 1)).toHaveAttribute('aria-label', 'bee, held, row 1, column 2, level 1');
    });

    test('undo brings back pairs one by one, and each is charged', async ({ page }) => {
        await lay(page, ROW, 'fish bee fish bee sun');
        await page.keyboard.press('u');
        await expect(status(page)).toHaveText('There is nothing to undo.');
        await tile(page, 0).click();
        await tile(page, 2).click();
        await page.keyboard.press('Control+z');
        await expect(left(page)).toHaveText('5');
        await expect(page.locator('#score')).toHaveText('0');
        expect(await page.evaluate(() => game.undos)).toBe(1);
    });

    test('a hint marks a pair once, and following it never loses the board', async ({ page }) => {
        await start(page, 1, 5);
        for (let n = 1; n <= 32; n++) {
            const pair = await page.evaluate(() => { giveHint(); giveHint(); return advice; });
            if (n === 1) await expect(page.locator('.tile.hinted')).toHaveCount(2);
            expect(await page.evaluate(() => game.hints)).toBe(n);
            await page.evaluate(([a, b]) => { chooseTile(a); chooseTile(b); }, pair);
        }
        await expect(page.locator('#overlay-title')).toHaveText('Cleared!');
    });

    test('a hint still holds after another pair of the same way is taken first', async ({ page }) => {
        await start(page, 1, 5);
        const ok = await page.evaluate(() => {
            const later = way.slice(1).find(([a, b]) => takePair(tiles, deal.faces, gone, [a, b]));
            later.forEach(chooseTile);
            return way.length === 31 && way.reduce((g, pair) => g && takePair(tiles, deal.faces, g, pair), gone).every(Boolean);
        });
        expect(ok).toBe(true);
    });

    test('a hint says when the board can no longer be cleared, and is not charged', async ({ page }) => {
        // The two lions lie one on the other.
        await lay(page, ['2.1.1'], 'lion fish fish lion');
        await page.locator('#btn-hint').click();
        await expect(status(page)).toHaveText('This can no longer be cleared. Undo to go back, or play on for points.');
        expect(await page.evaluate(() => game.hints)).toBe(0);
    });

    test('with no pair left the board can be taken back, restarted or finished', async ({ page }) => {
        await lay(page, ROW, 'fish bee fish sun lion');
        await tile(page, 0).click();
        await tile(page, 2).click();
        await expect(page.locator('#overlay-title')).toHaveText('No pairs left');
        await page.waitForTimeout(550);
        await page.locator('#btn-start').click();
        await expect(left(page)).toHaveText('5');
        await tile(page, 0).click();
        await tile(page, 2).click();
        await page.waitForTimeout(550);
        await page.locator('#btn-finish').click();
        await expect(page.locator('#overlay-title')).toHaveText('Board over');
        await expect(page.locator('#btn-start')).toHaveText('Try again');
    });

    test('restart lays the same deal again, and undo brings the game back', async ({ page }) => {
        await start(page);
        await clear(page, 10);
        await page.keyboard.press('r');
        await expect(left(page)).toHaveText('64');
        await page.keyboard.press('u');
        await expect(left(page)).toHaveText('20');
        expect(await page.evaluate(() => game.undos)).toBe(0);
    });

    test('the keyboard alone can take a pair', async ({ page }) => {
        await lay(page, ['1.1', '1.1'], 'fish bee bee fish');
        await page.evaluate(() => { board.focus(); });
        await page.keyboard.press('ArrowRight');
        await expect(tile(page, 0)).toBeFocused(); // the first arrow finds the board
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowDown');
        await expect(tile(page, 2)).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(tile(page, 3)).toBeFocused();
        await page.keyboard.press('Space');
        await expect(left(page)).toHaveText('2');
        await expect(page.locator('.tile:focus')).toHaveCount(1); // it moved on to one still there
    });

    test('the arrows reach every tile that is not covered, on every board', async ({ page }) => {
        const missed = await page.evaluate(() => BOARDS.map((_, n) => {
            newGame(n + 1, 3);
            const open = tiles.map((__, i) => i).filter((i) => !isCovered(tiles, gone, i));
            const seen = new Set([open[0]]);
            for (const i of seen) for (const way of Object.values(ARROWS)) seen.add(nextTile(i, way));
            return open.filter((i) => !seen.has(i)).length;
        }));
        expect(missed).toEqual(Array(12).fill(0));
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', ctrlKey: true })));
        expect(await page.evaluate(() => advice)).toBeNull();
    });
});

test.describe('the clock and the score', () => {
    test.beforeEach(async ({ page }) => { await page.clock.install(); await open(page); });

    test('the clock runs only while the board is in play', async ({ page }) => {
        await start(page);
        await page.clock.runFor(65_000);
        await expect(page.locator('#time')).toHaveText('1:05');
        await page.keyboard.press('Escape');
        await page.clock.runFor(60_000);
        await page.keyboard.press('Enter');
        await page.clock.runFor(5_000);
        await expect(page.locator('#time')).toHaveText('1:10');
        await page.reload();
        await expect(page.locator('#time')).toHaveText('1:10');
    });

    test('the clock stops while the page is hidden', async ({ page }) => {
        await start(page);
        await page.clock.runFor(10_000);
        const hide = (hidden) => page.evaluate((h) => {
            Object.defineProperty(document, 'hidden', { value: h, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        }, hidden);
        await hide(true);
        await page.clock.runFor(60_000);
        await hide(false);
        await page.clock.runFor(5_000);
        await expect(page.locator('#time')).toHaveText('0:15');
    });

    test('clearing pays for tiles, the board and speed, less help', async ({ page }) => {
        await start(page, 2);
        await page.evaluate(() => { giveHint(); game.undos = 2; });
        await page.clock.runFor(112_000); // 200 seconds under the 312 allowed for 52 tiles
        await clear(page);
        expect(await page.evaluate(() => score())).toBe(520 + 500 + 200 + 400 - 40 - 50);
        await expect(page.locator('#overlay-detail')).toHaveText('520 for tiles, 500 for clearing them, 200 for board 2, 400 for speed, less 40 for 2 undos, less 50 for 1 hint.');
        await expect(page.locator('#overlay-score')).toHaveText('1530 points in 1:52');
    });
});
