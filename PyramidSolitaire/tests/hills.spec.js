// Unto the Hills on a desktop: the menus, the scoring, the mouse and the keyboard.
const { test, expect } = require('@playwright/test');
const { open, start, lay, climb, card } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('starting', () => {
    test('opens on the menu', async ({ page }) => {
        await expect(page).toHaveTitle('Unto the Hills');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('Psalm 121:1');
        await expect(page.locator('#score')).toHaveText('0');
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('Enter starts a journey, and holding it down does no more', async ({ page }) => {
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        expect(await page.evaluate(() => [state, moves.length])).toEqual(['playing', 0]);
    });

    test('nothing can be played behind the menu', async ({ page }) => {
        expect(await page.evaluate(() => { turnCard(); giveHint(); return [moves.length, slips]; })).toEqual([0, 0]);
        await page.keyboard.press('d');
        expect(await page.evaluate(() => moves.length)).toBe(0);
    });
});

test.describe('playing with the mouse', () => {
    test('two cards that make 13 are taken, for 10 each', async ({ page }) => {
        await lay(page, [1, 2, 3, 6, 7, 9]);
        await card(page, 3).click();
        await expect(card(page, 3)).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#status')).toHaveText('The 6 needs a 7.');
        await card(page, 4).click();
        await expect(card(page, 3)).toBeHidden();
        await expect(card(page, 4)).toBeHidden();
        await expect(page.locator('#score')).toHaveText('20');
        await expect(page.locator('#remaining')).toHaveText('4');
    });

    test('a King goes at one click', async ({ page }) => {
        await lay(page, [1, 13, 7]);
        await card(page, 1).click();
        await expect(card(page, 1)).toBeHidden();
        await expect(page.locator('#score')).toHaveText('10');
    });

    test('a second card that does not fit is picked up instead, and a third click puts it down', async ({ page }) => {
        await lay(page, [1, 12, 8]);
        await card(page, 1).click();
        await expect(page.locator('#status')).toHaveText('The Queen (12) needs an Ace (1).');
        await card(page, 2).click();
        await expect(card(page, 1)).toHaveAttribute('aria-pressed', 'false');
        await expect(card(page, 2)).toHaveAttribute('aria-pressed', 'true');
        await card(page, 2).click();
        expect(await page.evaluate(() => [selected, moves.length])).toEqual([null, 0]);
    });

    test('a covered card cannot be picked up', async ({ page }) => {
        await lay(page, [13, 6, 9]);
        await expect(card(page, 0)).toBeDisabled();
        await page.evaluate(() => tapCard(0));
        expect(await page.evaluate(() => [selected, cardsLeft()])).toEqual([null, 3]);
    });

    test('a turned card pairs with one on the hill', async ({ page }) => {
        await lay(page, [1, 9, 9], [4, 5]);
        await expect(page.locator('#waste')).toBeDisabled();
        await page.locator('#stock').click();
        await expect(page.locator('#waste')).toHaveAccessibleName('4 of spades');
        await expect(page.locator('#live')).toHaveText('Turned up: 4 of spades');
        await expect(page.locator('#stock-count')).toHaveText('1 left');
        await card(page, 1).click();
        await page.locator('#waste').click();
        await expect(page.locator('#score')).toHaveText('10');
        await expect(page.locator('#waste')).toBeDisabled();
    });

    test('a turned card that was picked up is put down when another covers it', async ({ page }) => {
        await lay(page, [1, 9, 9], [4, 5]);
        await page.locator('#stock').click();
        await page.locator('#waste').click();
        await page.locator('#stock').click();
        await card(page, 1).click(); // would once have taken the buried 4
        expect(await page.evaluate(() => [cardsLeft(), countBits(at.pack)])).toEqual([3, 2]);
    });

    test('a hill card stays picked up while the pack is turned', async ({ page }) => {
        await lay(page, [1, 9, 9], [5, 4]);
        await card(page, 1).click();
        await page.locator('#stock').click();
        await page.locator('#stock').click();
        await page.locator('#waste').click();
        await expect(page.locator('#remaining')).toHaveText('2');
    });

    test('the pack says how often it can still be gone through', async ({ page }) => {
        await lay(page, [1, 9, 9], [5], 2);
        await expect(page.locator('#stock-turn')).toHaveText('Time 1 of 2');
        await page.locator('#stock').click();
        await expect(page.locator('#stock')).toHaveAccessibleName('Go through the pack again');
        await page.locator('#stock').click();
        await expect(page.locator('#stock-turn')).toHaveText('Time 2 of 2');
        await page.locator('#stock').click();
        await expect(page.locator('#stock')).toBeDisabled();
        await expect(page.locator('#status')).toContainText('Nothing fits, and the pack is finished');
    });
});

test.describe('scoring', () => {
    test('a hill pays for its cards, the top, the pack not used and sure feet', async ({ page }) => {
        await lay(page, [13, 6, 7]);
        await page.evaluate(() => { makeMove([1, 2]); makeMove([0]); });
        await expect(page.locator('#overlay-score')).toHaveText('330 points');
        await expect(page.locator('#overlay-detail')).toHaveText('30 for the cards, 100 for the top, 100 for the pack not used, 100 for sure feet.');
    });

    test('undos and hints cost 10 each of the 100 for sure feet, and no more than that', async ({ page }) => {
        await lay(page, [13, 6, 7]);
        await page.evaluate(() => { makeMove([1, 2]); undo(); giveHint(); makeMove([1, 2]); makeMove([0]); });
        await expect(page.locator('#overlay-score')).toHaveText('310 points');
        await lay(page, [13, 6, 7]);
        await page.evaluate(() => { slips = 50; makeMove([1, 2]); makeMove([0]); });
        await expect(page.locator('#overlay-score')).toHaveText('230 points');
        await expect(page.locator('#overlay-detail')).not.toContainText('sure feet');
    });

    test('no hill can pay more than the most a save may claim', async ({ page }) => {
        await start(page);
        await climb(page);
        expect(await page.evaluate(() => paid.total <= mostPaid(1) && loadTops()[0] === paid.total)).toBe(true);
    });

    test('the button goes on to the next hill, with the score', async ({ page }) => {
        await start(page);
        await climb(page);
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 8:4');
        const points = await page.evaluate(() => score());
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        await expect(page.locator('#hill-name')).toHaveText('Moriah');
        await expect(page.locator('#score')).toHaveText(String(points));
        await expect(page.locator('#remaining')).toHaveText('18');
    });

    test('the whole journey can be made, hill by hill, to the end', async ({ page }) => {
        test.setTimeout(60_000);
        await start(page);
        for (let n = 1; n <= 12; n++) {
            await expect(page.locator('#level')).toHaveText(`${n}/12`);
            await climb(page);
            if (n < 12) await page.locator('#btn-start').click();
        }
        await expect(page.locator('#overlay-title')).toHaveText('All twelve hills!');
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toContainText('Ruth');
        await expect(page.locator('#scores tbody tr.mine td').last()).toHaveText('12');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('#score')).toHaveText('0');
    });
});

test.describe('undo, restart and hint', () => {
    test('undo takes back one move at a time, and the points with it', async ({ page }) => {
        await lay(page, [1, 13, 13]);
        await card(page, 1).click();
        await card(page, 2).click();
        await page.locator('#btn-undo').click();
        await expect(card(page, 2)).toBeVisible();
        await expect(page.locator('#score')).toHaveText('10');
        await page.keyboard.press('Control+z');
        await expect(page.locator('#score')).toHaveText('0');
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('u');
        expect(await page.evaluate(() => [slips, cardsLeft()])).toEqual([2, 3]);
    });

    test('restart costs as much as undoing every move', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { turnCard(); turnCard(); turnCard(); });
        await page.locator('#btn-restart').click();
        expect(await page.evaluate(() => [moves.length, at.dealt, slips])).toEqual([0, 0, 3]);
        await page.locator('#btn-restart').click({ force: true }); // it is aria-disabled
        expect(await page.evaluate(() => slips)).toBe(3);
    });

    test('a hint points at the next move of a way to the top, and following hints gets there', async ({ page }) => {
        test.setTimeout(30_000);
        await start(page, 9);
        await page.locator('#btn-hint').click();
        const shown = await page.evaluate(() => advice.move);
        await expect(page.locator('.card.hinted')).toHaveCount(shown.length || 1);
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => slips)).toBe(1); // the same hint is free
        await page.evaluate(() => {
            for (let i = 0; i < 200 && state === 'playing'; i++) { giveHint(); makeMove(advice.move); }
        });
        await expect(page.locator('#overlay-title')).toHaveText('The top of Carmel');
    });

    test('a hint says when there is no way left', async ({ page }) => {
        await lay(page, [6, 13, 1], [7, 11]);
        await page.locator('#btn-hint').click();
        await expect(page.locator('#status')).toContainText('no way to the top');
        await expect(page.locator('.card.hinted')).toHaveCount(0);
    });

    test('Ctrl+R is left to the browser', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => {
            turnCard();
            const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
            document.dispatchEvent(e);
            return [e.defaultPrevented, moves.length];
        })).toEqual([false, 1]);
    });
});

test.describe('keyboard', () => {
    test('arrows go from card to card and Space picks them up', async ({ page }) => {
        await lay(page, [1, 6, 7], [5]);
        await page.locator('#stock').focus();
        await page.keyboard.press('ArrowRight');
        await expect(card(page, 1)).toBeFocused();
        await page.keyboard.press('Space');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await expect(page.locator('#remaining')).toHaveText('1');
        await expect(card(page, 0)).toBeFocused(); // the card that had it is gone
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#stock')).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await expect(card(page, 0)).toBeFocused(); // round the end, past the empty place
    });

    test('D turns a card, and Escape opens the menu', async ({ page }) => {
        await start(page);
        await page.keyboard.press('d');
        await expect(page.locator('#waste')).toBeEnabled();
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeVisible();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, moves.length])).toEqual(['playing', 1]);
    });
});

test.describe('the menu', () => {
    test('a journey ended early asks for a name and keeps the score', async ({ page }) => {
        await start(page);
        await climb(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-input')).toBeFocused();
        await page.locator('#name-input').fill('Hannah');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Start Journey');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toContainText('Hannah');
        await expect(page.locator('#best')).not.toHaveText('0');
    });

    test('a score that misses the top five asks for no name', async ({ page }) => {
        await open(page, { 'pyramid-scores': [9, 8, 7, 6, 5].map((s) => ({ name: 'A', score: s * 1000, hill: 3 })) });
        await start(page);
        await climb(page);
        await page.evaluate(() => endJourney());
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('a score nobody signs is kept under the last name used, once', async ({ page }) => {
        await open(page, { 'pyramid-name': 'Boaz' });
        await start(page);
        await climb(page);
        await page.evaluate(() => { nextHill(); endJourney(); });
        await page.locator('#name-input').fill('');
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await page.evaluate(() => loadScores().map((s) => s.name))).toEqual(['Boaz']);
    });

    test('a journey left for a new one keeps its score', async ({ page }) => {
        await start(page);
        await climb(page);
        await page.locator('#btn-home').click();
        const points = await page.evaluate(() => score());
        await page.locator('#btn-new').click();
        await expect(page.locator('#score')).toHaveText('0');
        expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([points]);
    });

    test('a new journey can start from any hill reached', async ({ page }) => {
        await open(page, { 'pyramid-tops': [310, 320] });
        await expect(page.locator('#pick-best')).toHaveText('best climb 310');
        await expect(page.locator('#btn-prev')).toHaveAttribute('aria-disabled', 'true');
        for (let i = 0; i < 4; i++) await page.locator('#btn-next').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('3. Sinai');
        await expect(page.locator('#pick-best')).toHaveText('not yet climbed');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('3/12');
    });
});

test('the hill and tools fit any window without scrolling', async ({ page }) => {
    await start(page, 12);
    await page.locator('#stock').click();
    for (const [width, height] of [[1280, 720], [320, 480], [480, 320], [1024, 1366], [2560, 1300]]) {
        await page.setViewportSize({ width, height });
        const where = `${width}×${height}`;
        const out = await page.evaluate(() => [...document.querySelectorAll('.card, #pack-note, .tools button, #score, #status, #hill-name')]
            .filter((el) => {
                const b = el.getBoundingClientRect();
                return b.x < -0.5 || b.y < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5;
            }).map((el) => el.id || el.ariaLabel));
        expect(out, where).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), where).toBe(true);
        // The pack and its figures are clear of the hill.
        const over = await page.evaluate(() => {
            const range = document.createRange();
            range.selectNodeContents(document.getElementById('pack-note'));
            const boxes = [range, stock, waste].map((el) => el.getBoundingClientRect());
            return hillCards.filter((el) => {
                const b = el.getBoundingClientRect();
                return boxes.some((o) => b.x < o.right && o.x < b.right && b.y < o.bottom && o.y < b.bottom);
            }).length;
        });
        expect(over, where).toBe(0);
    }
});
