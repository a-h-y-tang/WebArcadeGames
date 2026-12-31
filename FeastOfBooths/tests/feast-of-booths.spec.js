// Playing with a mouse and a keyboard, and what each camp pays.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, booths, sand, useBoard } = require('./helpers');

// Two palms, two booths, and room to be wrong in.
const SMALL = ['PB..', '....', '....', '..BP'];

test.describe('Feast of Booths', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu, with the rules and the verse', async ({ page }) => {
            await expect(page).toHaveTitle('Feast of Booths');
            await expect(page.locator('h1')).toHaveText('Feast of Booths');
            await expect(page.locator('#overlay-sub')).toContainText('Leviticus 23:42');
            for (const word of ['palm', 'booth', 'touch', 'numbers']) await expect(page.locator('#overlay-detail')).toContainText(word);
            await expect(page.locator('#btn-scores')).toBeVisible();
        });

        test('Enter starts a journey in the first camp', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#status')).toContainText('Succoth');
            expect(await page.evaluate(() => [state, cellsWith(marks, EMPTY).length === size * size])).toEqual(['playing', true]);
        });

        test('nothing can be pitched behind the menu', async ({ page }) => {
            await page.evaluate(() => { for (let c = 0; c < size; c++) cycleCell(0, c); giveHint(); });
            expect(await booths(page)).toEqual([]);
        });
    });

    test.describe('squares', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, ...SMALL); });

        test('a click goes booth, sand, open', async ({ page }) => {
            const seen = [];
            for (let i = 0; i < 3; i++) {
                await page.mouse.click(...await at(page, [1, 1]));
                seen.push(await page.evaluate(() => marks[1][1]));
            }
            expect(seen).toEqual([1, 2, 0]);
        });

        test('a right-click, or Ctrl+click, goes the other way', async ({ page }) => {
            await page.mouse.click(...await at(page, [1, 1]), { button: 'right' });
            await page.keyboard.down('Control');
            await page.mouse.click(...await at(page, [1, 3]));
            await page.keyboard.up('Control');
            expect(await sand(page)).toEqual([[1, 1], [1, 3]]);
            await page.mouse.click(...await at(page, [1, 1]), { button: 'right' });
            expect(await booths(page)).toEqual([[1, 1]]);
        });

        test('a palm cannot be marked', async ({ page }) => {
            await page.mouse.click(...await at(page, [0, 0]));
            await page.mouse.click(...await at(page, [0, 0]), { button: 'right' });
            expect([await booths(page), await sand(page)]).toEqual([[], []]);
        });

        test('the middle button does nothing, nor does a press that slides to another square', async ({ page }) => {
            await page.mouse.click(...await at(page, [1, 1]), { button: 'middle' });
            await page.mouse.move(...await at(page, [1, 1]));
            await page.mouse.down();
            await page.mouse.move(...await at(page, [1, 2]));
            await page.mouse.up();
            expect([await booths(page), await sand(page)]).toEqual([[], []]);
        });

        test('a number sweeps the rest of its line once its booths are up', async ({ page }) => {
            await page.mouse.click(...await at(page, [0, -1]));
            await expect(page.locator('#status')).toHaveText('Row 1 still needs 1 booth.');
            expect(await sand(page)).toEqual([]);
            await page.mouse.click(...await at(page, [0, 1]));
            await page.mouse.click(...await at(page, [0, -1]));
            expect(await sand(page)).toEqual([[0, 2], [0, 3]]);
            await page.mouse.click(...await at(page, [-1, 0]));
            expect(await sand(page)).toEqual([[0, 2], [0, 3], [1, 0], [2, 0], [3, 0]]);
            await page.keyboard.press('u');
            expect(await sand(page)).toEqual([[0, 2], [0, 3]]);
        });

        test('works at every size the board is drawn', async ({ page }) => {
            for (const [width, height] of [[1600, 1000], [420, 500], [900, 420]]) {
                await page.setViewportSize({ width, height });
                await page.evaluate(() => restartCamp());
                await page.mouse.click(...await at(page, [2, 3]));
                expect(await booths(page), `${width}×${height}`).toEqual([[2, 3]]);
            }
        });
    });

    test.describe('what the status says', () => {
        const status = (page) => page.locator('#status');

        test('booths that touch, stand alone, or are too many', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await page.evaluate(() => { cycleCell(1, 1); });
            await expect(status(page)).toHaveText('A booth must stand beside a palm.');
            await page.evaluate(() => { cycleCell(1, 2); });
            await expect(status(page)).toHaveText('2 booths touch. Give each one room.');
            await page.evaluate(() => { restartCamp(); cycleCell(1, 0); });
            await expect(status(page)).toHaveText('Too many booths for the number of a row or column.');
        });

        test('every number right, but a palm left without a booth', async ({ page }) => {
            // Each booth put up is beside the palm at the top; the palm below has none.
            await useBoard(page, '....', 'BP..', '....', 'PB..');
            await page.evaluate(() => {
                puzzle.rowClue = [1, 0, 1, 0];
                puzzle.colClue = [0, 2, 0, 0];
                cycleCell(0, 1);
                cycleCell(2, 1);
            });
            await expect(status(page)).toHaveText('Every number is right, but a palm has no booth of its own.');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('counts the booths left', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await expect(page.locator('#booths-left')).toHaveText('2');
            await page.evaluate(() => cycleCell(0, 1));
            await expect(page.locator('#booths-left')).toHaveText('1');
        });
    });

    test.describe('finishing a camp', () => {
        test('the last booth finishes it, and pays 100 a booth', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            expect(await page.evaluate(() => state)).toBe('playing');
            await solve(page);
            expect(await page.evaluate(() => [state, score === cellsWith(puzzle.solution, BOOTH).length * 100])).toEqual(['cleared', true]);
            await expect(page.locator('#overlay-title')).toHaveText('Succoth is ready for the feast');
            await expect(page.locator('#overlay-sub')).toContainText('Numbers 33:5');
        });

        test('going through a booth to reach sand is free, and so is taking a booth straight back', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await page.evaluate(() => {
                cycleCell(1, 1); cycleCell(1, 1);
                cycleCell(2, 2); undo();
                cycleCell(2, 2); cycleCell(2, 2); cycleCell(2, 2);
            });
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(200);
        });

        test('a restart straight after a booth is free too', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await page.evaluate(() => { cycleCell(1, 1); restartCamp(); });
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(200);
        });

        test('a booth left standing when the player goes on costs 10, and half is always paid', async ({ page }) => {
            const pay = async (extra) => {
                await useBoard(page, ...SMALL);
                await page.evaluate((n) => {
                    for (let i = 0; i < n; i++) {
                        cycleCell(1, 1);
                        cycleCell(2, 1); cycleCell(2, 1); cycleCell(2, 1); // on to another square and back
                        cycleCell(1, 1); cycleCell(1, 1);
                    }
                }, extra);
                await solve(page);
                return page.evaluate(() => score);
            };
            expect(await pay(3)).toBe(170);
            expect(await pay(60)).toBe(100);
        });

        test('a hint costs 100', async ({ page }) => {
            await start(page);
            await page.evaluate(() => giveHint());
            await solve(page);
            expect(await page.evaluate(() => score - cellsWith(puzzle.solution, BOOTH).length * 100)).toBe(-100);
        });

        test('the button, or N, goes on to the next camp with the score', async ({ page }) => {
            await start(page);
            await solve(page);
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/12');
            await solve(page);
            await page.keyboard.press('n');
            expect(await page.evaluate(() => [camp, state, cellsWith(marks, BOOTH).length, score > 1000])).toEqual([3, 'playing', 0, true]);
        });

        test('the finished camp is seen before the card can be pressed', async ({ page }) => {
            await start(page);
            await solve(page);
            const shown = () => page.evaluate(() => [getComputedStyle(overlay).opacity, getComputedStyle(overlay).pointerEvents]);
            expect(await shown()).toEqual(['0', 'none']);
            await expect.poll(shown).toEqual(['1', 'auto']);
        });

        test('nothing changes once it is finished', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await solve(page);
            await page.evaluate(() => { cycleCell(1, 1); undo(); restartCamp(); giveHint(); });
            expect(await booths(page)).toEqual([[0, 1], [3, 2]]);
        });
    });

    test.describe('undo and restart', () => {
        test.beforeEach(async ({ page }) => { await useBoard(page, ...SMALL); });

        test('undo takes back one move at a time', async ({ page }) => {
            await page.evaluate(() => { cycleCell(1, 1); cycleCell(2, 3, true); });
            await page.locator('#btn-undo').click();
            expect([await booths(page), await sand(page)]).toEqual([[[1, 1]], []]);
            await page.keyboard.press('Control+z');
            expect(await booths(page)).toEqual([]);
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        });

        test('restart clears the camp, keeps booths from hints, and can be undone', async ({ page }) => {
            await page.evaluate(() => { giveHint(); });
            const [given] = await booths(page);
            await page.evaluate(() => { cycleCell(1, 3); });
            const before = await page.evaluate(() => JSON.stringify(marks));
            await page.locator('#btn-restart').click();
            expect([await booths(page), await sand(page)]).toEqual([[given], []]);
            await page.keyboard.press('u');
            expect(await page.evaluate(() => JSON.stringify(marks))).toBe(before);
        });

        test('Ctrl+R is left to the browser', async ({ page }) => {
            expect(await page.evaluate(() => {
                cycleCell(1, 1);
                const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
                document.body.dispatchEvent(e);
                return [cellsWith(marks, BOOTH).length, e.defaultPrevented];
            })).toEqual([1, false]);
        });
    });

    test.describe('hints', () => {
        test('pitch one right booth, sweep around it, say why, and leave it there', async ({ page }) => {
            await start(page);
            await page.locator('#btn-hint').click();
            const [[r, c], ...more] = await booths(page);
            expect(more).toEqual([]);
            const found = await page.evaluate(([y, x]) => ({
                right: puzzle.solution[y][x] === BOOTH,
                swept: neighbours8(y, x, size).filter(([a, b]) => !puzzle.trees[a][b]).every(([a, b]) => marks[a][b] === SAND),
            }), [r, c]);
            expect(found).toEqual({ right: true, swept: true });
            await expect(page.locator('#status')).toContainText(`Row ${r + 1}, column ${c + 1}:`);
            await page.evaluate(([y, x]) => cycleCell(y, x), [r, c]);
            expect(await booths(page)).toEqual([[r, c]]);
        });

        test('the reason given can be seen on the board', async ({ page }) => {
            const unseen = await page.evaluate(() => {
                const out = [];
                for (let n = 1; n <= CAMPS.length; n++) {
                    startJourney(n);
                    while (state === 'playing') {
                        const { kind, line, palm } = giveHint();
                        const open = ([r, c]) => !puzzle.trees[r][c] && marks[r][c] === EMPTY && neighbours4(r, c, size).some(([a, b]) => puzzle.trees[a][b]);
                        if (kind === 'palm' && neighbours4(...palm, size).some(open)) out.push([n, kind]);
                        // At most the line's other booths, not found yet, are open.
                        if (kind === 'line') {
                            const cells = lineCells(line, size);
                            const need = line.row ? puzzle.rowClue[line.index] : puzzle.colClue[line.index];
                            const have = cells.filter(([r, c]) => marks[r][c] === BOOTH).length;
                            if (cells.filter(open).length !== need - have) out.push([n, kind]);
                        }
                    }
                }
                return out;
            });
            expect(unseen).toEqual([]);
        });

        test('take away what is wrong before giving anything', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await page.evaluate(() => { cycleCell(0, 1); cycleCell(1, 3); cycleCell(3, 2, true); });
            await page.locator('#btn-hint').click();
            expect([await booths(page), await sand(page)]).toEqual([[[0, 1]], []]);
            await expect(page.locator('#status')).toHaveText('Something was not right, and has been taken away.');
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        });
    });

    test.describe('fresh camps', () => {
        for (const [i, name, side] of [[0, 'Small', 8], [1, 'Middle', 10], [2, 'Large', 12]]) {
            test(`the ${name} button deals a new ${side}×${side} camp each time`, async ({ page }) => {
                await page.locator('#fresh button').nth(i).click();
                expect(await page.evaluate(() => [mode, state, size])).toEqual(['fresh', 'playing', side]);
                const first = await page.evaluate(() => JSON.stringify(puzzle));
                await solve(page);
                await expect(page.locator('#overlay-title')).toHaveText('The camp is ready for the feast');
                await page.locator('#btn-start').click();
                expect(await page.evaluate(() => [mode, state, size])).toEqual(['fresh', 'playing', side]);
                expect(await page.evaluate(() => JSON.stringify(puzzle))).not.toBe(first);
            });
        }

        test('are not the same ones at every visit', async ({ page }) => {
            const deal = () => page.evaluate(() => { startFresh(0); return JSON.stringify(puzzle); });
            const first = await deal();
            await page.reload();
            expect(await deal()).not.toBe(first);
        });

        test('pay nothing, open nothing, and leave the journey as it was', async ({ page }) => {
            await start(page, 1);
            await solve(page);
            await page.evaluate(() => nextCamp());
            await page.evaluate(() => { const [r, c] = cellsWith(puzzle.solution, BOOTH)[0]; cycleCell(r, c); });
            const was = await page.evaluate(() => [camp, score, JSON.stringify(marks)]);
            await page.keyboard.press('Escape');
            await page.locator('#fresh button').first().click();
            await expect(page.locator('#score')).toHaveText('–');
            await solve(page);
            await page.locator('#btn-home').click();
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [camp, score, JSON.stringify(marks)])).toEqual(was);
            expect(await page.evaluate(() => [loadScores(), reached])).toEqual([[], 2]);
        });

        test('are not drawn as finished after a journey has been won', async ({ page }) => {
            const frame = () => page.evaluate(() => {
                draw(null, null);
                return [...ctx.getImageData(Math.round((STRIP + size / 2) * cellWidth()), Math.round(STRIP * cellWidth()), 1, 1).data];
            });
            await page.evaluate(() => startFresh(0));
            const plain = await frame();
            await start(page, 12);
            await solve(page);
            await page.evaluate(() => { goHome(); startFresh(0); });
            expect(await frame()).toEqual(plain);
        });

        test('with no journey, the menu still starts one', async ({ page }) => {
            await page.locator('#fresh button').nth(2).click();
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Start Journey');
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('1/12');
            expect(await page.evaluate(() => [mode, score])).toEqual(['journey', 0]);
        });
    });

    test.describe('keyboard', () => {
        test('arrows move, Space goes one way and X the other', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await page.keyboard.press('ArrowRight'); // the first key only shows where it is
            await expect(page.locator('#live')).toHaveText('Row 1, column 1: palm. Row has 0 of 1, column 0 of 0.');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Space');
            await expect(page.locator('#live')).toHaveText('Row 1, column 2: booth. Row has 1 of 1, column 1 of 1.');
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('x');
            await expect(page.locator('#live')).toContainText('Row 2, column 2: sand.');
            await page.keyboard.press('ArrowUp');
            await page.keyboard.press('s'); // sweeps the row and the column, both complete
            expect(await sand(page)).toEqual([[0, 2], [0, 3], [1, 1], [2, 1], [3, 1]]);
        });

        test('Space on a tool button works that button, not the board', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await page.evaluate(() => cycleCell(1, 1));
            await page.locator('#btn-undo').focus();
            await page.keyboard.press('Space');
            expect(await booths(page)).toEqual([]);
        });

        test('a held key does not flicker a booth or press the next screen', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            await page.evaluate(() => { marker = cellsWith(puzzle.solution, BOOTH).find(([r, c]) => marks[r][c] !== BOOTH); });
            for (let i = 0; i < 4; i++) await page.keyboard.down('Space');
            expect(await page.evaluate(() => [state, camp])).toEqual(['cleared', 1]);
        });

        test('Escape opens the menu and the journey goes on from there', async ({ page }) => {
            await useBoard(page, ...SMALL);
            await page.evaluate(() => cycleCell(1, 1));
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.keyboard.press('Enter');
            expect(await booths(page)).toEqual([[1, 1]]);
        });
    });

    test('the board and tools fit any window without scrolling', async ({ page }) => {
        await start(page, 12);
        for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [768, 1024], [360, 640], [320, 480], [640, 360]]) {
            await page.setViewportSize({ width, height });
            const where = `${width}×${height}`;
            const fit = await page.evaluate(() => {
                const box = canvas.getBoundingClientRect();
                const tools = document.querySelector('.tools').getBoundingClientRect();
                const doc = document.documentElement;
                return {
                    side: Math.min(box.width, box.height),
                    scrolls: doc.scrollHeight > doc.clientHeight || doc.scrollWidth > doc.clientWidth,
                    inside: box.top >= 0 && box.left >= 0 && Math.max(box.bottom, tools.bottom) <= innerHeight && Math.max(box.right, tools.right) <= innerWidth,
                };
            });
            expect(fit.scrolls, where).toBe(false);
            expect(fit.inside, where).toBe(true);
            expect(fit.side, where).toBeGreaterThan(Math.min(width, height) * 0.5);
        }
    });

    test('the board is drawn sharply on a dense screen', async ({ page }) => {
        await start(page);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false });
        await page.evaluate(() => cycleCell(...cellsWith(puzzle.solution, BOOTH)[0]));
        await expect.poll(() => page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(2, 1);
    });
});
