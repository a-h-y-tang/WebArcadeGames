// Tents of Abraham on a desktop: the menus, the scoring, the mouse and the keyboard.
const { test, expect } = require('@playwright/test');
const { open, start, lay, clear, card } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('starting', () => {
    test('opens on the menu', async ({ page }) => {
        await expect(page).toHaveTitle('Tents of Abraham');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('Hebrews 11:9');
        await expect(page.locator('#score')).toHaveText('0');
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('Enter starts a journey, and holding it down does no more', async ({ page }) => {
        for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        expect(await page.evaluate(() => [state, moves.length])).toEqual(['playing', 0]);
    });

    test('nothing can be played behind the menu', async ({ page }) => {
        expect(await page.evaluate(() => { turnCard(); giveHint(); return [moves.length, cost]; })).toEqual([0, 0]);
        await page.keyboard.press('d');
        expect(await page.evaluate(() => moves.length)).toBe(0);
    });
});

test.describe('playing with the mouse', () => {
    test('a card one below is taken and is then the card to match', async ({ page }) => {
        await lay(page, [4, 6, 9], 7, [5]);
        await expect(page.locator('#status')).toHaveText('Take a 6 or an 8.');
        await card(page, 1).click();
        await expect(card(page, 1)).toBeHidden();
        await expect(page.locator('#waste')).toHaveAccessibleName('Card to match: 6 of spades');
        await expect(page.locator('#score')).toHaveText('10');
        await expect(page.locator('#remaining')).toHaveText('2');
        await expect(page.locator('#run')).toHaveText('Run of 1');
        await expect(page.locator('#next-pay')).toHaveText('next pays 20');
    });

    test('a card that fits is marked, and one that does not says why', async ({ page }) => {
        await lay(page, [4, 1, 9], 13, [5]);
        await expect(page.locator('#status')).toHaveText('Take a Queen or an Ace.');
        await expect(card(page, 1)).toHaveClass(/fits/);
        await expect(card(page, 2)).not.toHaveClass(/fits/);
        await card(page, 2).click();
        await expect(page.locator('#status')).toHaveText('A 9 does not go on a King. Take a Queen or an Ace.');
        expect(await page.evaluate(() => moves.length)).toBe(0);
    });

    test('a covered card cannot be taken', async ({ page }) => {
        await lay(page, [8, 3, 9], 7);
        await expect(card(page, 0)).toBeDisabled();
        expect(await page.evaluate(() => { tapCard(0); return moves.length; })).toBe(0);
    });

    test('turning the pack ends the run', async ({ page }) => {
        await lay(page, [4, 6, 9], 7, [5, 2]);
        await card(page, 1).click();
        await page.locator('#stock').click();
        await expect(page.locator('#waste')).toHaveAccessibleName('Card to match: 5 of spades');
        await expect(page.locator('#live')).toHaveText('Turned up: 5 of spades');
        await expect(page.locator('#stock-count')).toHaveText('1 left');
        await expect(page.locator('#run')).toHaveText('No run yet');
        await expect(page.locator('#next-pay')).toHaveText('next pays 10');
    });

    test('a tent comes down with its peak', async ({ page }) => {
        await lay(page, [5, 1, 7, 6, 1, 1], 8, [], ['.#...#.', '#.#.#.#']);
        await page.evaluate(() => { makeMove(2); makeMove(3); });
        await expect(page.locator('.tent')).toHaveCount(2);
        await expect(page.locator('.tent.struck')).toHaveCount(0);
        await card(page, 0).click();
        await expect(page.locator('.tent.struck')).toHaveCount(1);
        await expect(page.locator('#score')).toHaveText('110');
    });

    test('it says when nothing more can be done, and undo goes on', async ({ page }) => {
        await lay(page, [4, 2, 9], 7, [5]);
        await page.locator('#stock').click();
        await expect(page.locator('#stock')).toBeDisabled();
        await expect(page.locator('#status')).toHaveText('Nothing fits, and the pack is finished. Undo, or restart the camp.');
        await page.locator('#btn-undo').click();
        await expect(page.locator('#stock')).toBeEnabled();
    });
});

test.describe('scoring', () => {
    test('a camp pays for its cards, tents, striking camp and the cards not turned', async ({ page }) => {
        await lay(page, [4, 5, 6], 7, [1, 1]);
        await page.evaluate(() => [2, 1, 0].forEach(makeMove));
        await expect(page.locator('#overlay-score')).toHaveText('250 points');
        await expect(page.locator('#overlay-detail')).toHaveText('60 for the cards, 50 for the tents, 100 for striking camp, 40 for cards not turned.');
    });

    test('undos, hints and restarts are taken off at once', async ({ page }) => {
        await lay(page, [4, 5, 6], 7, [1, 1]);
        await page.evaluate(() => { makeMove(2); makeMove(1); undo(); });
        await expect(page.locator('#score')).toHaveText('0'); // 10, less 10
        await page.evaluate(() => { giveHint(); makeMove(1); });
        await expect(page.locator('#score')).toHaveText('10'); // 30, less 20
        await page.evaluate(() => { makeMove(0); });
        await expect(page.locator('#overlay-score')).toHaveText('230 points');
        await expect(page.locator('#overlay-detail')).toContainText('less 20 for undos and hints.');
    });

    test('a struck camp always pays its 100, so the next one always opens', async ({ page }) => {
        await lay(page, [4, 5, 6], 7);
        await page.evaluate(() => { cost = 5000; [2, 1, 0].forEach(makeMove); });
        await expect(page.locator('#overlay-score')).toHaveText('100 points');
        expect(await page.evaluate(() => loadReached())).toBe(2);
    });

    test('no camp can pay more than the most a save may claim', async ({ page }) => {
        await start(page);
        await clear(page);
        expect(await page.evaluate(() => paid.total <= mostPaid(1) && loadTops()[0] === paid.total)).toBe(true);
    });

    test('the whole journey can be made, camp by camp, to the end', async ({ page }) => {
        test.setTimeout(30_000);
        await start(page);
        for (let n = 1; n <= 12; n++) {
            await expect(page.locator('#level')).toHaveText(`${n}/12`);
            await clear(page);
            if (n < 12) await page.locator('#btn-start').click();
        }
        await expect(page.locator('#overlay-title')).toHaveText('All twelve camps!');
        await page.locator('#name-input').fill('Sarah');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toContainText('Sarah');
        await expect(page.locator('#scores tbody tr.mine td').last()).toHaveText('12');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('#score')).toHaveText('0');
    });
});

test.describe('undo, restart and hint', () => {
    test('undo takes back one move at a time, with its run', async ({ page }) => {
        await lay(page, [4, 5, 6], 7);
        await card(page, 2).click();
        await card(page, 1).click();
        await page.locator('#btn-undo').click();
        await expect(card(page, 1)).toBeVisible();
        await expect(page.locator('#run')).toHaveText('Run of 1');
        await page.keyboard.press('Control+z');
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('u');
        expect(await page.evaluate(() => [cost, cardsLeft()])).toEqual([20, 3]);
    });

    test('a restart costs 50, or what the undos would if that is less', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { for (let i = 0; i < 7; i++) turnCard(); });
        await page.locator('#btn-restart').click();
        expect(await page.evaluate(() => [moves.length, at.dealt, cost])).toEqual([0, 0, 50]);
        await page.locator('#btn-restart').click({ force: true }); // it is aria-disabled
        await page.evaluate(() => { turnCard(); turnCard(); restartCamp(); });
        expect(await page.evaluate(() => cost)).toBe(70);
    });

    test('a hint points at the next move of a way through, and following hints gets there', async ({ page }) => {
        test.setTimeout(30_000);
        await start(page, 9);
        await page.locator('#btn-hint').click();
        await expect(page.locator('.card.hinted')).toHaveCount(1);
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => cost)).toBe(10); // the same hint is free
        await page.evaluate(() => {
            for (let i = 0; i < 200 && state === 'playing'; i++) { giveHint(); makeMove(advice.move); }
        });
        await expect(page.locator('#overlay-title')).toHaveText('Camp struck');
    });

    test('a hint says when there is no way left', async ({ page }) => {
        await lay(page, [4, 6, 9], 7, [1]);
        await page.locator('#btn-hint').click();
        await expect(page.locator('#status')).toContainText('no way through');
        await expect(page.locator('.card.hinted')).toHaveCount(0);
    });

    test('a hint that cannot see the way shows a card that fits, or else the pack, and says so', async ({ page }) => {
        await page.evaluate(() => { findWay = () => undefined; });
        await lay(page, [4, 9, 6], 7, [5]);
        await page.locator('#btn-hint').click();
        await expect(card(page, 2)).toHaveClass(/hinted/);
        await expect(page.locator('#status')).toContainText('hard to see');
        await lay(page, [4, 9, 3], 7, [5]);
        await page.locator('#btn-hint').click();
        await expect(page.locator('#stock')).toHaveClass(/hinted/);
        await expect(page.locator('#status')).toContainText('Turn the pack.');
    });

    test('a hint names its card, and is paid for once however it is asked for again', async ({ page }) => {
        await start(page, 3);
        await page.evaluate(() => { while (findWay(table, at)[0] === TURN) turnCard(); });
        await page.locator('#btn-hint').click();
        await expect(page.locator('#status')).toHaveText(await page.evaluate(() => `Take the ${cardName(table.spots[advice.move].id)}.`));
        await page.evaluate(() => { refused = 0; advice = null; giveHint(); goHome(); resumeJourney(); });
        await page.reload();
        await page.locator('#btn-start').click();
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => cost)).toBe(10);
        await page.evaluate(() => { makeMove(advice.move); giveHint(); });
        expect(await page.evaluate(() => cost)).toBe(20);
    });

    test('holding Ctrl+Z takes back one move', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { turnCard(); turnCard(); turnCard(); });
        await page.keyboard.down('Control');
        for (let i = 0; i < 3; i++) await page.keyboard.down('z');
        await page.keyboard.up('Control');
        expect(await page.evaluate(() => [moves.length, cost])).toEqual([2, 10]);
    });

    test('Ctrl+R and Ctrl+D are left to the browser', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => ['r', 'd'].map((key) => {
            const e = new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true });
            document.dispatchEvent(e);
            return [e.defaultPrevented, moves.length];
        }))).toEqual([[false, 0], [false, 0]]);
    });
});

test.describe('keyboard', () => {
    test('arrows go from card to card, Space takes one, and the focus stays on the board', async ({ page }) => {
        await lay(page, [4, 6, 9], 7, [5]);
        await page.locator('#stock').focus();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        const seen = new Set();
        for (let i = 0; i < 3; i++) {
            seen.add(await page.evaluate(() => document.activeElement.getAttribute('aria-label')));
            await page.keyboard.press('ArrowRight');
        }
        expect([...seen].sort()).toEqual(['6 of spades, fits', '9 of spades', 'Turn a card, 1 left']);
        await card(page, 1).focus();
        await page.keyboard.press('Space');
        await expect(page.locator('#remaining')).toHaveText('2');
        expect(await page.evaluate(() => document.activeElement.classList.contains('card'))).toBe(true);
    });

    test('D turns, H hints, R restarts and Escape opens the menu', async ({ page }) => {
        await start(page);
        await page.keyboard.press('d');
        expect(await page.evaluate(() => at.dealt)).toBe(1);
        await page.keyboard.press('h');
        await expect(page.locator('.card.hinted')).toHaveCount(1);
        await page.keyboard.press('r');
        expect(await page.evaluate(() => at.dealt)).toBe(0);
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay-title')).toHaveText('Tents of Abraham');
        await expect(page.locator('#btn-start')).toHaveText('Continue');
    });
});

test.describe('menus and scores', () => {
    test('a journey ended early is signed, and is on the menu’s list with the last name offered again', async ({ page }) => {
        await start(page);
        await clear(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#overlay-title')).toHaveText('Journey’s end');
        await page.locator('#name-input').fill('Isaac');
        await page.locator('#name-form button').click();
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores tbody tr')).toContainText('Isaac');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toContainText('Isaac');
        await page.locator('#btn-home').click();
        await start(page);
        await clear(page);
        await page.evaluate(() => endJourney());
        await expect(page.locator('#name-input')).toHaveValue('Isaac');
    });

    test('a score that nobody signs is still kept, once', async ({ page }) => {
        await start(page);
        await clear(page);
        await page.evaluate(() => { nextCamp(); endJourney(); });
        await page.reload();
        expect(await page.evaluate(() => loadScores().map((s) => s.name))).toEqual(['Friend']);
    });

    test('a top five score is kept at once, and signing it only changes the name', async ({ page }) => {
        await start(page);
        await clear(page);
        await page.evaluate(() => { nextCamp(); endJourney(); });
        const names = () => page.evaluate(() => loadScores().map((s) => s.name));
        expect(await names()).toEqual(['Friend']);
        await page.locator('#name-input').fill('Isaac');
        await page.locator('#name-form button').click();
        expect(await names()).toEqual(['Isaac']);
    });

    test('a journey ended in another tab is not brought back by this one', async ({ page, context }) => {
        for (const between of [true, false]) { // between camps, and in the middle of one
            await start(page);
            await clear(page, between ? 0 : 2);
            const other = await context.newPage();
            await open(other);
            await other.locator('#btn-end').click();
            await expect(page.locator('#overlay-title')).toHaveText('Tents of Abraham');
            await expect(page.locator('#btn-start')).toHaveText('Start Journey');
            expect(await page.evaluate(() => [state, underway, load(JOURNEY_KEY)])).toEqual(['menu', false, null]);
            await other.close();
        }
    });

    test('a new journey keeps the score of the one it replaces', async ({ page }) => {
        await start(page);
        await clear(page);
        const points = await page.evaluate(() => score());
        await page.locator('#btn-home').click();
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => [loadScores()[0].score, score()])).toEqual([points, 0]);
    });

    test('a score below the top five is not asked for a name', async ({ page }) => {
        const five = [9500, 9400, 9300, 9200, 9100].map((score, i) => ({ name: `P${i}`, score, camp: 2 }));
        await open(page, { 'tripeaks-scores': five });
        await start(page);
        await clear(page);
        await page.evaluate(() => { nextCamp(); endJourney(); });
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('any camp reached can be chosen', async ({ page }) => {
        await open(page, { 'tripeaks-tops': [300, 300] });
        await expect(page.locator('#pick-name')).toHaveText('1. Ur of the Chaldees');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // it is aria-disabled
        await expect(page.locator('#pick-name')).toHaveText('3. Sichem');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('3/12');
    });

    test('typing a name does not play the game', async ({ page }) => {
        await start(page);
        await clear(page);
        await page.evaluate(() => { nextCamp(); endJourney(); });
        await page.locator('#name-input').pressSequentially('Dinah R');
        await expect(page.locator('#name-input')).toHaveValue('Dinah R');
    });
});

test('every camp fits the window, with no card over the pack', async ({ page }) => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [900, 480]]) {
        await page.setViewportSize({ width, height });
        for (let n = 1; n <= 12; n++) {
            await start(page, n);
            const where = `${width}×${height} camp ${n}`;
            const m = await page.evaluate(() => {
                const box = (el) => el.getBoundingClientRect();
                const cards = [...document.querySelectorAll('#board .card')].map(box);
                return {
                    left: Math.min(...cards.map((b) => b.left)), right: Math.max(...cards.map((b) => b.right)),
                    top: Math.min(...cards.map((b) => b.top)), bottom: Math.max(...cards.map((b) => b.bottom)),
                    foot: box(document.querySelector('.foot')), stage: box(document.getElementById('stage')),
                    tents: Math.max(...tentCards.map((b) => box(b).bottom)), pack: box(stock).top,
                };
            });
            expect(m.left >= m.stage.left - 1 && m.right <= m.stage.right + 1, `${where} across`).toBe(true);
            expect(m.top >= m.stage.top - 1 && m.bottom <= m.stage.bottom + 1, `${where} down`).toBe(true);
            expect(m.tents, `${where} pack`).toBeLessThanOrEqual(m.pack);
            expect(m.foot.bottom, `${where} tools`).toBeLessThanOrEqual(height + 1);
        }
    }
});
