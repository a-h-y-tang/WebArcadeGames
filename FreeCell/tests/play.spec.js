const { test, expect } = require('@playwright/test');
const { open, start, lay, finish, card, slot, board, settled } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
const status = (page) => page.locator('#status');

test.describe('with the mouse', () => {
    test('click a card, then where it goes', async ({ page }) => {
        await lay(page, ['KC 6H', 'KD 7S', '9C']);
        await card(page, '6H').click();
        await expect(card(page, '6H')).toHaveAttribute('aria-pressed', 'true');
        await expect(card(page, '7S')).toHaveClass(/fits/);
        await expect(card(page, '9C')).not.toHaveClass(/fits/);
        await card(page, '7S').click();
        expect((await board(page)).cols.slice(0, 2)).toEqual(['KC', 'KD 7S 6H']);
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('clicking a card partway up a run lifts the cards on it', async ({ page }) => {
        await lay(page, ['KC 9S 8H 7S', 'TD']);
        await card(page, '9S').click({ position: { x: 20, y: 8 } });
        await card(page, 'TD').click();
        expect((await board(page)).cols.slice(0, 2)).toEqual(['KC', 'TD 9S 8H 7S']);
    });

    test('cards go to the cell or column clicked, and home', async ({ page }) => {
        await lay(page, ['KC AH', 'KD 7S']);
        await card(page, '7S').click();
        await slot(page, 2).click();
        expect((await board(page)).cells).toBe('-- -- 7S --');
        await settled(page);
        await card(page, 'AH').click();
        await slot(page, 6).click();
        expect((await board(page)).home).toEqual([0, 0, 1, 0]);
        await card(page, '7S').click();
        await slot(page, 12).click();
        expect((await board(page)).cols[4]).toBe('7S');
    });

    test('a full cell stands for any empty one', async ({ page }) => {
        await lay(page, ['KC 9H'], '2C');
        await card(page, '9H').click();
        await card(page, '2C').click();
        expect((await board(page)).cells).toBe('2C 9H -- --');
    });

    test('a double click sends the clicked card home, and never another', async ({ page }) => {
        await lay(page, ['KC 3D 2S AH', 'KD 2H']);
        await card(page, 'AH').dblclick();
        await settled(page);
        await card(page, '3D').dblclick({ position: { x: 20, y: 8 } });
        await expect(status(page)).toContainText('one at a time');
        expect((await board(page)).home).toEqual([0, 0, 1, 0]);
        await card(page, '2H').dblclick();
        expect((await board(page)).home).toEqual([0, 0, 2, 0]);
    });

    test('a second slow click puts the card back', async ({ page }) => {
        await lay(page, ['AH']);
        await card(page, 'AH').click();
        await page.waitForTimeout(450);
        await card(page, 'AH').click();
        await expect(card(page, 'AH')).toHaveAttribute('aria-pressed', 'false');
        expect((await board(page)).home).toEqual([0, 0, 0, 0]);
    });

    test('drag a run to a column, and a card to a cell', async ({ page }) => {
        await lay(page, ['KC 9S 8H', 'TD', 'KD 4C']);
        await card(page, '9S').dragTo(card(page, 'TD'), { sourcePosition: { x: 20, y: 8 } });
        expect((await board(page)).cols.slice(0, 2)).toEqual(['KC', 'TD 9S 8H']);
        await settled(page);
        await card(page, '4C').dragTo(slot(page, 3));
        expect((await board(page)).cells).toBe('-- -- -- 4C');
        await settled(page);
        await card(page, '4C').dragTo(slot(page, 1));
        expect((await board(page)).cells).toBe('-- 4C -- --');
        await expect(page.locator('#moves')).toHaveText('3');
        await expect(page.locator('.held, .dragged')).toHaveCount(0);
    });

    test('a card dropped where it does not go returns, and says why', async ({ page }) => {
        await lay(page, ['KC 6H', '9C']);
        await settled(page);
        const before = await card(page, '6H').boundingBox();
        await card(page, '6H').dragTo(card(page, '9C'));
        await expect(status(page)).toHaveText('The 6 of hearts does not go on the 9 of clubs.');
        await settled(page);
        expect(await card(page, '6H').boundingBox()).toEqual(before);
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('every other refusal says why too', async ({ page }) => {
        await lay(page, ['KC 9S 4H', '9H', 'TD 9C 8D 7C', 'QS', 'QC', 'QD', 'QH'], '2C 2S 2D 3D');
        await card(page, '9S').click({ position: { x: 20, y: 8 } });
        await expect(status(page)).toHaveText('The 9 of spades is under cards that are not in order.');
        await card(page, '9H').click();
        await card(page, '2C').click();
        await expect(status(page)).toHaveText('All four free cells are full.');
        await card(page, '9H').dblclick();
        await expect(status(page)).toHaveText('The 9 of hearts is not ready to go home.');
        await card(page, '9C').click({ position: { x: 20, y: 8 } });
        await slot(page, 15).click();
        await expect(status(page)).toHaveText('Only one card can move there now. Free a cell or a column first.');
        await page.locator('#btn-auto').click({ force: true });
        await expect(status(page)).toHaveText('No card can safely go home yet.');
    });
});

test.describe('with the keyboard', () => {
    test('arrows find a card and Space moves it', async ({ page }) => {
        await lay(page, ['KC 6H', 'KD 7S']);
        await card(page, '6H').focus();
        await page.keyboard.press('Space');
        await page.keyboard.press('ArrowRight');
        await expect(card(page, '7S')).toBeFocused();
        await page.keyboard.press('Space');
        expect((await board(page)).cols[1]).toBe('KD 7S 6H');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowUp');
        await expect(slot(page, 1)).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await expect(slot(page, 7)).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(slot(page, 15)).toBeFocused();
    });

    test('focus is never lost under a card', async ({ page }) => {
        await lay(page, ['KC AH', 'KD 2H']);
        await card(page, 'AH').focus();
        await page.keyboard.press('a');
        expect((await board(page)).home).toEqual([0, 0, 2, 0]);
        await expect(card(page, '2H')).toBeFocused();
        await expect(page.locator('#board button[tabindex="0"]')).toHaveCount(1);
    });

    test('letters work the buttons, and Escape puts a card back before leaving', async ({ page }) => {
        await start(page, 1);
        await page.keyboard.press('h');
        await expect(page.locator('.hinted')).toHaveCount(2);
        await page.locator('.card.hinted').first().click();
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('keys such as Tab and Shift deal nothing from the menu', async ({ page }) => {
        for (const key of ['Tab', 'Shift', 'x', 'F2']) await page.keyboard.press(key);
        await expect(page.locator('#overlay')).toBeVisible();
        expect(await page.evaluate(() => game)).toBe(null);
    });

    test('browser shortcuts are left alone, but Ctrl+Z undoes', async ({ page }) => {
        await start(page, 1);
        await page.evaluate(() => { const [move] = movesFrom(at); makeMoves([move]); });
        await page.keyboard.press('Control+r').catch(() => {});
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true })));
        expect(await page.evaluate(() => countMoves(game.turns))).toBe(1);
        await page.keyboard.press('Escape');
        await page.locator('#btn-start').click();
        await page.keyboard.press('Control+z');
        expect(await page.evaluate(() => countMoves(game.turns))).toBe(0);
    });
});

test.describe('help', () => {
    test('undo goes back a move and counts as one', async ({ page }) => {
        await start(page, 1);
        const before = await board(page);
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        await page.evaluate(() => makeMoves([[0, 8, 1]]));
        await page.locator('#btn-undo').click();
        expect(await board(page)).toEqual(before);
        await expect(page.locator('#moves')).toHaveText('2');
    });

    test('a sweep of cards home is undone at one stroke', async ({ page }) => {
        await start(page, 1);
        await page.evaluate(() => {
            const way = findWay(at);
            while (!(safeMove(at) && safeMove(play(at, safeMove(at))))) makeMoves([way.shift()]);
        });
        const before = await board(page);
        const moves = Number(await page.locator('#moves').textContent());
        await page.locator('#btn-auto').click();
        const sent = Number(await page.locator('#moves').textContent()) - moves;
        expect(sent).toBeGreaterThan(1); // each card counts
        await page.locator('#btn-undo').click();
        expect(await board(page)).toEqual(before);
    });

    test('restart lays the same cards, and undo brings the game back', async ({ page }) => {
        await start(page, 2);
        const first = await board(page);
        await page.evaluate(() => { makeMoves([[0, 8, 1]]); makeMoves([[1, 9, 1]]); });
        const later = await board(page);
        await page.locator('#btn-restart').click();
        expect(await board(page)).toEqual(first);
        await expect(page.locator('#moves')).toHaveText('0');
        await page.reload();
        await page.locator('#btn-start').click();
        await page.locator('#btn-undo').click();
        expect(await board(page)).toEqual(later);
        await expect(page.locator('#moves')).toHaveText('3');
    });

    test('following hints wins the hardest deal, and a hint is charged once', async ({ page }) => {
        await start(page, 12);
        await page.locator('#btn-hint').click();
        await expect(status(page)).toContainText(/^Move the /);
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => game.hints)).toBe(1);
        const result = await page.evaluate(() => {
            let n = 0;
            for (; state === 'playing' && n < 300; n++) {
                giveHint();
                makeMoves([advice.move]);
            }
            return { state, n, hints: game.hints };
        });
        expect(result.state).toBe('won');
        expect(result.hints).toBe(result.n);
    });

    test('a hint owns up when there is no way left', async ({ page }) => {
        await lay(page, ['KC 2C', 'KS 2S AC', 'KD 3C AS', 'KH QH', 'JS', 'JC', 'JD', 'JH'], '9C 9S 9D 9H');
        await page.evaluate(() => { at = { ...at, cols: at.cols.map((col) => (col.length > 1 ? [col[0]] : col)) }; });
        await page.locator('#btn-hint').click();
        await expect(status(page)).toContainText('There is no way to win from here');
        await expect(page.locator('.hinted')).toHaveCount(0);
    });

    test('being stuck is pointed out', async ({ page }) => {
        await lay(page, ['KS', 'KC', 'KD', 'KH', 'JS', 'JC', 'JD', 'JH'], '9C 9S 9D 9H');
        await expect(status(page)).toHaveText('No card can move. Undo, or restart the deal.');
    });
});

test.describe('the board', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [1024, 768], [390, 664], [320, 568], [750, 342], [568, 320]]) {
        test(`fits ${width} by ${height} with the longest column there can be`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await lay(page, ['5C 6D 8C 9D TC JD KH QS JH TS 9H 8S 7H 6S 5H 4S 3H 2S AH', 'KD', 'KS']);
            await settled(page);
            const m = await page.evaluate(() => {
                const box = (el) => el.getBoundingClientRect();
                const all = [...document.querySelectorAll('#board button, .tools button, .hud strong')].map(box);
                return {
                    left: Math.min(...all.map((b) => b.left)), right: Math.max(...all.map((b) => b.right)), bottom: Math.max(...all.map((b) => b.bottom)),
                    boardBottom: Math.max(...cards.map((c) => box(c).bottom)), foot: box(document.querySelector('#stage')).bottom,
                    width: innerWidth, height: innerHeight, scroll: document.documentElement.scrollHeight, card: box(cards[51]).width,
                };
            });
            expect(m.left).toBeGreaterThanOrEqual(0);
            expect(m.right).toBeLessThanOrEqual(m.width);
            expect(m.bottom).toBeLessThanOrEqual(m.height);
            expect(m.boardBottom).toBeLessThanOrEqual(m.foot + 1);
            expect(m.scroll).toBeLessThanOrEqual(m.height);
            expect(m.card).toBeGreaterThan(34);
        });
    }

    test('time runs only while playing', async ({ page }) => {
        await start(page, 1);
        await expect(page.locator('#time')).toHaveText('0:01', { timeout: 3000 });
        await page.keyboard.press('Escape');
        const seconds = await page.evaluate(() => game.seconds);
        await page.waitForTimeout(1300);
        expect(await page.evaluate(() => game.seconds)).toBe(seconds);
    });
});

test('a whole deal can be won by clicking', async ({ page }) => {
    test.setTimeout(60000);
    await start(page, 1);
    await finish(page, 12);
    for (let i = 0; i < 12 && await page.evaluate(() => state) === 'playing'; i++) {
        await settled(page);
        const [from, to] = await page.evaluate(() => {
            const [move] = findWay(at);
            const [first] = lifted(at, move[0], move[2]);
            const goal = move[1] === HOME ? { place: HOME, x: 4 + suitOf(first), up: true } : { place: move[1], x: move[1] % 8, up: isCell(move[1]) };
            const index = (b) => [...board.children].indexOf(b);
            return [index(cards[first]), index(topAt(goal))];
        });
        await page.locator('#board > button').nth(from).click({ position: { x: 20, y: 8 } });
        await page.locator('#board > button').nth(to).click();
    }
    await expect(page.locator('#overlay-title')).toHaveText('You win!');
});
