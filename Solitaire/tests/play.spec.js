const { test, expect } = require('@playwright/test');
const { open, start, lay, finish, card, slot, board, settled, CORNER } = require('./helpers');

const WASTE = 7, STOCK = 8, HEARTS = 10;

test.beforeEach(async ({ page }) => { await open(page); });
const status = (page) => page.locator('#status');

test.describe('with the mouse', () => {
    test('click a card, then where it goes', async ({ page }) => {
        await lay(page, ['2C / 6H', '7S', '9C']);
        await card(page, '6H').click();
        await expect(card(page, '6H')).toHaveAttribute('aria-pressed', 'true');
        await expect(card(page, '7S')).toHaveClass(/fits/);
        await expect(card(page, '9C')).not.toHaveClass(/fits/);
        await card(page, '7S').click();
        expect((await board(page)).cols.slice(0, 2)).toEqual(['2C', '7S 6H']);
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('clicking a card partway up a run lifts the cards on it', async ({ page }) => {
        await lay(page, ['2C / TC 9H 8S', 'TS']);
        await card(page, '9H').click(CORNER);
        await card(page, 'TS').click();
        expect((await board(page)).cols.slice(0, 2)).toEqual(['2C / TC', 'TS 9H 8S']);
    });

    test('the stock turns a card at each click, and then the waste back over', async ({ page }) => {
        await lay(page, ['KS'], { stock: '3C 4C' });
        await card(page, '4C').click();
        await expect(card(page, '4C')).toHaveAccessibleName('4 of clubs, waste');
        await card(page, '3C').click();
        await slot(page, STOCK).click();
        expect(await board(page)).toMatchObject({ stock: '3C 4C', waste: '' });
        await expect(page.locator('#moves')).toHaveText('3');
    });

    test('a card goes from the waste to a column, home, and back again', async ({ page }) => {
        await lay(page, ['3S'], { waste: 'AH 2H' });
        await card(page, '2H').click();
        await card(page, '3S').click();
        await settled(page);
        await card(page, 'AH').click();
        await slot(page, HEARTS).click();
        await settled(page);
        await card(page, '2H').click();
        await card(page, 'AH').click();
        await settled(page);
        expect((await board(page)).home).toEqual([0, 2, 0, 0]);
        await card(page, '2H').click();
        await card(page, '3S').click();
        expect(await board(page)).toMatchObject({ cols: ['3S 2H', '', '', '', '', '', ''], home: [0, 1, 0, 0] });
    });

    test('any of the four homes will do for a card that is ready', async ({ page }) => {
        await lay(page, ['AS']);
        await card(page, 'AS').click();
        await slot(page, HEARTS).click();
        expect((await board(page)).home).toEqual([1, 0, 0, 0]);
    });

    test('a double click sends the clicked card home, and never another', async ({ page }) => {
        await lay(page, ['5C / 3D 2S', 'AS 2H'], { home: [1, 1, 2, 0] });
        await card(page, '3D').dblclick(CORNER);
        await expect(status(page)).toContainText('one at a time');
        expect((await board(page)).home).toEqual([1, 1, 2, 0]);
        await card(page, '2H').dblclick();
        expect((await board(page)).home).toEqual([1, 2, 2, 0]);
    });

    test('a double click works with another card still picked up', async ({ page }) => {
        await lay(page, ['9C', 'AH']);
        await card(page, '9C').click();
        await card(page, 'AH').dblclick();
        expect((await board(page)).home).toEqual([0, 1, 0, 0]);
    });

    test('a second slow click puts the card back', async ({ page }) => {
        await lay(page, ['AH']);
        await card(page, 'AH').click();
        await page.waitForTimeout(450);
        await card(page, 'AH').click();
        await expect(card(page, 'AH')).toHaveAttribute('aria-pressed', 'false');
        expect((await board(page)).home).toEqual([0, 0, 0, 0]);
    });

    test('drag a run to a column, a card home, and one back', async ({ page }) => {
        await lay(page, ['2C / 9S 8H', 'TD', '3S'], { waste: '9C 2H', home: [0, 1, 0, 0] });
        await card(page, '9S').dragTo(card(page, 'TD'), { sourcePosition: CORNER.position });
        expect((await board(page)).cols.slice(0, 2)).toEqual(['2C', 'TD 9S 8H']);
        await settled(page);
        await card(page, '2H').dragTo(card(page, 'AH'));
        expect((await board(page)).home).toEqual([0, 2, 0, 0]);
        await settled(page);
        await card(page, '2H').dragTo(card(page, '3S'));
        expect((await board(page)).cols[2]).toBe('3S 2H');
        await expect(page.locator('#moves')).toHaveText('3');
        await expect(page.locator('.held, .dragged')).toHaveCount(0);
    });

    test('the card under one being dragged is in view', async ({ page }) => {
        await lay(page, ['KS'], { waste: '5C 9D', home: [0, 2, 0, 0] });
        await settled(page);
        await expect(card(page, '5C')).toBeVisible();
        await expect(card(page, 'AH')).toBeVisible();
    });

    test('a card dropped where it does not go returns, and says why', async ({ page }) => {
        await lay(page, ['6H', '9C']);
        await settled(page);
        const before = await card(page, '6H').boundingBox();
        await card(page, '6H').dragTo(card(page, '9C'));
        await expect(status(page)).toHaveText('The 6 of hearts does not go on the 9 of clubs.');
        await settled(page);
        expect(await card(page, '6H').boundingBox()).toEqual(before);
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('every other refusal says why too', async ({ page }) => {
        await lay(page, ['4C 2C / QH', '9H', '']);
        await card(page, '2C').click({ position: { x: 20, y: 5 } });
        await expect(status(page)).toHaveText('Move the cards off a face-down card to turn it up.');
        await card(page, 'QH').click();
        await slot(page, 2).click();
        await expect(status(page)).toHaveText('Only a king can start an empty column.');
        await card(page, '9H').dblclick();
        await expect(status(page)).toHaveText('The 9 of hearts is not ready to go home.');
        await slot(page, STOCK).click();
        await expect(status(page)).toHaveText('There are no more cards to turn.');
        await page.locator('#btn-auto').click({ force: true });
        await expect(status(page)).toHaveText('No card can safely go home yet.');
    });
});

test.describe('with the keyboard', () => {
    test('arrows find a card and Space moves it', async ({ page }) => {
        await lay(page, ['2C / 6H', '7S'], { waste: '9C' });
        await card(page, '6H').focus();
        await page.keyboard.press('Space');
        await page.keyboard.press('ArrowRight');
        await expect(card(page, '7S')).toBeFocused();
        await page.keyboard.press('Space');
        expect((await board(page)).cols[1]).toBe('7S 6H');
        await page.keyboard.press('ArrowUp');
        await expect(card(page, '9C')).toBeFocused();
        await page.keyboard.press('ArrowRight'); // over the gap in the row
        await expect(slot(page, 9)).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await expect(slot(page, STOCK)).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(card(page, '2C')).toBeFocused();
    });

    test('up from a column goes over its face-down cards', async ({ page }) => {
        await lay(page, ['', '', '5D 2C / 6H']);
        await card(page, '6H').focus();
        await page.keyboard.press('ArrowUp');
        await expect(slot(page, WASTE)).toBeFocused();
    });

    test('focus stays on the stock while it is turned', async ({ page }) => {
        await lay(page, ['KS'], { stock: '3C 4C' });
        await card(page, '4C').focus();
        await page.keyboard.press('Space');
        await expect(card(page, '3C')).toBeFocused();
        await page.keyboard.press('Space');
        await expect(slot(page, STOCK)).toBeFocused();
        await page.keyboard.press('Space');
        await expect(card(page, '4C')).toBeFocused();
        await expect(page.locator('#board button[tabindex="0"]')).toHaveCount(1);
    });

    test('focus is never lost under a card', async ({ page }) => {
        await lay(page, ['5C / AH', '6C / 2H', '9D / KS']);
        await card(page, 'AH').focus();
        await page.keyboard.press('a');
        expect((await board(page)).home).toEqual([0, 2, 0, 0]);
        await expect(card(page, '2H')).toBeFocused();
    });

    test('letters work the buttons, and Escape puts a card back before leaving', async ({ page }) => {
        await start(page, 1);
        await page.keyboard.press('d');
        expect((await board(page)).waste.split(' ')).toHaveLength(1);
        await page.keyboard.press('h');
        await expect(page.locator('.hinted').first()).toBeVisible();
        await page.evaluate(() => pickUp(6, 1));
        await page.keyboard.press('Escape');
        await expect(page.locator('.held')).toHaveCount(0);
        await expect(page.locator('#overlay')).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('keys such as N, Tab and Shift deal nothing from the menu', async ({ page }) => {
        for (const key of ['Tab', 'Shift', 'n', 'F2']) await page.keyboard.press(key);
        await expect(page.locator('#overlay')).toBeVisible();
        expect(await page.evaluate(() => game)).toBe(null);
    });

    test('N asks before it gives up a game', async ({ page }) => {
        await start(page, 1);
        await page.keyboard.press('d');
        await page.keyboard.press('n');
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        expect(await page.evaluate(() => game.moves)).toBe(1);
    });

    test('browser shortcuts are left alone, but Ctrl+Z undoes', async ({ page }) => {
        await start(page, 1);
        await page.evaluate(() => turnStock());
        await page.evaluate(() => { for (const key of ['r', 'd', 'n']) document.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true })); });
        expect(await page.evaluate(() => game.turns.length)).toBe(1);
        await expect(page.locator('#overlay')).toBeHidden();
        await page.keyboard.press('Control+z');
        expect(await page.evaluate(() => game.turns.length)).toBe(0);
    });
});

test.describe('what is hidden', () => {
    test('a face-down card tells nothing, even to a screen reader', async ({ page }) => {
        await lay(page, ['2C / 6H'], { stock: '9D' });
        await expect(card(page, '2C')).toHaveAccessibleName('face-down card, column 1');
        await expect(card(page, '9D')).toHaveAccessibleName('stock, 1 card left');
        await expect(card(page, '2C').locator('.corner')).toBeHidden();
        await expect(card(page, '9D').locator('.middle')).toBeHidden();
    });
});

test.describe('help', () => {
    test('undo goes back a move, turns its card down again, and counts as one', async ({ page }) => {
        await start(page, 1);
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        const before = await page.evaluate(() => {
            const way = findWay(at);
            while (way[0][0] === STOCK || at.down[way[0][0]] === 0 || at.cols[way[0][0]].length - at.down[way[0][0]] !== way[0][2]) makeMoves([way.shift()]);
            const position = at;
            makeMoves([way.shift()]);
            return { position, moves: game.moves };
        });
        await page.locator('#btn-undo').click();
        expect(await page.evaluate(() => at)).toEqual(before.position);
        await expect(page.locator('#moves')).toHaveText(String(before.moves + 1));
    });

    test('a sweep of cards home is undone at one stroke', async ({ page }) => {
        await start(page, 1);
        await page.evaluate(() => {
            const way = findWay(at);
            while (!(autoMove(at) && autoMove(play(at, autoMove(at))) && !isOpen(at))) makeMoves([way.shift()]);
        });
        const before = await board(page);
        const moves = Number(await page.locator('#moves').textContent());
        await page.locator('#btn-auto').click();
        expect(Number(await page.locator('#moves').textContent()) - moves).toBeGreaterThan(1); // each card counts
        await page.locator('#btn-undo').click();
        expect(await board(page)).toEqual(before);
    });

    test('restart lays the same cards, and undo brings the game back', async ({ page }) => {
        await start(page, 2);
        const first = await board(page);
        await page.evaluate(() => { turnStock(); turnStock(); });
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
        await expect(status(page)).toContainText(/^(Move|Turn) the /);
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => game.hints)).toBe(1);
        const result = await page.evaluate(() => {
            let n = 0;
            for (; state === 'playing' && n < 400; n++) {
                giveHint();
                makeMoves([advice.move]);
            }
            return { state, n, hints: game.hints };
        });
        expect(result.state).toBe('won');
        expect(result.hints).toBeLessThan(result.n); // turning the stock to a card is all one hint
    });

    test('a hint to turn the stock names the card, and is charged once until it comes up', async ({ page }) => {
        await start(page, 1);
        // On to a place where the way to win turns the stock at least three times.
        await page.evaluate(() => {
            const all = findWay(at);
            const from = all.findIndex((_, i) => all.slice(i, i + 3).every(([place]) => place === STOCK));
            for (const move of all.slice(0, from)) makeMoves([move]);
            way = all.slice(from);
        });
        await page.locator('#btn-hint').click();
        await expect(status(page)).toHaveText(/^Turn the stock until the .+ comes up\.$/);
        const named = (await status(page).textContent()).match(/until (.+) comes/)[1];
        for (let i = 0; i < 30 && /^Turn/.test(await status(page).textContent()); i++) await page.keyboard.press('d');
        await expect(status(page)).toContainText(`Move ${named}`);
        await expect(page.locator('.hinted')).toHaveCount(2);
        expect(await page.evaluate(() => game.hints)).toBe(1);
        await page.locator('#btn-undo').click();
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => game.hints)).toBe(2);
    });

    test('a hint owns up when there is no way left, and the status does too', async ({ page }) => {
        await lay(page, ['AS / KS', 'AH / KH', 'AD / KD', 'AC / KC', 'TS', 'TH', 'TD'], { stock: '8S 8C' });
        await expect(status(page)).toHaveText('This game can no longer be won. Undo, or restart the deal.');
        await page.locator('#btn-hint').click();
        await expect(status(page)).toContainText('There is no way to win from here');
        await expect(page.locator('.hinted')).toHaveCount(0);
    });
});

test.describe('the board', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [1024, 768], [390, 664], [320, 568], [750, 342], [568, 320]]) {
        test(`fits ${width} by ${height} with the longest column there can be`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await lay(page, ['KD', '', '', '', '', '', '5C 6D 8C 9D TC JD / KH QS JH TS 9H 8S 7H 6S 5H 4S 3H 2S AH'], { stock: '2D', waste: '3D' });
            await settled(page);
            const m = await page.evaluate(() => {
                const box = (el) => el.getBoundingClientRect();
                const all = [...document.querySelectorAll('#board button, .tools button, .hud strong')].map(box);
                const [upper, lower] = [box(cards[(3 - 1) * 4]), box(cards[(2 - 1) * 4])]; // the 3 and 2 of spades
                return {
                    left: Math.min(...all.map((b) => b.left)), right: Math.max(...all.map((b) => b.right)), bottom: Math.max(...all.map((b) => b.bottom)),
                    boardBottom: Math.max(...cards.map((c) => box(c).bottom)), foot: box(document.querySelector('#stage')).bottom,
                    width: innerWidth, height: innerHeight, scroll: document.documentElement.scrollHeight, card: box(cards[50]).width, upper, lower,
                };
            });
            expect(m.left).toBeGreaterThanOrEqual(0);
            expect(m.right).toBeLessThanOrEqual(m.width);
            expect(m.bottom).toBeLessThanOrEqual(m.height);
            expect(m.boardBottom).toBeLessThanOrEqual(m.foot + 1);
            expect(m.scroll).toBeLessThanOrEqual(m.height);
            expect(m.card).toBeGreaterThan(38);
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

test('a deal can be won by clicking', async ({ page }) => {
    test.setTimeout(30000);
    await start(page, 1);
    const last = 16;
    await finish(page, last);
    for (let i = 0; i < last; i++) {
        await settled(page);
        const [from, to] = await page.evaluate(() => {
            window.plan = window.plan || findWay(at);
            const [f, t, count] = plan.shift();
            const index = (b) => [...board.children].indexOf(b);
            return f === STOCK ? [index(topAt(STOCK)), null] : [index(cards[lifted(at, f, count)[0]]), index(topAt(t))];
        });
        await page.locator('#board > button').nth(from).click(CORNER);
        if (to !== null) await page.locator('#board > button').nth(to).click();
        if (await page.evaluate(() => state) === 'won') break;
    }
    await expect(page.locator('#overlay-title')).toHaveText('You win!');
});
