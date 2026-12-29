// Playing a camp: sliding tents, counting moves, asking Hobab, finishing.
const { test, expect } = require('@playwright/test');
const { open, start, rows, cellAt, finishCamp } = require('./helpers');

const get = (page, name) => page.evaluate(name);

// Camp 6, Kadesh: T 1 2 3 / 4 5 6 7 / 8 9 10 11 / 12 13 14 .
const KADESH = ['T 1 2 3', '4 5 6 7', '8 9 10 11', '12 13 14 .'];
// Camp 3, Hazeroth: 1 2 3 4 / 5 6 7 8 / T 9 . .
const HAZEROTH = ['1 2 3 4', '5 6 7 8', 'T 9 . .'];

test.describe('Sliding tents', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a click slides the tent next to the gap', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 11', '12 13 . 14']);
        const { x, y } = await cellAt(page, 10);
        await page.mouse.click(x, y);
        expect(await rows(page)).toEqual(['T 1 2 3', '4 5 6 7', '8 9 . 11', '12 13 10 14']);
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('a click further off slides the whole line, as one move', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 11', '. 12 13 14']);
        const { x, y } = await cellAt(page, 14);
        await page.mouse.click(x, y);
        expect((await rows(page))[3]).toBe('12 13 . 14');
        expect(await get(page, 'moves')).toBe(1);
    });

    test('a tent out of line with the gap stays put, and costs nothing', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 11', '12 13 . 14']);
        const { x, y } = await cellAt(page, 5);
        await page.mouse.click(x, y);
        expect(await get(page, 'moves')).toBe(0);
    });

    test('the tabernacle never moves and nothing slides through it', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '. 5 6 7', '8 9 10 11', '4 12 13 14']);
        await page.evaluate(() => { tap(0); arrow('down'); });
        expect(await get(page, 'moves')).toBe(0);
        expect((await rows(page))[0]).toBe('T 1 2 3');
    });

    test('a tent with two gaps in line goes to the nearer', async ({ page }) => {
        await start(page, 2, ['T 1 2', '. 3 4', '5 6 .']);
        await page.evaluate(() => tap(7)); // tent 6: the gap is right beside it
        expect(await rows(page)).toEqual(['T 1 2', '. 3 4', '5 . 6']);
    });

    test('dragging a tent chooses which way it goes', async ({ page }) => {
        await start(page, 3, ['1 2 3 4', '5 . 7 .', 'T 9 6 8']);
        const { x, y } = await cellAt(page, 6);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x - 60, y + 4);
        await page.mouse.up();
        expect((await rows(page))[1]).toBe('5 7 . .');
    });

    test('dragging a tent that cannot go moves nothing else', async ({ page }) => {
        await start(page, 2, ['T 2 1', '3 4 5', '6 . .']);
        const { x, y } = await cellAt(page, 1);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 60, y);
        await page.mouse.up();
        expect(await rows(page)).toEqual(['T 2 1', '3 4 5', '6 . .']);
        expect(await get(page, 'moves')).toBe(0);
    });

    test('a second finger lifted away does not spoil the first', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 11', '12 13 . 14']);
        const { x, y } = await cellAt(page, 10);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.evaluate(() => canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 99 })));
        await page.mouse.up();
        expect(await get(page, 'moves')).toBe(1);
    });

    for (const [key, dir, after] of [
        ['ArrowUp', 'up', ['T 1 2 3', '4 5 6 7', '8 13 9 10', '12 . 14 11']],
        ['s', 'down', ['T 1 2 3', '4 . 6 7', '8 5 9 10', '12 13 14 11']],
        ['ArrowLeft', 'left', ['T 1 2 3', '4 5 6 7', '8 9 . 10', '12 13 14 11']],
        ['d', 'right', ['T 1 2 3', '4 5 6 7', '. 8 9 10', '12 13 14 11']],
    ]) {
        test(`${key} slides a tent ${dir} into the gap`, async ({ page }) => {
            await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 . 9 10', '12 13 14 11']);
            await page.keyboard.press(key);
            expect(await rows(page)).toEqual(after);
        });
    }

    test('sliding a line one tent at a time with the keys costs the same as one click', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 11', '. 12 13 14']);
        for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowLeft');
        expect((await rows(page))[3]).toBe('12 13 . 14');
        expect(await get(page, 'moves')).toBe(1);
        await page.keyboard.press('ArrowRight');
        expect(await get(page, 'moves')).toBe(2);
    });

    test('with more than one gap, the arrows and G choose the gap, for nothing', async ({ page }) => {
        await start(page, 3, ['1 2 3 4', '5 6 7 8', 'T . . 9']);
        expect(await get(page, 'active')).toBe(9);
        await page.keyboard.press('ArrowLeft'); // the gap on the right, not a tent
        expect(await get(page, 'active')).toBe(10);
        await page.keyboard.press('g');
        expect(await get(page, 'active')).toBe(9);
        expect(await get(page, 'moves')).toBe(0);
        await page.keyboard.press('ArrowDown');
        expect(await rows(page)).toEqual(['1 2 3 4', '5 . 7 8', 'T 6 . 9']);
    });
});

test.describe('A camp from start to finish', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('starts mixed up, with an aim, and N mixes it again', async ({ page }) => {
        await page.locator('#btn-start').click();
        expect(await get(page, 'state')).toBe('playing');
        expect(await page.evaluate(() => isPitched(camp, board))).toBe(false);
        expect(await get(page, 'aim')).toBeGreaterThanOrEqual(4);
        await page.evaluate(() => { startJourney(6); });
        const before = await rows(page);
        await page.evaluate(() => { moves = 9; });
        await page.keyboard.press('n');
        expect(await rows(page)).not.toEqual(before);
        expect(await get(page, 'moves')).toBe(0);
    });

    test('the last tent home finishes the camp and pays in full when it met the aim', async ({ page }) => {
        await start(page, 3, ['1 2 3 4', '5 6 7 8', 'T . 9 .'], 1);
        await page.keyboard.press('ArrowLeft');
        expect(await rows(page)).toEqual(HAZEROTH);
        expect(await get(page, 'state')).toBe('cleared');
        expect(await get(page, 'score')).toBe(300);
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-title')).toHaveText('Hazeroth is pitched');
        await expect(page.locator('#overlay-sub')).toContainText('Numbers 11:35');
    });

    test('more moves than the aim pay less, but never under a quarter', async ({ page }) => {
        const points = await page.evaluate(() => [[10, 10], [5, 10], [20, 10], [15, 10], [1000, 10]].map(([m, a]) => pointsFor(4, m, a)));
        expect(points).toEqual([400, 400, 200, 267, 100]);
    });

    test('nothing moves once a camp is finished', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 11', '12 13 . 14'], 1);
        await page.keyboard.press('ArrowLeft');
        expect(await get(page, 'state')).toBe('cleared');
        await page.evaluate(() => { tap(11); arrow('down'); askHobab(); mixAgain(); });
        expect(await rows(page)).toEqual(KADESH);
        expect(await get(page, 'score')).toBe(600);
    });

    test('Hobab shows the next slide, for three moves, once for each place', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 .', '12 13 14 11']);
        await page.locator('#btn-hint').click();
        expect(await get(page, 'hint')).toEqual({ from: 15, dir: 'up' });
        expect(await get(page, 'moves')).toBe(3);
        await page.keyboard.press('h');
        expect(await get(page, 'moves')).toBe(3);
        await page.keyboard.press('ArrowUp');
        expect(await get(page, 'state')).toBe('cleared');
    });

    test('advice to push a line stands while it is pushed a tent at a time', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 11', '. 12 13 14']);
        await page.keyboard.press('h');
        expect(await get(page, 'hint')).toEqual({ from: 15, dir: 'left' });
        await page.keyboard.press('ArrowLeft');
        expect(await get(page, 'hint')).toEqual({ from: 15, dir: 'left' });
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        expect(await get(page, 'state')).toBe('cleared');
        expect(await get(page, 'moves')).toBe(4); // three for asking, one for the line
    });

    test('following Hobab all the way finishes any camp', async ({ page }) => {
        for (const n of [2, 6, 9, 12]) {
            await start(page, n);
            const { asked, first } = await page.evaluate(() => {
                const planned = aim;
                let count = 0;
                while (state === 'playing' && count < 200) {
                    askHobab();
                    pushTent(hint.from, hint.dir);
                    count++;
                }
                return { asked: count, first: planned };
            });
            expect(await get(page, 'state')).toBe(n === 12 ? 'over' : 'cleared');
            expect(asked, `camp ${n}`).toBe(first); // his advice is the way the aim was set by
        }
    });

    test('P pauses, and nothing slides until play goes on', async ({ page }) => {
        await start(page, 6, ['T 1 2 3', '4 5 6 7', '8 9 10 .', '12 13 14 11']);
        await page.keyboard.press('p');
        expect(await get(page, 'state')).toBe('paused');
        await page.keyboard.press('ArrowUp');
        expect(await get(page, 'moves')).toBe(0);
        await page.keyboard.press('p');
        expect(await get(page, 'state')).toBe('playing');
    });

    test('a finished camp is announced to screen readers', async ({ page }) => {
        await start(page, 1);
        await finishCamp(page);
        await expect(page.locator('#live')).toContainText('Sinai is pitched');
    });
});
