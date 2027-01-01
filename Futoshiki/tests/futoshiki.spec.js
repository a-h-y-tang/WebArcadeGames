// The rules, and playing with a mouse and a keyboard.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, useBoard } = require('./helpers');

// A board of the tests' own. Its answer is 123 / 231 / 312.
const SMALL = ['.<.<.', '     ', '. . 1', '  v  ', '. . .'];

const board = (page) => page.evaluate(() => numbers);
const noted = (page, i) => page.evaluate((s) => listBits(notes[s]), i);
const choose = (page, i) => page.evaluate((s) => select(s), i);

test.describe('Futoshiki', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu', async ({ page }) => {
            await expect(page).toHaveTitle('Futoshiki');
            await expect(page.locator('#overlay-title')).toHaveText('Futoshiki');
            await expect(page.locator('#overlay-sub')).toContainText('Psalm 115:13');
            await expect(page.locator('#overlay-detail')).toContainText('smaller');
            await expect(page.locator('#btn-scores')).toBeVisible();
            expect(await page.evaluate(() => state)).toBe('menu');
        });

        test('Enter starts a journey on the first board, with its first empty square chosen', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#left')).toHaveText('18');
            await expect(page.locator('#pad button')).toHaveCount(5);
            expect(await page.evaluate(() => [state, size, selected])).toEqual(['playing', 5, 2]);
        });

        test('nothing can be written behind the menu', async ({ page }) => {
            await page.keyboard.press('3');
            expect(await page.evaluate(() => { writeNumber(2, 3); toggleNote(2, 3); return [numbers[2], notes[2]]; })).toEqual([0, 0]);
        });
    });

    test.describe('rules', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, ...SMALL); });

        test('a number is written, changed and erased, but a given one stays', async ({ page }) => {
            expect(await page.evaluate(() => [writeNumber(0, 1), writeNumber(0, 2), numbers[0]])).toEqual([true, true, 2]);
            expect(await page.evaluate(() => [writeNumber(0, 2), erase(0), erase(0), numbers[0]])).toEqual([false, true, false, 0]);
            expect(await page.evaluate(() => [writeNumber(5, 2), erase(5), toggleNote(5, 2), numbers[5]])).toEqual([false, false, false, 1]);
        });

        test('only the numbers of the board can be written', async ({ page }) => {
            expect(await page.evaluate(() => [0, 4, -1, 1.5, NaN].map((v) => writeNumber(0, v) || toggleNote(0, v)))).toEqual(Array(5).fill(false));
        });

        test('a repeated number is wrong in its row and in its column', async ({ page }) => {
            const wrong = () => page.evaluate(() => numbers.map((_, i) => i).filter(isWrong));
            await page.evaluate(() => writeNumber(3, 1));
            expect(await wrong()).toEqual([3, 5]);
            await page.evaluate(() => { erase(3); writeNumber(8, 1); });
            expect(await wrong()).toEqual([5, 8]);
            await expect(page.locator('#status')).toHaveText('A number is repeated in a row or column.');
        });

        test('a sign that is not true marks both its squares, but not beside an empty one', async ({ page }) => {
            const wrong = () => page.evaluate(() => numbers.map((_, i) => i).filter(isWrong));
            await page.evaluate(() => writeNumber(0, 3));
            expect(await wrong()).toEqual([]);
            await page.evaluate(() => writeNumber(1, 2));
            expect(await wrong()).toEqual([0, 1]);
            await expect(page.locator('#status')).toHaveText('A sign is not true. Each one points at the smaller number.');
            await page.evaluate(() => { erase(0); erase(1); writeNumber(4, 2); writeNumber(7, 3); });
            expect(await wrong()).toEqual([4, 7]);
        });

        test('a full board that is wrong is not solved', async ({ page }) => {
            await solve(page, 1);
            await page.evaluate(() => writeNumber(8, 3));
            expect(await page.evaluate(() => [state, isSolved()])).toEqual(['playing', false]);
        });
    });

    test.describe('notes', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, ...SMALL); });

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
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 1800]);
            await expect(page.locator('#overlay-title')).toHaveText('The Two Lights is finished');
            await expect(page.locator('#overlay-sub')).toContainText('Genesis 1:16');
        });

        test('each number over the fewest costs 10, and half is always paid', async ({ page }) => {
            const pay = (extra) => page.evaluate((n) => {
                startJourney(1);
                for (let i = 0; i < n; i++) { writeNumber(2, 1); erase(2); }
                for (const [i, v] of answer.entries()) writeNumber(i, v);
                return score;
            }, extra);
            expect(await pay(3)).toBe(1770);
            expect(await pay(500)).toBe(900);
        });

        test('a hint costs 100, and hints alone pay nothing', async ({ page }) => {
            await start(page);
            await page.evaluate(() => giveHint());
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(1700);
            await start(page);
            await page.evaluate(() => { while (state === 'playing') giveHint(); });
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 0]);
        });

        test('the button goes on to the next board with the score', async ({ page }) => {
            await start(page);
            await solve(page);
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/12');
            expect(await page.evaluate(() => [board, state, written, score])).toEqual([2, 'playing', 0, 1800]);
        });

        test('the last board ends the journey', async ({ page }) => {
            await start(page, 12);
            await solve(page);
            await expect(page.locator('#overlay-title')).toHaveText('Both small and great');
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
        test.beforeEach(async ({ page }) => { await useBoard(page, ...SMALL); });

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

        test('restart clears the board but for given numbers and hints, and can be undone', async ({ page }) => {
            const hinted = await page.evaluate(() => giveHint().square);
            const free = await page.evaluate(() => numbers.indexOf(0));
            await page.evaluate((i) => writeNumber(i, 3), free);
            await page.locator('#btn-restart').click();
            expect(await page.evaluate(() => numbers.flatMap((v, i) => (v ? [i] : [])))).toEqual([hinted, 5].sort());
            await page.keyboard.press('u');
            expect((await board(page))[free]).toBe(3);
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
            expect(await board(page)).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0]);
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

        test('a click works at every size the board is drawn, and between squares too', async ({ page }) => {
            await start(page, 12);
            for (const [width, height] of [[1600, 1000], [420, 600], [900, 420]]) {
                await page.setViewportSize({ width, height });
                await choose(page, 0);
                const [x, y] = await at(page, 48);
                await page.mouse.click(x, y);
                expect(await page.evaluate(() => selected), `${width}×${height}`).toBe(48);
                const box = await page.locator('#canvas').boundingBox();
                await page.mouse.click(x - box.width / 7 * 0.55, y);
                expect(await page.evaluate(() => selected), `${width}×${height}`).toBe(47);
            }
        });

        test('arrows move and stop at the edge, numbers write, Backspace erases', async ({ page }) => {
            await start(page);
            await choose(page, 0);
            for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key);
            expect(await page.evaluate(() => selected)).toBe(11);
            await page.keyboard.press('4');
            await expect(page.locator('#live')).toHaveText('Row 3, column 2: 4. Less than the square to the left.');
            await page.keyboard.press('Backspace');
            await expect(page.locator('#live')).toContainText('Row 3, column 2: empty');
            await page.keyboard.press('6'); // not on this board
            expect((await board(page))[11]).toBe(0);
        });

        test('a mistake and the reason are read out', async ({ page }) => {
            await useBoard(page, ...SMALL);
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
            await expect(page.locator('#live')).toContainText('Row 1, column 3: 3');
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
            expect((await board(page))[2]).toBe(1);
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
