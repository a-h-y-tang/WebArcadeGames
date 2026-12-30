// The page on a computer.
const { test, expect } = require('@playwright/test');
const { KEYS, CLASSIC, open, begin, guess, miss, goOn, five, state } = require('./helpers');

test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('menu', () => {
    test('shows the name, how to play, and the high scores', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await expect(page).toHaveTitle('Hard Questions');
        await expect(page.locator('body')).not.toContainText(/mastermind/i);
        await expect(page.locator('#signs')).toContainText('right place');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toContainText('Player 1');
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-scores')).toBeVisible();
    });

    test('says so when there are no scores', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('any question can be chosen', async ({ page }) => {
        await open(page);
        for (let i = 0; i < 3; i++) await page.locator('#btn-forward').click();
        await expect(page.locator('#pick-rule')).toContainText('10 guesses');
        await page.locator('#btn-start').click();
        await expect(page.locator('#question')).toHaveText('4/12');
        await expect(page.locator('#palette button')).toHaveCount(6);
        await expect(page.locator('.row')).toHaveCount(10);
        await expect(page.locator('.row').first().locator('.place')).toHaveCount(4);
    });

    test('the choice stops at the first and the twelfth', async ({ page }) => {
        await open(page);
        await expect(page.locator('#btn-back')).toHaveAttribute('aria-disabled', 'true');
        for (let i = 0; i < 14; i++) await page.locator('#btn-forward').dispatchEvent('click');
        await expect(page.locator('#pick-name')).toContainText('12.');
        await expect(page.locator('#btn-forward')).toHaveAttribute('aria-disabled', 'true');
    });

    test('Enter starts, and is not taken for a move', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Enter');
        await expect(page.locator('#overlay')).toBeHidden();
        expect((await state(page)).row).toEqual([null, null, null]);
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('number keys lay stones, Backspace takes one, Delete clears, Enter asks', async ({ page }) => {
        await page.keyboard.press('1');
        await page.keyboard.press('4');
        await page.keyboard.press('Backspace');
        expect((await state(page)).row).toEqual([0, null, null, null]);
        await page.keyboard.press('Delete');
        expect((await state(page)).row).toEqual([null, null, null, null]);
        await guess(page, [0, 1, 3, 2]);
        await expect(page.locator('.row').first()).toHaveAttribute('aria-label', /2 in place, 2 elsewhere/);
        await expect(page.locator('.row').first().locator('.mark.in')).toHaveCount(2);
        await expect(page.locator('.row').first().locator('.mark.else')).toHaveCount(2);
        await expect(page.locator('#left')).toHaveText('9');
    });

    test('arrows choose a place', async ({ page }) => {
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('6');
        expect((await state(page)).row).toEqual([null, null, null, 5]);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('2');
        expect((await state(page)).row).toEqual([null, 1, null, 5]);
    });

    test('the mouse can do it all', async ({ page }) => {
        const stones = page.locator('#palette button');
        for (const s of [0, 1, 2, 5]) await stones.nth(s).click();
        await page.locator('.row.now .place').nth(3).click();
        await stones.nth(3).click();
        await page.locator('#btn-ask').click();
        await expect(page.locator('#told')).toBeVisible();
        await expect(page.locator('#told-title')).toContainText('Found');
    });

    test('Enter after a click still asks', async ({ page }) => {
        for (const s of [5, 5, 5, 5]) await page.locator('#palette button').nth(s).click();
        await page.keyboard.press('Enter');
        expect((await state(page)).guesses).toHaveLength(1);
    });

    test('an unfinished or repeated row is explained', async ({ page }) => {
        await page.keyboard.press('Enter');
        await expect(page.locator('#message')).toContainText('Fill all 4 places');
        await guess(page, [5, 5, 5, 5]);
        await guess(page, [5, 5, 5, 5]);
        await expect(page.locator('#message')).toContainText('already');
        await expect(page.locator('#left')).toHaveText('9');
        await page.keyboard.press('Backspace');
        await expect(page.locator('#message')).toHaveText('');
    });

    test('shortcuts of the browser are left alone', async ({ page }) => {
        await page.keyboard.press('Control+1');
        await page.keyboard.press('Alt+2');
        expect((await state(page)).row).toEqual([null, null, null, null]);
    });

    test('a hint opens one place of the hidden row', async ({ page }) => {
        await expect(page.locator('#hidden .stone')).toHaveCount(0);
        await page.keyboard.press('h');
        await expect(page.locator('#hidden .stone')).toHaveCount(1);
        await expect(page.locator('#btn-hint')).toBeDisabled();
    });

    test('finding the row shows it with a verse, and leads to the next question', async ({ page }) => {
        await guess(page, [0, 1, 2, 3]);
        await expect(page.locator('#hidden .stone')).toHaveCount(4);
        await expect(page.locator('#told-verse')).toContainText('1 Kings 10');
        await expect(page.locator('#told-points')).toContainText('+850');
        await goOn(page);
        await expect(page.locator('#question')).toHaveText('5/12');
        await expect(page.locator('#told')).toBeHidden();
    });

    test('a hurried second press does not skip the verse', async ({ page }) => {
        await guess(page, [0, 1, 2, 3]);
        await page.keyboard.press('Enter');
        await expect(page.locator('#told')).toBeVisible();
        await expect(page.locator('#btn-next')).toBeEnabled();
        await page.keyboard.press('Enter');
        await expect(page.locator('#told')).toBeHidden();
    });

    test('a miss shows the row and takes a chance', async ({ page }) => {
        await miss(page);
        await expect(page.locator('#told-title')).toContainText('Not found');
        await expect(page.locator('#hidden .stone')).toHaveCount(4);
        await expect(page.locator('#chances .lit')).toHaveCount(2);
        await goOn(page);
        await expect(page.locator('#question')).toHaveText('4/12');
    });

    test('each stone has a shape as well as a colour', async ({ page }) => {
        const shapes = await page.evaluate(() => STONES.map((s) => s.points.join()));
        expect(new Set(shapes).size).toBe(8);
    });
});

test.describe('the end and the top five', () => {
    async function lose(page) {
        for (let i = 0; i < 3; i++) { await miss(page); await goOn(page); }
    }

    test('a top five score is saved with a name, and the name is remembered', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page, [0, 1, 2, 3, 4], 11);
        await guess(page, [0, 1, 2, 3, 4]);
        await expect(page.locator('#told-points')).toContainText('+1650');
        await goOn(page);
        await expect(page.locator('#overlay-title')).toContainText('no hard question');
        await expect(page.locator('#overlay-score')).toHaveText('3150 points');
        await page.keyboard.type('Ruth 1');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth 1');
        await expect(page.locator('#scores tbody tr').nth(2)).toHaveClass('mine');
        await expect(page.locator('#name-form')).toBeHidden();
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Ruth 1');
        await expect(page.locator('#scores')).not.toContainText('Player 5');
        expect(await page.evaluate((k) => localStorage.getItem(k), KEYS.name)).toBe('Ruth 1');
    });

    test('no name is asked for a score below the five, or for none', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await guess(page, [0, 1, 2, 3]);
        await goOn(page);
        await lose(page);
        await expect(page.locator('#overlay-score')).toHaveText('850 points');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores')).toBeVisible();
    });

    test('leaving without saving keeps the score once, as Friend', async ({ page }) => {
        await open(page);
        await begin(page);
        await guess(page, [0, 1, 2, 3]);
        await goOn(page);
        await lose(page);
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        const list = await page.evaluate(() => loadScores());
        expect(list).toEqual([{ name: 'Friend', score: 850, question: 5 }]);
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 5, question: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody')).toContainText('<b>x</b>');
    });
});

test.describe('coming back', () => {
    test('a reload keeps the game, row and all', async ({ page }) => {
        await open(page);
        await begin(page);
        await guess(page, [5, 4, 3, 2]);
        await page.keyboard.press('h');
        await page.keyboard.press('3');
        const before = await state(page);
        await page.reload();
        await page.locator('#btn-continue').click();
        expect(await state(page)).toEqual(before);
        await expect(page.locator('#left')).toHaveText('9');
        await expect(page.locator('#hidden .stone')).toHaveCount(1);
    });

    test('a reload at the verse and at the name box loses nothing', async ({ page }) => {
        await open(page);
        await begin(page, [0, 1, 2, 3, 4], 11);
        await guess(page, [0, 1, 2, 3, 4]);
        for (let i = 0; i < 2; i++) {
            await page.reload();
            await expect(page.locator('#name-form')).toBeVisible();
            await expect(page.locator('#overlay-score')).toHaveText('3150 points');
        }
    });

    for (const [name, leave] of Object.entries({
        'the menu button': (page) => page.locator('#btn-menu').click(),
        Esc: (page) => page.keyboard.press('Escape'),
    })) {
        test(`${name} after the last question leads to the score, which is not lost`, async ({ page }) => {
            await open(page);
            await begin(page, [0, 1, 2, 3, 4], 11);
            await guess(page, [0, 1, 2, 3, 4]);
            await leave(page);
            await expect(page.locator('#name-form')).toBeVisible();
            await page.locator('#btn-home').click();
            await expect(page.locator('#btn-continue')).toBeHidden();
            expect(await page.evaluate(() => loadScores()[0].score)).toBe(3150);
        });
    }

    test('a new game over one in hand is asked for twice', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('Escape');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay-sub')).toContainText('ends the game in hand');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
    });

    for (const [name, change] of Object.entries({
        'too long a row': { code: [0, 1, 2, 3, 4] },
        'an unknown stone': { code: [0, 1, 2, 9] },
        'no such question': { question: 12 },
        'a phase that does not fit': { phase: 'told' },
        'no chances': { chances: 0 },
        'guesses after the answer': { guesses: [[0, 1, 2, 3], [5, 5, 5, 5]] },
        'a score that is not a number': { score: 'x' },
    })) {
        test(`a save with ${name} is ignored`, async ({ page }) => {
            const good = { phase: 'ask', question: CLASSIC, code: [0, 1, 2, 3], guesses: [], row: [null, null, null, null], at: 0, hint: null, chances: 3, score: 0, gained: null };
            await open(page, { [KEYS.save]: { ...good, ...change } });
            await expect(page.locator('#btn-start')).toBeVisible();
            await expect(page.locator('#btn-continue')).toBeHidden();
        });
    }

    test('the game works with storage blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page).catch(() => {});
        page.gameErrors.length = 0; // the helper's own write to storage fails too
        await begin(page);
        await guess(page, [0, 1, 2, 3]);
        await expect(page.locator('#told')).toBeVisible();
        expect(await page.evaluate(() => { addScore('Ruth', 10, 1); return loadScores().length; })).toBe(1);
    });
});

test.describe('every screen', () => {
    for (const [width, height] of [[320, 568], [360, 640], [390, 664], [750, 342], [667, 375], [768, 1024], [1280, 600], [1920, 1080]]) {
        test(`fits ${width}×${height} without scrolling`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            for (const [code, question] of [[[0, 1, 2, 3], CLASSIC], [[0, 1, 2, 3, 4], 11]]) {
                await begin(page, code, question);
                const fits = () => page.evaluate(() => {
                    const boxes = [...document.querySelectorAll('#game button, #game .row, #hidden, .hud > *')]
                        .filter((el) => el.offsetParent).map((el) => el.getBoundingClientRect());
                    const doc = document.documentElement;
                    return {
                        scroll: doc.scrollHeight <= innerHeight && doc.scrollWidth <= innerWidth,
                        inside: boxes.every((b) => b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5),
                        told: document.querySelector('#told').scrollHeight <= document.querySelector('#told').clientHeight + 1,
                    };
                });
                expect(await fits()).toEqual({ scroll: true, inside: true, told: true });
                await miss(page);
                expect(await fits()).toEqual({ scroll: true, inside: true, told: true });
            }
        });
    }

    test('every verse fits its panel on the smallest phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await open(page);
        const over = await page.evaluate(() => QUESTIONS.map((q, i) => {
            startGame(i);
            while (game.phase === 'ask') { game.row = [...game.code]; press('Enter'); }
            const told = document.querySelector('#told');
            return told.scrollHeight - told.clientHeight;
        }));
        expect(Math.max(...over)).toBeLessThanOrEqual(1);
    });
});
