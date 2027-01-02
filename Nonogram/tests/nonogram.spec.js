// The rules, and playing with a mouse and a keyboard.
const { test, expect } = require('@playwright/test');
const { open, start, solve, board, at, usePicture } = require('./helpers');

const EMPTY_5 = '.'.repeat(25);
const drag = async (page, from, to, options) => {
    await page.mouse.move(...await at(page, from));
    await page.mouse.down(options);
    await page.mouse.move(...await at(page, to));
    await page.mouse.up(options);
};

test.describe('Nonogram', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu', async ({ page }) => {
            await expect(page).toHaveTitle('Nonogram');
            await expect(page.locator('#overlay-title')).toHaveText('Nonogram');
            await expect(page.locator('#overlay-sub')).toContainText('Psalm 119:105');
            await expect(page.locator('#overlay-detail')).toContainText('runs of filled squares');
            await expect(page.locator('#btn-scores')).toBeVisible();
            expect(await page.evaluate(() => state)).toBe('menu');
        });

        test('Enter starts at the first picture', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('1/18');
            expect(await board(page)).toBe(EMPTY_5);
        });

        test('nothing can be changed behind the menu, by call or by key', async ({ page }) => {
            await page.evaluate(() => { toggleFill(1); toggleCross(2); });
            for (const key of ['r', 'n', 'p', 'h', 'x']) await page.keyboard.press(key);
            expect(await board(page)).toBe(EMPTY_5);
            expect(await page.evaluate(() => [state, picture, hints])).toEqual(['menu', 1, 0]);
            await expect(page.locator('#overlay')).toBeVisible();
        });
    });

    test.describe('rules', () => {
        test.beforeEach(async ({ page }) => { await usePicture(page, '##.', '#..', '#.#'); });

        test('a square is filled, crossed and emptied', async ({ page }) => {
            const steps = await page.evaluate(() => [toggleFill, toggleFill, toggleCross, toggleFill, toggleCross, toggleCross].map((move) => { move(1); return cells[1]; }));
            expect(steps).toEqual([1, 0, 2, 1, 2, 0]);
        });

        test('the picture is found when every clue is met, whatever is crossed', async ({ page }) => {
            await page.evaluate(() => { toggleCross(2); [0, 1, 3, 6].forEach((i) => toggleFill(i)); });
            expect(await page.evaluate(() => state)).toBe('playing');
            await page.evaluate(() => toggleFill(8));
            expect(await page.evaluate(() => state)).toBe('cleared');
        });

        test('one square too many is not the picture', async ({ page }) => {
            await page.evaluate(() => [4, 0, 1, 3, 6, 8].forEach((i) => toggleFill(i)));
            expect(await page.evaluate(() => state)).toBe('playing');
            await expect(page.locator('#mistakes')).toHaveText('1');
        });

        test('a line knows when its clue is met', async ({ page }) => {
            const met = () => page.evaluate(() => [lineMet(true, 0), lineMet(false, 0)]);
            expect(await met()).toEqual([false, false]);
            await page.evaluate(() => { toggleFill(0); toggleFill(1); });
            expect(await met()).toEqual([true, false]);
        });
    });

    test.describe('points', () => {
        const PAY = 120; // the lamp has 12 squares

        test('a picture pays 10 a square, and is named with its verse', async ({ page }) => {
            await start(page);
            await solve(page);
            expect(await page.evaluate(() => [state, score()])).toEqual(['cleared', PAY]);
            await expect(page.locator('#overlay-title')).toHaveText('Lamp');
            await expect(page.locator('#overlay-sub')).toContainText('Thy word is a lamp');
            await expect(page.locator('#thumb')).toBeVisible();
        });

        test('each wrong square filled takes 10, but never more than half', async ({ page }) => {
            const pay = (slipsMade) => page.evaluate((n) => {
                startJourney(1);
                for (let i = 0; i < n * 2; i++) toggleFill(0);
                map.filled.forEach((f, i) => { if (f) toggleFill(i); });
                return score();
            }, slipsMade);
            expect(await pay(2)).toBe(PAY - 20);
            expect(await pay(50)).toBe(PAY / 2);
        });

        test('a hint costs 10 and the squares it fills pay nothing', async ({ page }) => {
            await start(page);
            await page.evaluate(() => giveHint()); // row 5, all five squares
            await solve(page);
            expect(await page.evaluate(() => score())).toBe(PAY - 50 - 10);
            await expect(page.locator('#overlay-detail')).toHaveText('70 for the picture, less 10 for hints.');
        });

        test('a picture pays once in a journey', async ({ page }) => {
            await start(page);
            await solve(page);
            await page.evaluate(() => goToPicture(1));
            await solve(page);
            expect(await page.evaluate(() => [state, score()])).toEqual(['cleared', PAY]);
            await expect(page.locator('#overlay-detail')).toHaveText('Already paid for on this journey.');
        });
    });

    test.describe('going from picture to picture', () => {
        test('the button, or N, goes on once a picture is found', async ({ page }) => {
            await start(page);
            await solve(page);
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/18');
            await solve(page);
            await page.keyboard.press('n');
            expect(await page.evaluate(() => [picture, state, score()])).toEqual([3, 'playing', 210]);
        });

        test('N and P change picture at any time, wrap around, and lose nothing', async ({ page }) => {
            await start(page);
            await page.evaluate(() => { toggleFill(2); toggleCross(0); toggleFill(4); });
            const before = await board(page);
            await page.keyboard.press('p');
            await expect(page.locator('#level')).toHaveText('18/18');
            expect(await page.evaluate(() => map.size)).toBe(15);
            await page.keyboard.press('n');
            expect(await board(page)).toBe(before);
            expect(await page.evaluate(() => slips)).toBe(1);
        });

        test('going on skips pictures already found on this journey', async ({ page }) => {
            await start(page, 2);
            await solve(page);
            await page.evaluate(() => goToPicture(1));
            await solve(page);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => picture)).toBe(3);
        });

        test('finding the last one left ends the journey', async ({ page }) => {
            await start(page, 5);
            await page.evaluate(() => { paid = PICTURES.map((_, i) => (i === 4 ? null : 100)); });
            await solve(page);
            expect(await page.evaluate(() => [state, underway, won])).toEqual(['over', false, true]);
            await expect(page.locator('#overlay-title')).toHaveText('Every picture is found');
            await expect(page.locator('#name-form')).toBeVisible();
        });

        test('the finished picture is seen before the card can be pressed', async ({ page }) => {
            await start(page);
            await solve(page);
            expect(await page.evaluate(() => getComputedStyle(overlay).pointerEvents)).toBe('none');
            await expect.poll(() => page.evaluate(() => getComputedStyle(overlay).opacity)).toBe('1');
            expect(await page.evaluate(() => getComputedStyle(overlay).pointerEvents)).toBe('auto');
        });
    });

    test.describe('undo and restart', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('undo takes back a whole stroke at a time, but not the slips', async ({ page }) => {
            await drag(page, 0, 3);
            await page.evaluate(() => toggleCross(24));
            expect(await board(page)).toBe(`####${'.'.repeat(20)}x`);
            await page.locator('#btn-undo').click();
            expect(await board(page)).toBe(`####${'.'.repeat(21)}`);
            await page.keyboard.press('Control+z');
            expect(await board(page)).toBe(EMPTY_5);
            expect(await page.evaluate(() => slips)).toBe(3);
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        });

        test('restart empties the board and can be undone', async ({ page }) => {
            await page.evaluate(() => { toggleFill(2); toggleCross(0); });
            await page.keyboard.press('r');
            expect(await board(page)).toBe(EMPTY_5);
            await page.keyboard.press('u');
            expect(await board(page)).toBe(`x.#${'.'.repeat(22)}`);
        });

        test('Ctrl+R is left to the browser', async ({ page }) => {
            const kept = await page.evaluate(() => {
                toggleFill(1);
                const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
                document.body.dispatchEvent(e);
                return [cells[1], e.defaultPrevented];
            });
            expect(kept).toEqual([1, false]);
        });
    });

    test.describe('mouse', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('click fills, right-click or Ctrl+click crosses, the middle button does nothing', async ({ page }) => {
            await page.mouse.click(...await at(page, 2));
            await page.mouse.click(...await at(page, 0), { button: 'right' });
            await page.keyboard.down('Control');
            await page.mouse.click(...await at(page, 4));
            await page.keyboard.up('Control');
            await page.mouse.click(...await at(page, 7), { button: 'middle' });
            expect(await board(page)).toBe(`x.#.x${'.'.repeat(20)}`);
        });

        test('a drag paints a run, even in one jump, and a right-drag crosses one', async ({ page }) => {
            await drag(page, 20, 24);
            await drag(page, 0, 15, { button: 'right' });
            expect(await board(page)).toBe('x....x....x....x....#####');
        });

        test('a drag keeps to the line it set out along', async ({ page }) => {
            await page.mouse.move(...await at(page, 20));
            await page.mouse.down();
            await page.mouse.move(...await at(page, 22));
            await page.mouse.move(...await at(page, 18));
            await page.mouse.up();
            expect(await board(page)).toBe(`${'.'.repeat(20)}####.`);
        });

        test('a drag changes only squares like the first', async ({ page }) => {
            await page.evaluate(() => { toggleCross(21); toggleFill(22); });
            await drag(page, 20, 24);
            expect(await board(page)).toBe(`${'.'.repeat(20)}#x###`);
            await drag(page, 20, 24);
            expect(await board(page)).toBe(`${'.'.repeat(20)}.x...`);
        });

        test('a drag that leaves the board paints to its edge', async ({ page }) => {
            await page.mouse.move(...await at(page, 22));
            await page.mouse.down();
            await page.mouse.move(5, (await at(page, 22))[1]);
            await page.mouse.up();
            expect(await board(page)).toBe(`${'.'.repeat(20)}###..`);
        });

        test('pressing the clues does nothing', async ({ page }) => {
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.click(box.x + 4, box.y + box.height - 20);
            await page.mouse.click(box.x + box.width - 20, box.y + 4);
            expect(await board(page)).toBe(EMPTY_5);
        });

        test('the cross tool swaps what a click does', async ({ page }) => {
            await page.locator('#btn-cross').click();
            await expect(page.locator('#btn-cross')).toHaveAttribute('aria-pressed', 'true');
            await page.mouse.click(...await at(page, 0));
            await page.locator('#btn-cross').click();
            await page.mouse.click(...await at(page, 2));
            expect(await board(page)).toBe(`x.#${'.'.repeat(22)}`);
        });

        test('a picture can be finished in the middle of a drag', async ({ page }) => {
            await page.evaluate(() => map.filled.forEach((f, i) => { if (f && i < 20) toggleFill(i); }));
            await drag(page, 20, 24);
            expect(await page.evaluate(() => [state, slips])).toEqual(['cleared', 0]);
            await page.locator('#btn-start').click();
            expect(await board(page)).toBe(EMPTY_5);
        });

        test('works at every size the board is drawn', async ({ page }) => {
            for (const n of [1, 7, 18]) {
                await page.evaluate((p) => startJourney(p), n);
                for (const [width, height] of [[1600, 1000], [420, 500], [900, 420]]) {
                    await page.setViewportSize({ width, height });
                    const last = await page.evaluate(() => { restartPicture(); return cells.length - 2; });
                    await page.mouse.click(...await at(page, last));
                    expect((await board(page)).indexOf('#'), `${n} at ${width}×${height}`).toBe(last);
                }
            }
        });
    });

    test.describe('keyboard', () => {
        test('arrows or WASD move; F, Space and Enter fill; X crosses', async ({ page }) => {
            await page.keyboard.press('Enter');
            await page.keyboard.press('ArrowRight'); // the first key only shows where it is
            await expect(page.locator('#live')).toHaveText('Row 1, column 1: empty. Row clue 1, column clue 1.');
            for (const key of ['ArrowRight', 'd', 'f', 's', 'Space', 'ArrowLeft', 'x', 'a', 'w', 'Enter']) await page.keyboard.press(key);
            expect(await board(page)).toBe(`#.#...x#${'.'.repeat(17)}`);
            await expect(page.locator('#live')).toHaveText('Row 1, column 1: filled. Row clue 1, column clue 1.');
        });

        test('Space on a tool works that tool, not the board', async ({ page }) => {
            await start(page);
            await page.evaluate(() => toggleFill(2));
            await page.locator('#btn-undo').focus();
            await page.keyboard.press('Space');
            expect(await board(page)).toBe(EMPTY_5);
        });

        test('a held key neither flickers a square nor presses the next card', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            await page.evaluate(() => { marker = cells.findIndex((c, i) => map.filled[i] && c !== FILLED); });
            for (let i = 0; i < 4; i++) await page.keyboard.down('Space');
            expect(await page.evaluate(() => [state, picture])).toEqual(['cleared', 1]);
        });

        test('Escape opens the menu, and the board is there on coming back', async ({ page }) => {
            await start(page);
            await page.evaluate(() => toggleFill(2));
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.keyboard.press('Enter');
            expect(await board(page)).toBe(`..#${'.'.repeat(22)}`);
            await expect(page.locator('#canvas')).toBeFocused();
        });
    });

    test('the board and tools fit any window without scrolling', async ({ page }) => {
        for (const n of [1, 7, 18]) {
            await start(page, n);
            for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [768, 1024], [360, 640], [320, 480], [640, 360]]) {
                await page.setViewportSize({ width, height });
                const where = `${n} at ${width}×${height}`;
                const fit = await page.evaluate(() => {
                    const box = canvas.getBoundingClientRect();
                    const tools = document.querySelector('.tools').getBoundingClientRect();
                    const doc = document.documentElement;
                    return {
                        side: Math.min(box.width, box.height),
                        skew: Math.abs(box.width / (map.size + map.left) - box.height / (map.size + map.top)),
                        scrolls: doc.scrollHeight > doc.clientHeight || doc.scrollWidth > doc.clientWidth,
                        inside: box.top >= 0 && box.left >= 0 && Math.max(box.bottom, tools.bottom) <= innerHeight && Math.max(box.right, tools.right) <= innerWidth,
                    };
                });
                expect(fit.scrolls, where).toBe(false);
                expect(fit.inside, where).toBe(true);
                expect(fit.skew, `${where}: squares are square`).toBeLessThan(0.2);
                expect(fit.side, where).toBeGreaterThan(Math.min(width, height, 700) * 0.5);
            }
        }
    });

    test('the clues fit beside every board', async ({ page }) => {
        const tight = await page.evaluate(() => PICTURES.filter((_, i) => {
            startJourney(i + 1);
            sharpen();
            const cell = canvas.width / (map.size + map.left);
            ctx.font = clueFont(cell);
            return map.rows.some((clue) => clueWidth(clue, cell) > map.left * cell)
                || map.cols.some((clue) => clue.length * CLUE_STEP > map.top);
        }).map((p) => p.name));
        expect(tight).toEqual([]);
    });

    test('the board is sharp from the next move when only the pixel ratio changes', async ({ page }) => {
        await start(page);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false });
        await page.evaluate(() => toggleFill(1));
        await expect.poll(() => page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(2, 1);
    });
});
