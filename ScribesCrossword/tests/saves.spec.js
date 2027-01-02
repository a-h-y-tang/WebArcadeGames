// The journey, the high scores, and what is saved.
const { test, expect } = require('@playwright/test');
const { open, start, solve, entryList, read, notThe, setHidden } = require('./helpers');

const SCORES = 'scribes-crossword-scores';
const JOURNEY = 'scribes-crossword-journey';
const NAME = 'scribes-crossword-name';
const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `Scribe ${i + 1}`, score, scroll: 3 }));
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
const names = async (page) => (await page.evaluate(() => loadScores())).map((s) => s.name);

/** Everything about the scroll in hand that a save should bring back. */
const scrollState = (page) => page.evaluate(() => ({
    scroll, score, letters, mistakes, entries: puzzle.entries, fixed: [...fixed].sort(), seen: [...seen].sort(),
}));

test.describe("Scribe's Crossword journey", () => {
    test.beforeEach(({ page }) => open(page));

    test('a clean scroll pays 20 for each letter, and leads to the next', async ({ page }) => {
        await start(page);
        const count = await page.evaluate(() => letterCells().length);
        await solve(page);
        await expect(page.locator('#overlay-title')).toHaveText('Two Tables of Stone is finished');
        await expect(page.locator('#overlay-score')).toHaveText(`${count * 20} points`);
        await expect(page.locator('#overlay-sub')).toContainText('Exodus 31:18');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText(String(count * 20));
        await expect(page.locator('#words')).toHaveText('0/9');
    });

    test('mistakes found by Check cost care, and revealed letters pay nothing', async ({ page }) => {
        await start(page);
        const paid = await page.evaluate(() => {
            const count = letterCells().length;
            revealLetter();
            writeLetter(puzzle.grid[selection.r][selection.c] === 'Q' ? 'X' : 'Q');
            check();
            return (count - 1) * 20 - 10;
        });
        await solve(page);
        await expect(page.locator('#overlay-score')).toHaveText(`${paid} points`);
    });

    test('a scroll made of nothing but reveals pays nothing, and never less', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            mistakes = 50;
            for (const { r, c } of letterCells()) { select(r, c); revealLetter(); }
        });
        expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 0]);
    });

    test('words do not come back while there are others', async ({ page }) => {
        await start(page);
        const all = [];
        for (let i = 0; i < 6; i++) {
            all.push(...(await entryList(page)).map((e) => e.answer));
            await solve(page);
            await page.evaluate(() => nextScroll());
        }
        expect(all.length - new Set(all).size).toBeLessThanOrEqual(3);
    });

    test('the last scroll ends the journey', async ({ page }) => {
        await start(page, 12);
        await solve(page);
        await expect(page.locator('#overlay-title')).toHaveText('The last scroll is finished');
        await page.locator('#name-input').fill('Priscilla');
        await page.locator('#name-form button').click(); // once the card has come up
        await expect(page.locator('#scores .mine')).toContainText('Priscilla');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('#score')).toHaveText('0');
    });

    test('a journey can be ended for its score, if asked twice once letters are down', async ({ page }) => {
        await start(page);
        await solve(page);
        await page.locator('#btn-start').click();
        await page.keyboard.type('Q');
        await page.keyboard.press('Escape');
        await page.locator('#btn-end').click();
        await expect(page.locator('#btn-end')).toHaveText('Press again to drop this scroll');
        await page.locator('#btn-end').click();
        await expect(page.locator('#overlay-title')).toHaveText('Journey’s end');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('the most each scroll has paid is on the menu', async ({ page }) => {
        await expect(page.locator('#pick-best')).toHaveText('not finished yet');
        await start(page);
        await solve(page);
        const paid = await page.evaluate(() => earned.total);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-best')).toHaveText(`best ${paid}`);
        await expect(page.locator('#btn-start')).toHaveText('Continue');
    });
});

test.describe("Scribe's Crossword high scores", () => {
    test('an empty list says so', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Scribe’s Crossword');
    });

    test('a score in the top five is signed, placed, and there on the next visit', async ({ page }) => {
        await open(page, { [SCORES]: five });
        await start(page, 2);
        await page.evaluate(() => { score = 750; endJourney(); });
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type(' Ezra  the scribe of old');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores .mine')).toHaveText('3Ezra the s7502');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr').nth(2)).toContainText('Ezra the s');
        expect(await names(page)).not.toContain('Scribe 5');
    });

    test('a lower score, or none, is not asked for a name', async ({ page }) => {
        await open(page, { [SCORES]: five });
        for (const points of [500, 0]) {
            await start(page);
            await page.evaluate((p) => { score = p; endJourney(); }, points);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        }
    });

    test('a name is shown as written, never run', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 10; endJourney(); });
        await page.locator('#name-input').fill('<b>x</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
    });

    test('a score nobody signs is kept under the last name, once', async ({ page }) => {
        await open(page, { [NAME]: 'Lydia' });
        await start(page);
        await page.evaluate(() => { score = 300; endJourney(); });
        await expect(page.locator('#name-input')).toHaveValue('Lydia');
        await setHidden(page, true);
        expect(await names(page)).toEqual(['Lydia']);
        await setHidden(page, false);
        await page.locator('#name-input').fill('Eunice');
        await page.keyboard.press('Enter');
        expect(await names(page)).toEqual(['Eunice']);
    });

    test('a journey left for a new one keeps its score', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 440; goHome(); });
        await page.locator('#btn-new').click();
        await expect(page.locator('#btn-new')).toHaveText('Press again to drop this journey');
        await page.locator('#btn-new').click();
        await expect(page.locator('#score')).toHaveText('0');
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 440, scroll: 1 }]);
    });

    test('a spoiled list is mended', async ({ page }) => {
        await open(page, { [SCORES]: [null, 7, { name: 'A', score: 'x', scroll: 1 }, { name: 'B', score: 5, scroll: 99 }, { name: '  ', score: 20, scroll: 1 }, { name: 'D', score: 30, scroll: 2, more: 1 }] });
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'D', score: 30, scroll: 2 }, { name: 'Friend', score: 20, scroll: 1 }]);
        await open(page, { [SCORES]: '{not json' });
        expect(await page.evaluate(() => loadScores())).toEqual([]);
    });
});

test.describe("Scribe's Crossword saves", () => {
    test('the scroll in hand comes back just as it was', async ({ page }) => {
        await open(page);
        await start(page, 5);
        const [e] = await entryList(page);
        await page.keyboard.press('?');
        await page.keyboard.type(notThe(e.answer[1]));
        await page.keyboard.press('Enter');
        const before = await scrollState(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await scrollState(page)).toEqual(before);
        expect((await read(page, e)).slice(0, 2)).toBe(e.answer[0] + notThe(e.answer[1]));
    });

    test('leaving between scrolls goes on from the next, which is not paid twice', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        const score = await page.evaluate(() => score);
        await page.reload();
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText(String(score));
    });

    test('a save that could not have happened is refused or mended', async ({ page }) => {
        await open(page);
        await start(page, 2);
        await page.keyboard.type('Q');
        const good = await saved(page, JOURNEY);
        const reopen = async (change) => {
            await page.evaluate(() => { underway = false; });
            await open(page, { [JOURNEY]: { ...good, ...change } });
            return page.evaluate(() => ({ underway, scroll, words: puzzle.entries.length, letters: letters.flat().join('') }));
        };
        expect(await reopen({})).toMatchObject({ underway: true, scroll: 2, letters: 'Q' });
        expect((await reopen({ scroll: 13 })).underway).toBe(false);
        expect((await reopen({ score: 1e9 })).underway).toBe(false);
        expect((await reopen({ score: -5 })).underway).toBe(false);
        // Words that do not make a scroll: another is built, with nothing on it.
        for (const words of [null, [], 'x', [['ARK', 'across', 0, 0]], good.words.slice(1), [['NOTAWORD', 'down', 0, 0], ...good.words.slice(1)], good.words.map(([w, d]) => [w, d, 99, -1])]) {
            expect(await reopen({ words }), JSON.stringify(words)).toMatchObject({ underway: true, scroll: 2, words: 9, letters: '' });
        }
        expect(await reopen({ letters: 5, fixed: 'x', seen: 9, mistakes: 'y' })).toMatchObject({ underway: true, letters: '' });
        expect(await reopen({ letters: '<'.repeat(81) })).toMatchObject({ letters: '' });
    });

    test('the game works where the browser refuses storage', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } }));
        await open(page);
        await page.locator('#btn-start').click();
        await solve(page);
        await page.evaluate(() => { endJourney(); });
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        expect(errors).toEqual([]);
    });

    test('a journey changed in another tab is taken up from there', async ({ page, context }) => {
        await open(page);
        await start(page);
        const other = await context.newPage();
        await open(other);
        await other.locator('#btn-start').click();
        await solve(other);
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
    });
});
