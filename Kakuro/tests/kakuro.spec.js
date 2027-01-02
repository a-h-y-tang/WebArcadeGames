// The rules, and playing with a mouse and a keyboard.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, useBoard } = require('./helpers');

// A board of the tests' own. Its squares are 5, 6, 7 / 9, 10, 11 / 13, 14, 15.
const SMALL = ['####', '#124', '#312', '#248'];

const board = (page) => page.evaluate(() => numbers);
const noted = (page, i) => page.evaluate((s) => listBits(notes[s]), i);
const choose = (page, i) => page.evaluate((s) => select(s), i);
const wrongSquares = (page) => page.evaluate(() => map.squares.filter(isWrong));

test.describe('Kakuro', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu, which says what to do', async ({ page }) => {
            await expect(page).toHaveTitle('Kakuro');
            await expect(page.locator('#overlay-title')).toHaveText('Kakuro');
            await expect(page.locator('#overlay-sub')).toContainText('Ecclesiastes 7:27');
            await expect(page.locator('#overlay-detail')).toContainText(/run.*adds up.*twice/);
            await expect(page.locator('#btn-scores')).toBeVisible();
            expect(await page.evaluate(() => state)).toBe('menu');
        });

        test('Enter starts a journey on the first board, which is empty', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#time')).toHaveText('0:00');
            await expect(page.locator('#pad button')).toHaveCount(9);
            expect(await page.evaluate(() => [state, size, selected])).toEqual(['playing', 5, 6]);
            expect(await board(page)).toEqual(Array(25).fill(0));
        });

        test('nothing can be written behind the menu', async ({ page }) => {
            await page.keyboard.press('3');
            expect(await page.evaluate(() => { writeNumber(6, 3); toggleNote(6, 3); return [numbers[6], notes[6]]; })).toEqual([0, 0]);
        });
    });

    test.describe('rules', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, SMALL); });

        test('a number is written, changed and erased', async ({ page }) => {
            expect(await page.evaluate(() => [writeNumber(5, 1), writeNumber(5, 2), numbers[5]])).toEqual([true, true, 2]);
            expect(await page.evaluate(() => [writeNumber(5, 2), erase(5), erase(5), numbers[5]])).toEqual([false, true, false, 0]);
        });

        test('only 1 to 9 can be written, and only on white squares', async ({ page }) => {
            expect(await page.evaluate(() => [0, 10, -1, 1.5, NaN, '3'].map((v) => writeNumber(5, v) || toggleNote(5, v)))).toEqual(Array(6).fill(false));
            expect(await page.evaluate(() => [0, 1, 4, 16, -1].map((i) => writeNumber(i, 3) || toggleNote(i, 3) || erase(i)))).toEqual(Array(5).fill(false));
        });

        test('a repeated number is wrong across and down', async ({ page }) => {
            await page.evaluate(() => { writeNumber(5, 1); writeNumber(7, 1); });
            expect(await wrongSquares(page)).toEqual([5, 7]);
            await page.evaluate(() => { erase(7); writeNumber(13, 1); });
            expect(await wrongSquares(page)).toEqual([5, 13]);
            await expect(page.locator('#status')).toHaveText('A number is repeated in a run.');
        });

        test('the same number on both sides of a black cell is no repeat', async ({ page }) => {
            await useBoard(page, ['######', '#12#12', '#31#31', '######', '#12#12', '#31#31']);
            await solve(page);
            expect(await page.evaluate(() => state)).toBe('cleared');
        });

        test('a run is wrong when it is over its sum, or full and under it', async ({ page }) => {
            await page.evaluate(() => writeNumber(5, 5)); // 7 across, 6 down
            expect(await wrongSquares(page)).toEqual([]);
            await page.evaluate(() => writeNumber(6, 3)); // 8 across, 7 down
            expect(await wrongSquares(page)).toEqual([5, 6, 7]); // the whole run is marked
            await expect(page.locator('#status')).toHaveText('The run of 7 across adds up to 8.');
            await page.evaluate(() => { writeNumber(5, 1); writeNumber(6, 2); writeNumber(7, 3); });
            expect(await wrongSquares(page)).toEqual([5, 6, 7]);
            await expect(page.locator('#status')).toHaveText('The run of 7 across adds up to 6.');
        });

        test('a square is done when both of its runs are', async ({ page }) => {
            await page.evaluate(() => [[5, 1], [6, 2], [7, 4], [9, 3]].forEach(([i, v]) => writeNumber(i, v)));
            expect(await page.evaluate(() => map.squares.filter(isDone))).toEqual([]);
            await page.evaluate(() => writeNumber(13, 2));
            expect(await page.evaluate(() => map.squares.filter(isDone))).toEqual([5]);
        });

        test('a full board with one run wrong is not solved', async ({ page }) => {
            await solve(page, 1);
            await page.evaluate(() => writeNumber(15, 9));
            expect(await page.evaluate(() => [state, emptyIn(map.squares), isSolved()])).toEqual(['playing', 0, false]);
        });

        test('the line below the board says what the runs of the chosen square ask', async ({ page }) => {
            const says = async (i, text) => { await choose(page, i); await expect(page.locator('#status')).toHaveText(text); };
            await says(10, '6 across in 3 squares. 7 down in 3 squares.');
            await page.evaluate(() => writeNumber(6, 2));
            await says(10, '6 across in 3 squares. 7 down in 3 squares, 5 to go in 2.');
            await page.evaluate(() => { writeNumber(9, 3); writeNumber(10, 1); writeNumber(11, 2); });
            await says(10, '6 across is full. 7 down in 3 squares, 4 to go in 1.');
        });
    });

    test.describe('notes', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, SMALL); });

        test('come and go, and cost nothing', async ({ page }) => {
            await page.evaluate(() => { toggleNote(5, 1); toggleNote(5, 3); toggleNote(5, 2); toggleNote(5, 3); });
            expect(await noted(page, 5)).toEqual([1, 2]);
            expect(await page.evaluate(() => [written, numbers[5]])).toEqual([0, 0]);
            await page.evaluate(() => erase(5));
            expect(await noted(page, 5)).toEqual([]);
        });

        test('a number written takes the place of notes, and is rubbed out along its runs', async ({ page }) => {
            await page.evaluate(() => { for (const i of [5, 6, 9, 10]) { toggleNote(i, 1); toggleNote(i, 2); } writeNumber(5, 1); });
            expect(await Promise.all([5, 6, 9, 10].map((i) => noted(page, i)))).toEqual([[], [2], [2], [1, 2]]);
            await page.evaluate(() => undo());
            expect(await noted(page, 6)).toEqual([1, 2]);
        });

        test('cannot be put on a number', async ({ page }) => {
            expect(await page.evaluate(() => { writeNumber(5, 1); return toggleNote(5, 2); })).toBe(false);
        });

        test('N or the button turns the pad and the keys to notes', async ({ page }) => {
            await choose(page, 5);
            await page.keyboard.press('n');
            await expect(page.locator('#btn-notes')).toHaveAttribute('aria-pressed', 'true');
            await page.keyboard.press('1');
            await page.locator('#pad button').nth(1).click();
            expect(await noted(page, 5)).toEqual([1, 2]);
            await page.locator('#btn-notes').click();
            await expect(page.locator('#btn-notes')).toHaveAttribute('aria-pressed', 'false');
            await page.keyboard.press('1');
            expect((await board(page))[5]).toBe(1);
        });

        test('Shift and a number writes one note', async ({ page }) => {
            await choose(page, 5);
            await page.keyboard.press('Shift+Digit2');
            expect([await noted(page, 5), (await board(page))[5]]).toEqual([[2], 0]);
        });
    });

    test.describe('finishing a board', () => {
        test('the last number finishes it, and pays 100 a square', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            expect(await page.evaluate(() => state)).toBe('playing');
            await solve(page);
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 1000]);
            await expect(page.locator('#overlay-title')).toHaveText('Warm-up is finished');
            await expect(page.locator('#overlay-sub')).toContainText('Ecclesiastes 4:9');
        });

        test('each number over the fewest costs 10, and half is always paid', async ({ page }) => {
            const pay = (extra) => page.evaluate((n) => {
                startJourney(1);
                for (let i = 0; i < n; i++) { writeNumber(6, 1); erase(6); }
                for (const i of map.squares) writeNumber(i, answer[i]);
                return score;
            }, extra);
            expect(await pay(3)).toBe(970);
            expect(await pay(500)).toBe(500);
        });

        test('a hint costs 100, and hints alone pay nothing', async ({ page }) => {
            await start(page);
            await page.evaluate(() => giveHint());
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(900);
            await start(page);
            await page.evaluate(() => { while (state === 'playing') giveHint(); });
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 0]);
        });

        test('the button goes on to the next board with the score', async ({ page }) => {
            await start(page);
            await solve(page);
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/12');
            expect(await page.evaluate(() => [board, state, written, score])).toEqual([2, 'playing', 0, 1000]);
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
            await page.evaluate(() => { toggleNote(5, 2); writeNumber(5, 3); writeNumber(5, 1); });
            await page.locator('#btn-undo').click();
            expect((await board(page))[5]).toBe(3);
            await page.keyboard.press('Control+z');
            expect([(await board(page))[5], await noted(page, 5)]).toEqual([0, [2]]);
            await page.keyboard.press('u');
            expect(await noted(page, 5)).toEqual([]);
            expect(await page.evaluate(() => written)).toBe(2);
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        });

        test('restart clears the board but for hints, and can be undone', async ({ page }) => {
            await start(page, 2); // the small board has more than one answer, so no hints
            const hinted = await page.evaluate(() => giveHint().square);
            const own = await page.evaluate(() => { const i = map.squares.findLast(isFree); writeNumber(i, 3); return i; });
            await page.locator('#btn-restart').click();
            expect(await page.evaluate(() => numbers.flatMap((v, i) => (v ? [i] : [])))).toEqual([hinted]);
            await page.keyboard.press('u');
            expect((await board(page))[own]).toBe(3);
        });

        test('keys with Ctrl or Alt are left to the browser', async ({ page }) => {
            const kept = await page.evaluate(() => {
                writeNumber(5, 1);
                select(6);
                return ['r', '2', 'h'].flatMap((key) => ['ctrlKey', 'metaKey', 'altKey'].map((held) => {
                    const e = new KeyboardEvent('keydown', { key, code: key === '2' ? 'Digit2' : '', [held]: true, bubbles: true, cancelable: true });
                    document.body.dispatchEvent(e);
                    return e.defaultPrevented;
                }));
            });
            expect(kept).toEqual(Array(9).fill(false));
            expect(await board(page)).toEqual(Array.from({ length: 16 }, (_, i) => (i === 5 ? 1 : 0)));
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

        test('a click works at every size the board is drawn, and does nothing on a black cell', async ({ page }) => {
            await start(page, 12);
            for (const [width, height] of [[1600, 1000], [420, 600], [900, 420]]) {
                await page.setViewportSize({ width, height });
                await choose(page, 10);
                const [x, y] = await at(page, 61);
                await page.mouse.click(x, y);
                expect(await page.evaluate(() => selected), `${width}×${height}`).toBe(61);
                const box = await page.locator('#canvas').boundingBox();
                await page.mouse.click(x - box.width / 8 * 0.55, y);
                expect(await page.evaluate(() => selected), `${width}×${height}`).toBe(60);
                await page.mouse.click(...await at(page, 63));
                expect(await page.evaluate(() => selected), `${width}×${height}`).toBe(60);
            }
        });

        test('arrows go over black cells and stop at the edge', async ({ page }) => {
            await start(page, 2); // 20 and 22 have a black cell between them
            await choose(page, 20);
            for (const [key, to] of [['ArrowRight', 22], ['ArrowLeft', 20], ['ArrowLeft', 19], ['ArrowLeft', 19], ['ArrowDown', 19], ['ArrowUp', 13], ['ArrowUp', 13]]) {
                await page.keyboard.press(key);
                expect(await page.evaluate(() => selected), key).toBe(to);
            }
        });

        test('numbers write, Backspace erases, and both are read out', async ({ page }) => {
            await start(page);
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('9');
            await expect(page.locator('#live')).toHaveText('Row 2, column 3: 9. 13 across in 2 squares, 4 to go in 1. 25 down in 4 squares, 16 to go in 3.');
            await page.keyboard.press('Backspace');
            await expect(page.locator('#live')).toHaveText('Row 2, column 3: empty. 13 across in 2 squares. 25 down in 4 squares.');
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
            expect([(await board(page))[6], await noted(page, 6)]).toEqual([0, [2]]);
            await press({ key: '2', code: 'Digit2', shiftKey: true }); // as on a French keyboard
            expect((await board(page))[6]).toBe(2);
            await press({ key: 'à', code: 'Digit0' });
            expect((await board(page))[6]).toBe(0);
        });

        test('a mistake and the reason are read out', async ({ page }) => {
            await useBoard(page, SMALL);
            await page.evaluate(() => writeNumber(5, 1));
            await choose(page, 9);
            await page.keyboard.press('1');
            await expect(page.locator('#live')).toContainText('1, wrong');
            await expect(page.locator('#live')).toContainText('A number is repeated in a run.');
        });

        test('each thing is read out once: the board, notes, and what undo changed', async ({ page }) => {
            const live = page.locator('#live');
            await start(page);
            await expect(live).toHaveText('Row 2, column 2: empty. 13 across in 2 squares. 7 down in 3 squares.');
            await expect(page.locator('[role=status], [aria-live]:not(#picker *)')).toHaveCount(1);
            await page.keyboard.press('n');
            await expect(live).toHaveText('Notes on.');
            await page.keyboard.press('n');
            await expect(live).toHaveText('Notes off.');
            await page.evaluate(() => { writeNumber(11, 1); select(23); });
            await page.keyboard.press('u');
            await expect(live).toContainText('Row 3, column 2: empty');
            expect(await page.evaluate(() => selected)).toBe(11);
        });

        test('letters work where the keyboard is not a Latin one', async ({ page }) => {
            await start(page);
            const press = (init) => page.evaluate((e) => document.body.dispatchEvent(new KeyboardEvent('keydown', { ...e, bubbles: true })), init);
            await press({ key: 'т', code: 'KeyN' });
            expect(await page.evaluate(() => noting)).toBe(true);
            await press({ key: 'т', code: 'KeyN' });
            await page.evaluate(() => writeNumber(6, 1));
            await press({ key: 'я', code: 'KeyZ', ctrlKey: true });
            expect((await board(page))[6]).toBe(0);
        });

        test('Space on a tool button works that button', async ({ page }) => {
            await start(page);
            await page.evaluate(() => writeNumber(6, 1));
            await page.locator('#btn-undo').focus();
            await page.keyboard.press('Space');
            expect((await board(page))[6]).toBe(0);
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
            await expect(page.locator('#live')).toContainText('Row 2, column 2: 3');
        });

        test('a key held or pressed early does nothing to the card that opens', async ({ page }) => {
            await start(page, 12);
            await solve(page, 1);
            const [last, value] = await page.evaluate(() => { const i = map.squares.find((s) => !numbers[s]); return [i, answer[i]]; });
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
            expect((await board(page))[6]).toBe(1);
            await expect(page.locator('#canvas')).toBeFocused();
        });
    });

    test('the picture has each sum on its own side of the slant, and marks mistakes', async ({ page }) => {
        await start(page);
        const drawn = () => page.evaluate(() => {
            const said = [];
            const real = ctx.fillText;
            const pitch = canvas.width / size;
            ctx.fillText = (text, x, y) => said.push([String(text), Math.floor(y / pitch) * size + Math.floor(x / pitch), x % pitch > y % pitch ? 'right' : 'below']);
            draw();
            ctx.fillText = real;
            return said;
        });
        expect((await drawn()).sort()).toEqual([
            ['7', 1, 'below'], ['25', 2, 'below'], ['13', 5, 'right'], ['18', 8, 'below'],
            ['6', 10, 'right'], ['19', 15, 'right'], ['12', 21, 'right'],
        ].sort());
        await page.evaluate(() => { writeNumber(6, 2); writeNumber(7, 2); });
        expect((await drawn()).filter(([text]) => text === '!').map(([, i]) => i)).toEqual([6, 7]);
        const colour = () => page.evaluate(() => { draw(); return [...ctx.getImageData(canvas.width / size * 1.15, canvas.width / size * 1.85, 1, 1).data].join(); });
        const wrong = await colour();
        await page.evaluate(() => erase(7));
        expect(await colour()).not.toBe(wrong);
    });

    test('the board is sharp from the next move when only the pixel ratio changes', async ({ page }) => {
        await start(page);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false });
        await page.evaluate(() => writeNumber(6, 1));
        await expect.poll(() => page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(2, 1);
    });

    test('everything fits any window without scrolling', async ({ page }) => {
        await start(page, 12);
        for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [768, 1024], [360, 640], [320, 480], [640, 360], [280, 653], [360, 340], [390, 380], [412, 400]]) {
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
            expect(fit.side, where).toBeGreaterThan(Math.min(width, height) * 0.45);
        }
    });
});
