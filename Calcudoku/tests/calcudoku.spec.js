// The rules, and playing with a mouse and a keyboard.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, useBoard } = require('./helpers');

// A board of the tests' own. Its answer is 123 / 231 / 312.
const SMALL = { rows: ['aab', 'cbb', 'cdd'], clues: 'a3+ b9x c1- d2/' };

const board = (page) => page.evaluate(() => numbers);
const noted = (page, i) => page.evaluate((s) => listBits(notes[s]), i);
const choose = (page, i) => page.evaluate((s) => select(s), i);
const wrongSquares = (page) => page.evaluate(() => numbers.map((_, i) => i).filter(isWrong));

test.describe('Calcudoku', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu, which says what to do', async ({ page }) => {
            await expect(page).toHaveTitle('Calcudoku');
            await expect(page.locator('#overlay-title')).toHaveText('Calcudoku');
            await expect(page.locator('#overlay-sub')).toContainText('Psalm 90:12');
            await expect(page.locator('#overlay-detail')).toContainText(/row.*column.*cage/);
            await expect(page.locator('#btn-scores')).toBeVisible();
            expect(await page.evaluate(() => state)).toBe('menu');
        });

        test('Enter starts a journey on the first board, which is empty', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#left')).toHaveText('16');
            await expect(page.locator('#pad button')).toHaveCount(4);
            expect(await page.evaluate(() => [state, size, selected])).toEqual(['playing', 4, 0]);
            expect(await board(page)).toEqual(Array(16).fill(0));
        });

        test('nothing can be written behind the menu', async ({ page }) => {
            await page.keyboard.press('3');
            expect(await page.evaluate(() => { writeNumber(2, 3); toggleNote(2, 3); return [numbers[2], notes[2]]; })).toEqual([0, 0]);
        });
    });

    test.describe('rules', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, SMALL); });

        test('a number is written, changed and erased', async ({ page }) => {
            expect(await page.evaluate(() => [writeNumber(0, 1), writeNumber(0, 2), numbers[0]])).toEqual([true, true, 2]);
            expect(await page.evaluate(() => [writeNumber(0, 2), erase(0), erase(0), numbers[0]])).toEqual([false, true, false, 0]);
        });

        test('only the numbers of the board can be written', async ({ page }) => {
            expect(await page.evaluate(() => [0, 4, -1, 1.5, NaN].map((v) => writeNumber(0, v) || toggleNote(0, v)))).toEqual(Array(5).fill(false));
        });

        test('a repeated number is wrong in its row and in its column', async ({ page }) => {
            await page.evaluate(() => { writeNumber(3, 1); writeNumber(5, 1); });
            expect(await wrongSquares(page)).toEqual([3, 5]);
            await page.evaluate(() => { erase(3); writeNumber(8, 1); });
            expect(await wrongSquares(page)).toEqual([5, 8]);
            await expect(page.locator('#status')).toHaveText('A number is repeated in a row or column.');
        });

        test('each kind of cage is judged once it is full', async ({ page }) => {
            const judge = (op, target, values) => page.evaluate(([o, t, v]) => makes({ op: o, target: t }, v), [op, target, values]);
            for (const [op, target, values, want] of [
                ['+', 6, [1, 2, 3], true], ['+', 6, [1, 2, 2], false],
                ['x', 12, [1, 3, 4], true], ['x', 12, [3, 3], false],
                ['-', 2, [1, 3], true], ['-', 2, [3, 1], true], ['-', 2, [3, 2], false],
                ['/', 2, [2, 4], true], ['/', 2, [4, 2], true], ['/', 2, [3, 2], false],
                ['=', 3, [3], true], ['=', 3, [1], false],
            ]) expect(await judge(op, target, values), `${values} make ${target}${op}`).toBe(want);
        });

        test('a full cage that misses its number marks all its squares, a part-full one none', async ({ page }) => {
            await page.evaluate(() => { writeNumber(2, 1); writeNumber(4, 3); });
            expect(await wrongSquares(page)).toEqual([]);
            await page.evaluate(() => writeNumber(5, 2));
            expect(await wrongSquares(page)).toEqual([2, 4, 5]);
            await expect(page.locator('#status')).toHaveText('The cage marked 9× does not make 9.');
        });

        test('a full board that breaks only a cage is not solved', async ({ page }) => {
            // Still each number once in every line, but not what the cages ask.
            await page.evaluate(() => [2, 3, 1, 3, 1, 2, 1, 2, 3].forEach((v, i) => writeNumber(i, v)));
            expect(await page.evaluate(() => [state, leftCount(), numbers.some((_, i) => isRepeated(i)), isSolved()])).toEqual(['playing', 0, false, false]);
        });

        test('the line below the board says what the chosen cage asks', async ({ page }) => {
            const says = async (i, text) => { await choose(page, i); await expect(page.locator('#status')).toHaveText(text); };
            await says(0, '3+ means that these 2 squares add up to 3.');
            await says(4, '9× means that these 3 squares multiply to 9.');
            await says(3, '1− means that one of these 2 squares is 1 more than the other.');
            await says(8, '2÷ means that one of these 2 squares is 2 times the other.');
            await useBoard(page, { rows: ['ab', 'cc'], clues: 'a1 b2 c3+' });
            await says(1, 'This square is 2.');
        });
    });

    test.describe('notes', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, SMALL); });

        test('come and go, and cost nothing', async ({ page }) => {
            await page.evaluate(() => { toggleNote(0, 1); toggleNote(0, 3); toggleNote(0, 2); toggleNote(0, 3); });
            expect(await noted(page, 0)).toEqual([1, 2]);
            expect(await page.evaluate(() => [written, numbers[0]])).toEqual([0, 0]);
            await page.evaluate(() => erase(0));
            expect(await noted(page, 0)).toEqual([]);
        });

        test('a number written takes the place of notes, and is rubbed out along its lines', async ({ page }) => {
            await page.evaluate(() => { for (const i of [0, 1, 3, 4]) { toggleNote(i, 1); toggleNote(i, 2); } writeNumber(0, 1); });
            expect(await Promise.all([0, 1, 3, 4].map((i) => noted(page, i)))).toEqual([[], [2], [2], [1, 2]]);
            await page.evaluate(() => undo());
            expect(await noted(page, 1)).toEqual([1, 2]);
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
            expect((await board(page))[0]).toBe(1);
        });

        test('Shift and a number writes one note', async ({ page }) => {
            await choose(page, 0);
            await page.keyboard.press('Shift+Digit2');
            expect([await noted(page, 0), (await board(page))[0]]).toEqual([[2], 0]);
        });
    });

    test.describe('finishing a board', () => {
        test('the last number finishes it, and pays 100 a square', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            expect(await page.evaluate(() => state)).toBe('playing');
            await solve(page);
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 1600]);
            await expect(page.locator('#overlay-title')).toHaveText('Abraham’s Stars is finished');
            await expect(page.locator('#overlay-sub')).toContainText('Genesis 15:5');
        });

        test('each number over the fewest costs 10, and half is always paid', async ({ page }) => {
            const pay = (extra) => page.evaluate((n) => {
                startJourney(1);
                for (let i = 0; i < n; i++) { writeNumber(2, 1); erase(2); }
                for (const [i, v] of answer.entries()) writeNumber(i, v);
                return score;
            }, extra);
            expect(await pay(3)).toBe(1570);
            expect(await pay(500)).toBe(800);
        });

        test('a hint costs 100, and hints alone pay nothing', async ({ page }) => {
            await start(page);
            await page.evaluate(() => giveHint());
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(1500);
            await start(page);
            await page.evaluate(() => { while (state === 'playing') giveHint(); });
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 0]);
        });

        test('the button goes on to the next board with the score', async ({ page }) => {
            await start(page);
            await solve(page);
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/12');
            expect(await page.evaluate(() => [board, state, written, score])).toEqual([2, 'playing', 0, 1600]);
        });

        test('the last board ends the journey', async ({ page }) => {
            await start(page, 12);
            await solve(page);
            await expect(page.locator('#overlay-title')).toHaveText('Every board is finished');
            await expect(page.locator('#name-form')).toBeVisible();
            expect(await page.evaluate(() => [state, underway])).toEqual(['over', false]);
        });

        test('the finished board is seen before the card can be pressed', async ({ page }) => {
            await start(page);
            await solve(page);
            const look = (what) => page.evaluate((p) => getComputedStyle(overlay)[p], what);
            expect([await look('opacity'), await look('pointerEvents')]).toEqual(['0', 'none']);
            await expect.poll(() => look('opacity')).toBe('1');
            expect(await look('pointerEvents')).toBe('auto');
        });
    });

    test.describe('undo and restart', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, SMALL); });

        test('undo takes back one thing at a time, but not the count', async ({ page }) => {
            await page.evaluate(() => { toggleNote(0, 2); writeNumber(0, 3); writeNumber(0, 1); });
            await page.locator('#btn-undo').click();
            expect((await board(page))[0]).toBe(3);
            await page.keyboard.press('Control+z');
            expect([(await board(page))[0], await noted(page, 0)]).toEqual([0, [2]]);
            await page.keyboard.press('u');
            expect(await noted(page, 0)).toEqual([]);
            expect(await page.evaluate(() => written)).toBe(2);
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        });

        test('restart clears the board but for hints, and can be undone', async ({ page }) => {
            const hinted = await page.evaluate(() => giveHint().square);
            await page.evaluate(() => writeNumber(0, 3));
            await page.locator('#btn-restart').click();
            expect(await page.evaluate(() => numbers.flatMap((v, i) => (v ? [i] : [])))).toEqual([hinted]);
            await page.keyboard.press('u');
            expect((await board(page))[0]).toBe(3);
        });

        test('keys with Ctrl or Alt are left to the browser', async ({ page }) => {
            const kept = await page.evaluate(() => {
                writeNumber(0, 1);
                select(1);
                return ['r', '2', 'h'].flatMap((key) => ['ctrlKey', 'metaKey', 'altKey'].map((held) => {
                    const e = new KeyboardEvent('keydown', { key, code: key === '2' ? 'Digit2' : '', [held]: true, bubbles: true, cancelable: true });
                    document.body.dispatchEvent(e);
                    return e.defaultPrevented;
                }));
            });
            expect(kept).toEqual(Array(9).fill(false));
            expect(await board(page)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0]);
        });
    });

    test.describe('mouse and keyboard', () => {
        test('click a square, then the pad', async ({ page }) => {
            await start(page);
            await page.mouse.click(...await at(page, 7));
            await page.locator('#pad button').nth(3).click();
            expect((await board(page))[7]).toBe(4);
            await page.locator('#btn-erase').click();
            expect((await board(page))[7]).toBe(0);
        });

        test('a click works at every size the board is drawn, up to the edge of a square', async ({ page }) => {
            await start(page, 12);
            for (const [width, height] of [[1600, 1000], [420, 600], [900, 420]]) {
                await page.setViewportSize({ width, height });
                await choose(page, 0);
                const [x, y] = await at(page, 35);
                await page.mouse.click(x, y);
                expect(await page.evaluate(() => selected), `${width}×${height}`).toBe(35);
                const box = await page.locator('#canvas').boundingBox();
                await page.mouse.click(x - box.width / 6 * 0.55, y);
                expect(await page.evaluate(() => selected), `${width}×${height}`).toBe(34);
            }
        });

        test('arrows move and stop at the edge, numbers write, Backspace erases', async ({ page }) => {
            await start(page);
            for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key);
            expect(await page.evaluate(() => selected)).toBe(9);
            await page.keyboard.press('4');
            await expect(page.locator('#live')).toHaveText('Row 3, column 2: 4. Cage 12×, with row 3, column 3; row 4, column 3.');
            await page.keyboard.press('Backspace');
            await expect(page.locator('#live')).toHaveText('Row 3, column 2: empty. Cage 12×, with row 3, column 3; row 4, column 3.');
            await page.keyboard.press('5'); // not on this board
            expect((await board(page))[9]).toBe(0);
        });

        test('a number set by a hint is read out as one', async ({ page }) => {
            await start(page);
            await page.keyboard.press('h');
            await expect(page.locator('#live')).toContainText(', set by a hint');
        });

        test('notes from a number pad with Shift, and 0 where it needs Shift', async ({ page }) => {
            await start(page);
            const press = (init) => page.evaluate((e) => document.body.dispatchEvent(new KeyboardEvent('keydown', { ...e, bubbles: true })), init);
            await press({ key: '2', code: 'Numpad2', shiftKey: true });
            expect([(await board(page))[0], await noted(page, 0)]).toEqual([0, [2]]);
            await press({ key: '2', code: 'Digit2', shiftKey: true }); // as on a French keyboard
            expect((await board(page))[0]).toBe(2);
            await press({ key: 'à', code: 'Digit0' });
            expect((await board(page))[0]).toBe(0);
        });

        test('a mistake and the reason are read out', async ({ page }) => {
            await useBoard(page, SMALL);
            await page.evaluate(() => writeNumber(0, 1));
            await choose(page, 3);
            await page.keyboard.press('1');
            await expect(page.locator('#live')).toContainText('1, wrong');
            await expect(page.locator('#status')).toHaveAttribute('role', 'status');
        });

        test('Space on a tool button works that button', async ({ page }) => {
            await start(page);
            await page.evaluate(() => writeNumber(2, 1));
            await page.locator('#btn-undo').focus();
            await page.keyboard.press('Space');
            expect((await board(page))[2]).toBe(0);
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

        test('a number from the pad is read out too', async ({ page }) => {
            await start(page);
            await page.locator('#pad button').nth(2).click();
            await expect(page.locator('#live')).toContainText('Row 1, column 1: 3');
        });

        test('a key held or pressed early does nothing to the card that opens', async ({ page }) => {
            await start(page, 12);
            await solve(page, 1);
            const [last, value] = await page.evaluate(() => { const i = numbers.indexOf(0); return [i, answer[i]]; });
            await choose(page, last);
            for (let i = 0; i < 4; i++) await page.keyboard.down(String(value));
            await expect(page.locator('#name-form')).toBeVisible();
            await expect(page.locator('#name-input')).toHaveValue('');
            await page.keyboard.up(String(value));
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => loadScores())).toEqual([]);
        });

        test('Escape opens the menu and the journey goes on from there', async ({ page }) => {
            await start(page);
            await page.keyboard.press('1');
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.keyboard.press('Enter');
            expect((await board(page))[0]).toBe(1);
            await expect(page.locator('#canvas')).toBeFocused();
        });
    });

    test('the board is sharp from the next move when only the pixel ratio changes', async ({ page }) => {
        await start(page);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false });
        await page.evaluate(() => writeNumber(2, 1));
        await expect.poll(() => page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(2, 1);
    });

    test('everything fits any window without scrolling', async ({ page }) => {
        await start(page, 12);
        for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [768, 1024], [360, 640], [320, 480], [640, 360]]) {
            await page.setViewportSize({ width, height });
            const where = `${width}×${height}`;
            const fit = await page.evaluate(() => {
                const doc = document.documentElement;
                const boxes = [canvas, ...document.querySelectorAll('.foot button, .hud strong')].map((el) => el.getBoundingClientRect());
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
