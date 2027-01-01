// The rules, and playing with a mouse and a keyboard. On the first puzzle, squares 0,
// 3, 6 and 9 are empty; 1 is a given 9, 2 a given 5 and 10 a given 3.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at } = require('./helpers');

const numberAt = (page, i) => page.evaluate((s) => numbers[s], i);
const noted = (page, i) => page.evaluate((s) => listBits(notes[s]), i);
const choose = (page, i) => page.evaluate((s) => select(s), i);
const wrong = (page) => page.evaluate(() => numbers.map((_, i) => i).filter(isWrong));

test.describe('Sudoku', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu with twelve puzzles in three grades', async ({ page }) => {
            await expect(page).toHaveTitle('Sudoku');
            await expect(page.locator('#overlay-title')).toHaveText('Sudoku');
            await expect(page.locator('#overlay-sub')).toContainText('1 Corinthians 14:40');
            await expect(page.locator('#levels [role=group]')).toHaveCount(3);
            await expect(page.locator('#levels button')).toHaveCount(12);
            await expect(page.locator('#btn-scores')).toBeVisible();
        });

        test('Enter starts the first puzzle, with its first empty square chosen', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('Easy 1');
            await expect(page.locator('#left')).toHaveText('39');
            await expect(page.locator('#pad button')).toHaveCount(9);
            expect(await page.evaluate(() => [state, selected === numbers.indexOf(0)])).toEqual(['playing', true]);
        });

        test('any puzzle can be chosen', async ({ page }) => {
            await page.getByRole('button', { name: 'Hard 3' }).click();
            await expect(page.getByRole('button', { name: 'Hard 3' })).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('#pick')).toContainText('Hard 3');
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('Hard 3');
            await expect(page.locator('#left')).toHaveText('55');
        });

        test('nothing can be written behind the menu', async ({ page }) => {
            await page.keyboard.press('3');
            expect(await page.evaluate(() => {
                const i = numbers.indexOf(0);
                return [writeNumber(i, 3), toggleNote(i, 3), giveHint(), numbers[i], notes[i]];
            })).toEqual([false, false, null, 0, 0]);
        });
    });

    test.describe('rules', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('a number is written, changed and erased, but a given one stays', async ({ page }) => {
            expect(await page.evaluate(() => [writeNumber(0, 1), writeNumber(0, 2), numbers[0]])).toEqual([true, true, 2]);
            expect(await page.evaluate(() => [writeNumber(0, 2), erase(0), erase(0), numbers[0]])).toEqual([false, true, false, 0]);
            expect(await page.evaluate(() => [writeNumber(1, 2), erase(1), toggleNote(1, 2), numbers[1]])).toEqual([false, false, false, 9]);
        });

        test('only 1 to 9 can be written', async ({ page }) => {
            expect(await page.evaluate(() => [0, 10, -1, 1.5, NaN].map((v) => writeNumber(0, v) || toggleNote(0, v)))).toEqual(Array(5).fill(false));
        });

        test('a repeated number is wrong in its row, its column and its box', async ({ page }) => {
            await page.evaluate(() => writeNumber(6, 9)); // row 1 has a 9
            expect(await wrong(page)).toContain(1);
            await expect(page.locator('#status')).toHaveText('A number is repeated in a row, column or box.');
            await page.evaluate(() => { erase(6); writeNumber(0, 1); }); // column 1 has a 1, at square 63
            expect(await wrong(page)).toEqual(expect.arrayContaining([0, 63]));
            await page.evaluate(() => { erase(0); writeNumber(0, 3); }); // the box has a 3 at square 10
            expect(await wrong(page)).toEqual(expect.arrayContaining([0, 10]));
            await page.evaluate(() => erase(0));
            expect(await wrong(page)).toEqual([]);
        });

        test('a full board that is wrong is not solved', async ({ page }) => {
            await solve(page, 1);
            await page.evaluate(() => { const i = numbers.indexOf(0); writeNumber(i, (answer[i] % 9) + 1); });
            expect(await page.evaluate(() => [state, leftCount(), isSolved()])).toEqual(['playing', 0, false]);
        });

        test('a number placed nine times is dimmed on the pad', async ({ page }) => {
            const five = page.locator('#pad button').nth(4);
            await expect(five).not.toHaveClass(/done/);
            await page.evaluate(() => answer.forEach((v, i) => { if (v === 5) writeNumber(i, 5); }));
            await expect(five).toHaveClass(/done/);
        });
    });

    test.describe('notes', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('come and go, and cost nothing', async ({ page }) => {
            await page.evaluate(() => { toggleNote(0, 1); toggleNote(0, 3); toggleNote(0, 9); toggleNote(0, 3); });
            expect(await noted(page, 0)).toEqual([1, 9]);
            expect(await page.evaluate(() => [written, numbers[0]])).toEqual([0, 0]);
            await page.evaluate(() => erase(0));
            expect(await noted(page, 0)).toEqual([]);
        });

        test('a number written takes the place of notes, and leaves those of its row, column and box', async ({ page }) => {
            // 3 is in its row, 18 in its column, 20 in its box, and 80 in none of them.
            await page.evaluate(() => { for (const i of [0, 3, 18, 20, 80]) { toggleNote(i, 1); toggleNote(i, 2); } writeNumber(0, 1); });
            expect(await Promise.all([0, 3, 18, 20, 80].map((i) => noted(page, i)))).toEqual([[], [2], [2], [2], [1, 2]]);
            await page.evaluate(() => undo());
            expect(await noted(page, 3)).toEqual([1, 2]);
        });

        test('cannot be put on a number', async ({ page }) => {
            expect(await page.evaluate(() => { writeNumber(0, 1); return toggleNote(0, 2); })).toBe(false);
        });

        test('N or the button turns the pad and the keys to notes', async ({ page }) => {
            await choose(page, 0);
            await page.keyboard.press('n');
            await expect(page.locator('#btn-notes')).toHaveAttribute('aria-pressed', 'true');
            await page.keyboard.press('1');
            await page.locator('#pad button').nth(1).click();
            expect(await noted(page, 0)).toEqual([1, 2]);
            await page.locator('#btn-notes').click();
            await expect(page.locator('#btn-notes')).toHaveAttribute('aria-pressed', 'false');
            await page.keyboard.press('1');
            expect(await numberAt(page, 0)).toBe(1);
        });

        test('Shift and a number writes one note', async ({ page }) => {
            await choose(page, 0);
            await page.keyboard.press('Shift+Digit2');
            expect([await noted(page, 0), await numberAt(page, 0)]).toEqual([[2], 0]);
        });
    });

    test.describe('undo and restart', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('undo takes back one thing at a time, but not the count', async ({ page }) => {
            await page.evaluate(() => { toggleNote(0, 2); writeNumber(0, 3); writeNumber(0, 1); });
            await page.locator('#btn-undo').click();
            expect(await numberAt(page, 0)).toBe(3);
            await page.keyboard.press('Control+z');
            expect([await numberAt(page, 0), await noted(page, 0)]).toEqual([0, [2]]);
            await page.keyboard.press('u');
            expect(await noted(page, 0)).toEqual([]);
            expect(await page.evaluate(() => written)).toBe(2);
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        });

        test('restart clears all but given numbers and hints, and can be undone', async ({ page }) => {
            const hinted = await page.evaluate(() => giveHint().square);
            const free = await page.evaluate(() => { const i = numbers.indexOf(0); writeNumber(i, 3); return i; });
            await page.locator('#btn-restart').click();
            await expect(page.locator('#left')).toHaveText('38');
            expect(await page.evaluate((i) => numbers[i] === answer[i], hinted)).toBe(true);
            await page.keyboard.press('u');
            expect(await numberAt(page, free)).toBe(3);
        });
    });

    test.describe('mouse and keyboard', () => {
        test('click a square, then the pad', async ({ page }) => {
            await start(page);
            await page.mouse.click(...await at(page, 9));
            await page.locator('#pad button').nth(3).click();
            expect(await numberAt(page, 9)).toBe(4);
            await page.locator('#btn-erase').click();
            expect(await numberAt(page, 9)).toBe(0);
        });

        test('a click finds its square at every size the board is drawn', async ({ page }) => {
            await start(page);
            for (const [width, height] of [[1600, 1000], [420, 600], [900, 420]]) {
                await page.setViewportSize({ width, height });
                for (const i of [80, 0, 40, 13]) {
                    await page.mouse.click(...await at(page, i));
                    expect(await page.evaluate(() => selected), `${width}×${height}`).toBe(i);
                }
            }
        });

        test('arrows move and stop at the edge, numbers write, and three keys erase', async ({ page }) => {
            await start(page);
            await choose(page, 0);
            for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowDown']) await page.keyboard.press(key);
            expect(await page.evaluate(() => selected)).toBe(9);
            for (const key of ['Backspace', 'Delete', '0']) {
                await page.keyboard.press('8');
                await expect(page.locator('#live')).toHaveText('Row 2, column 1: 8.');
                await page.keyboard.press(key);
                await expect(page.locator('#live')).toHaveText('Row 2, column 1: empty.');
            }
        });

        test('given numbers, notes and mistakes are read out', async ({ page }) => {
            await start(page);
            await choose(page, 1);
            await expect(page.locator('#live')).toHaveText('Row 1, column 2: 9, given.');
            await choose(page, 0);
            await page.keyboard.press('Shift+Digit6');
            await page.keyboard.press('Shift+Digit8');
            await expect(page.locator('#live')).toHaveText('Row 1, column 1: empty, notes 6 and 8.');
            await page.keyboard.press('9');
            await expect(page.locator('#live')).toHaveText('Row 1, column 1: 9, wrong.');
        });

        test('keys with Ctrl, Alt or Command are left to the browser', async ({ page }) => {
            await start(page);
            const kept = await page.evaluate(() => {
                writeNumber(0, 1);
                select(3);
                return ['r', '2', 'h'].flatMap((key) => ['ctrlKey', 'metaKey', 'altKey'].map((held) => {
                    const e = new KeyboardEvent('keydown', { key, code: key === '2' ? 'Digit2' : '', [held]: true, bubbles: true, cancelable: true });
                    document.body.dispatchEvent(e);
                    return e.defaultPrevented;
                }));
            });
            expect(kept).toEqual(Array(9).fill(false));
            expect(await page.evaluate(() => [numbers[0], numbers[3], hints])).toEqual([1, 0, 0]);
        });

        test('Enter after a click on a button, or held on one, does not press it again', async ({ page }) => {
            await start(page);
            await page.locator('#btn-hint').click();
            await expect(page.locator('#canvas')).toBeFocused();
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => hints)).toBe(1);
            await page.locator('#btn-hint').focus();
            for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
            expect(await page.evaluate(() => hints)).toBe(2);
        });

        test('a key held or pressed early does nothing to the card that opens', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            const value = await page.evaluate(() => { select(numbers.indexOf(0)); return answer[selected]; });
            for (let i = 0; i < 4; i++) await page.keyboard.down(String(value));
            await expect(page.locator('#name-form')).toBeVisible();
            await expect(page.locator('#name-input')).toHaveValue('');
            await page.keyboard.up(String(value));
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => loadScores())).toEqual([]);
        });

        test('Escape opens the menu and the puzzle goes on from there', async ({ page }) => {
            await start(page);
            await choose(page, 0);
            await page.keyboard.press('1');
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.keyboard.press('Enter');
            expect(await numberAt(page, 0)).toBe(1);
            await expect(page.locator('#canvas')).toBeFocused();
        });
    });

    test('everything fits any window without scrolling, even with a long hint', async ({ page }) => {
        await start(page, 12);
        for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [768, 1024], [360, 640], [320, 480], [640, 360]]) {
            await page.setViewportSize({ width, height });
            const where = `${width}×${height}`;
            const fit = await page.evaluate(() => {
                note = "In the bottom middle box, 9 can only go in column 6. In the bottom right box, two squares share 3 and 8. So row 8, column 9 is 7: it is the only place left for 7 in the bottom right box.";
                refresh();
                const doc = document.documentElement;
                const boxes = [canvas, ...document.querySelectorAll('.foot button, .hud strong, #status')].map((el) => el.getBoundingClientRect());
                return {
                    side: Math.min(boxes[0].width, boxes[0].height),
                    scrolls: doc.scrollHeight > doc.clientHeight || doc.scrollWidth > doc.clientWidth,
                    inside: boxes.every((b) => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth),
                };
            });
            expect(fit.scrolls, where).toBe(false);
            expect(fit.inside, where).toBe(true);
            expect(fit.side, where).toBeGreaterThan(Math.min(width, height) * 0.5);
        }
    });
});
