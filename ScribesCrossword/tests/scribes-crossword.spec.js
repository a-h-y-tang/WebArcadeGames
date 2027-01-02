// Playing a scroll: choosing, writing, checking, revealing, the keys and the screen.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, entryList, clue, read, chosen, notThe } = require('./helpers');

test.describe("Scribe's Crossword", () => {
    let errors;
    test.beforeEach(async ({ page }) => {
        errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        await open(page);
    });
    test.afterEach(() => expect(errors).toEqual([]));

    test.describe('the start', () => {
        test('the menu says what the game is, and starts it', async ({ page }) => {
            await expect(page).toHaveTitle("Scribe's Crossword");
            await expect(page.locator('#overlay-title')).toHaveText('Scribe’s Crossword');
            await expect(page.locator('#overlay-sub')).toContainText('Ezra 7:6');
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#words')).toHaveText('0/8');
            await expect(page.locator('#revealed')).toHaveText('0');
            await expect(page.locator('#canvas')).toBeFocused();
        });

        test('any scroll can be the first', async ({ page }) => {
            await expect(page.locator('#pick-name')).toHaveText('1. Two Tables of Stone');
            await expect(page.locator('#btn-prev')).toHaveAttribute('aria-disabled', 'true');
            for (let i = 0; i < 11; i++) await page.locator('#btn-next').click();
            await expect(page.locator('#pick-name')).toContainText('12. ');
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('12/12');
            expect(await page.evaluate(() => puzzle.cols)).toBe(13);
        });

        test('a visit does not bring the scroll of the last one back', async ({ page }) => {
            const seen = new Set();
            for (let i = 0; i < 4; i++) {
                await page.evaluate(() => localStorage.clear());
                await page.reload();
                await start(page);
                seen.add(JSON.stringify(await entryList(page)));
                await page.evaluate(() => { underway = false; });
            }
            expect(seen.size).toBe(4);
        });

        test('each word has a clue in its list, in order, and the first is chosen', async ({ page }) => {
            await start(page);
            const entries = await entryList(page);
            for (const dir of ['across', 'down']) {
                const mine = entries.filter((e) => e.dir === dir);
                await expect(page.locator(`#${dir}-list .clue`)).toHaveText(mine.map((e) => `${e.num}${e.clue} (${e.len})`));
            }
            const [first] = entries;
            await expect(page.locator('#clue-text')).toHaveText(`${first.num} ${first.dir}: ${first.clue} (${first.len})`);
            await expect(clue(page, first)).toHaveClass(/active/);
        });
    });

    test.describe('choosing', () => {
        test.beforeEach(({ page }) => start(page));

        /** A cell where two words cross. */
        const crossing = (page) => page.evaluate(() => letterCells().find(({ r, c }) => entryAt(r, c, 'across') && entryAt(r, c, 'down')));

        test('a click chooses a cell, and a second turns the direction, as Space does', async ({ page }) => {
            const { r, c } = await crossing(page);
            await page.evaluate(() => hopEntry(1));
            await page.mouse.click(...await at(page, r, c));
            const first = await chosen(page);
            expect([first.r, first.c]).toEqual([r, c]);
            await page.mouse.click(...await at(page, r, c));
            expect((await chosen(page)).dir).not.toBe(first.dir);
            await page.keyboard.press('Space');
            expect((await chosen(page)).dir).toBe(first.dir);
        });

        test('a click on bare desk does nothing', async ({ page }) => {
            const blank = await page.evaluate(() => {
                const { top, left, height, width } = puzzle.bounds;
                for (let r = top; r < top + height; r++) for (let c = left; c < left + width; c++) if (!puzzle.grid[r][c]) return [r, c];
                return null;
            });
            const before = await chosen(page);
            await page.mouse.click(...await at(page, ...blank));
            expect(await chosen(page)).toEqual(before);
        });

        test('a clue goes to the start of its word', async ({ page }) => {
            const e = (await entryList(page)).at(-1);
            await clue(page, e).click();
            expect(await chosen(page)).toEqual({ r: e.r, c: e.c, dir: e.dir });
            await expect(clue(page, e)).toHaveClass(/active/);
            await expect(page.locator('.clue.active')).toHaveCount(1);
            await expect(page.locator('#canvas')).toBeFocused();
        });

        test('Tab and Shift+Tab, and the arrows beside the clue, go from word to word', async ({ page }) => {
            const entries = await entryList(page);
            const here = async () => { const s = await chosen(page); return entries.findIndex((e) => e.r === s.r && e.c === s.c && e.dir === s.dir); };
            await page.keyboard.press('Tab');
            expect(await here()).toBe(1);
            await page.keyboard.press('Shift+Tab');
            expect(await here()).toBe(0);
            await page.locator('#btn-clue-prev').click();
            expect(await here()).toBe(entries.length - 1);
            await page.locator('#btn-clue-next').click();
            expect(await here()).toBe(0);
            await page.locator('#btn-clue-prev').click();
            expect(await here()).toBe(entries.length - 1);
        });

        test('arrows go from cell to cell, over bare desk, and stop at the edge', async ({ page }) => {
            const e = (await entryList(page)).find((x) => x.dir === 'across');
            await clue(page, e).click();
            await page.keyboard.press('ArrowRight');
            expect(await chosen(page)).toMatchObject({ r: e.r, c: e.c + 1 });
            await page.keyboard.press('ArrowLeft');
            expect(await chosen(page)).toMatchObject({ r: e.r, c: e.c });
            for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft');
            const leftmost = await page.evaluate((r) => puzzle.grid[r].findIndex(Boolean), e.r);
            expect(await chosen(page)).toMatchObject({ r: e.r, c: leftmost });
        });
    });

    test.describe('writing', () => {
        test.beforeEach(({ page }) => start(page));

        test('letters go along the word and stop at its end', async ({ page }) => {
            const e = (await entryList(page))[0];
            await page.keyboard.type(`${e.answer.toLowerCase()}zz`);
            expect(await read(page, e)).toBe(e.answer);
            await expect(page.locator('#words')).toHaveText('1/8');
            await expect(page.locator('#status')).toContainText('7 to go');
            await expect(clue(page, e)).toHaveClass(/done/);
        });

        test('only letters are written, and never with Ctrl', async ({ page }) => {
            const [e] = await entryList(page);
            await page.keyboard.type('4-é');
            await page.keyboard.press('Control+a');
            expect(await read(page, e)).toBe('-'.repeat(e.len));
        });

        test('a key held down writes one letter', async ({ page }) => {
            const [e] = await entryList(page);
            for (let i = 0; i < 4; i++) await page.keyboard.down('q');
            expect(await read(page, e)).toBe(`Q${'-'.repeat(e.len - 1)}`);
        });

        test('Backspace rubs out the letter it is on, and then the one before', async ({ page }) => {
            const [e] = await entryList(page);
            await page.keyboard.type('QX');
            await page.keyboard.press('Backspace');
            expect(await read(page, e)).toBe(`Q${'-'.repeat(e.len - 1)}`);
            await page.keyboard.press('Backspace');
            expect(await read(page, e)).toBe('-'.repeat(e.len));
            expect(await chosen(page)).toEqual({ r: e.r, c: e.c, dir: e.dir });
        });

        test('the keys on the screen write and rub out', async ({ page }) => {
            const [e] = await entryList(page);
            const keys = await page.locator('#keyboard .key').evaluateAll((els) => els.map((el) => el.dataset.key));
            expect(keys.sort()).toEqual([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'back']);
            for (const ch of e.answer.slice(0, 2)) await page.locator(`.key[data-key="${ch}"]`).click();
            expect(await read(page, e)).toBe(e.answer.slice(0, 2).padEnd(e.len, '-'));
            await page.locator('.key[data-key="back"]').click();
            expect(await read(page, e)).toBe(e.answer[0].padEnd(e.len, '-'));
        });

        test('a full scroll with a mistake on it says so', async ({ page }) => {
            await solve(page, 1);
            const ch = await page.evaluate(() => puzzle.grid[selection.r][selection.c]);
            await page.keyboard.press(notThe(ch));
            await expect(page.locator('#status')).toContainText('something is not right');
            expect(await page.evaluate(() => state)).toBe('playing');
        });
    });

    test.describe('check, reveal, clear and new', () => {
        test.beforeEach(({ page }) => start(page));

        test('Check marks wrong letters until they are changed, and mends nothing', async ({ page }) => {
            const [e] = await entryList(page);
            const wrong = notThe(e.answer[0]);
            await page.keyboard.press('Enter');
            await expect(page.locator('#status')).toContainText('Nothing is written');
            await page.keyboard.type(wrong + e.answer[1]);
            await page.locator('#btn-check').click();
            await expect(page.locator('#status')).toContainText('1 letter is not right');
            expect(await page.evaluate(() => [...wrong].length)).toBe(1);
            expect((await read(page, e)).slice(0, 2)).toBe(wrong + e.answer[1]);
            await clue(page, e).click();
            await page.keyboard.type(e.answer[0]);
            expect(await page.evaluate(() => [...wrong].length)).toBe(0);
            await page.keyboard.press('Enter');
            await expect(page.locator('#status')).toContainText('right so far');
        });

        test('Check costs care for each mistake it finds, but not twice for the same one', async ({ page }) => {
            const [e] = await entryList(page);
            await page.keyboard.type(notThe(e.answer[0]));
            for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
            expect(await page.evaluate(() => mistakes)).toBe(1);
        });

        test('Reveal writes the right letter for good', async ({ page }) => {
            const [e] = await entryList(page);
            await page.locator('#btn-reveal').click();
            expect((await read(page, e))[0]).toBe(e.answer[0]);
            await expect(page.locator('#revealed')).toHaveText('1');
            await clue(page, e).click();
            await page.keyboard.press('Backspace');
            await page.keyboard.type(notThe(e.answer[0]) + e.answer[1]);
            expect((await read(page, e)).slice(0, 2)).toBe(e.answer.slice(0, 2));
        });

        test('Reveal goes on to the next letter needed, and is free when there is none', async ({ page }) => {
            const [e] = await entryList(page);
            for (let i = 0; i < e.len + 2; i++) await page.keyboard.press('?');
            expect(await read(page, e)).toBe(e.answer);
            await expect(page.locator('#revealed')).toHaveText(String(e.len));
            await expect(page.locator('#status')).toContainText('right already');
        });

        test('Clear asks first, and keeps the revealed letters', async ({ page }) => {
            const [e] = await entryList(page);
            await page.keyboard.press('?');
            await page.keyboard.type(`${e.answer[1]}`);
            await page.locator('#btn-clear').click();
            expect((await read(page, e)).slice(0, 2)).toBe(e.answer.slice(0, 2));
            await expect(page.locator('#status')).toContainText('again');
            await page.locator('#btn-clear').click();
            expect(await read(page, e)).toBe(e.answer[0].padEnd(e.len, '-'));
            await expect(page.locator('#revealed')).toHaveText('1');
        });

        test('a double click is not an answer to the question', async ({ page }) => {
            const [e] = await entryList(page);
            await page.keyboard.type('Q');
            for (const id of ['#btn-clear', '#btn-new-scroll']) await page.locator(id).dblclick();
            expect(await read(page, e)).toBe('Q'.padEnd(e.len, '-'));
        });

        test('New asks first if letters have been revealed', async ({ page }) => {
            const before = await entryList(page);
            await page.keyboard.press('?');
            await page.locator('#btn-new-scroll').click();
            expect(await entryList(page)).toEqual(before);
        });

        test('anything else done after Clear asks takes the question back', async ({ page }) => {
            const [e] = await entryList(page);
            await page.keyboard.type('Q');
            await page.locator('#btn-clear').click();
            await page.keyboard.type('X');
            await page.locator('#btn-clear').click();
            expect((await read(page, e)).slice(0, 2)).toBe('QX');
        });

        test('New gives another scroll of the same kind, asking first if this one is begun', async ({ page }) => {
            const before = await entryList(page);
            await page.locator('#btn-new-scroll').click();
            const second = await entryList(page);
            expect(second).not.toEqual(before);
            expect(second).toHaveLength(8);
            await page.keyboard.type('Q');
            await page.locator('#btn-new-scroll').click();
            expect(await entryList(page)).toEqual(second);
            await page.locator('#btn-new-scroll').click();
            expect(await entryList(page)).not.toEqual(second);
            expect(await page.evaluate(() => letters.flat().join(''))).toBe('');
        });
    });

    test.describe('keys and the screen reader', () => {
        test.beforeEach(({ page }) => start(page));

        test('the cell, its clue and what was done are read out', async ({ page }) => {
            const [e] = await entryList(page);
            const live = page.locator('#live');
            await expect(live).toHaveText(`${e.num} ${e.dir}: ${e.clue} (${e.len}). Letter 1 of ${e.len}, empty.`);
            await page.keyboard.press('?');
            await expect(live).toContainText('A letter from the scribe');
            await clue(page, e).click();
            await expect(live).toContainText(`Letter 1 of ${e.len}, ${e.answer[0]}, revealed.`);
        });

        test('Escape opens the menu and the journey goes on from there', async ({ page }) => {
            const [e] = await entryList(page);
            await page.keyboard.type('Q');
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.keyboard.type('x');
            await page.keyboard.press('Enter');
            expect(await read(page, e)).toBe('Q'.padEnd(e.len, '-'));
            await expect(page.locator('#canvas')).toBeFocused();
        });

        test('Tab leaves the grid after the last word, so that every button can be reached', async ({ page }) => {
            const reached = new Set();
            for (let i = 0; i < 70; i++) {
                await page.keyboard.press('Tab');
                reached.add(await page.evaluate(() => document.activeElement.id));
            }
            for (const id of ['btn-check', 'btn-reveal', 'btn-clear', 'btn-new-scroll', 'btn-menu']) expect([...reached]).toContain(id);
        });

        test('Tab goes on through the buttons once one has the focus', async ({ page }) => {
            await page.locator('#btn-check').focus();
            const before = await chosen(page);
            await page.keyboard.press('Tab');
            await expect(page.locator('#btn-reveal')).toBeFocused();
            await page.keyboard.press('Space');
            await expect(page.locator('#revealed')).toHaveText('1');
            expect((await chosen(page)).dir).toBe(before.dir);
        });

        test('a key pressed early does nothing to the card that opens', async ({ page }) => {
            await solve(page, 1);
            const ch = await page.evaluate(() => puzzle.grid[selection.r][selection.c]);
            await page.keyboard.press(ch);
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => state)).toBe('cleared');
            await expect(page.locator('#overlay-title')).toBeVisible();
        });
    });

    test.describe('the screen', () => {
        test('wrong, revealed and chosen are told by shape as well as colour', async ({ page }) => {
            await start(page);
            const strokes = () => page.evaluate(() => {
                let n = 0;
                const real = ctx.lineTo;
                ctx.lineTo = (...a) => { n++; return real.apply(ctx, a); };
                draw();
                ctx.lineTo = real;
                return n;
            });
            const plain = await strokes();
            await page.evaluate(() => { writeLetter(puzzle.grid[selection.r][selection.c] === 'Q' ? 'X' : 'Q'); check(); });
            expect(await strokes()).toBeGreaterThan(plain);
        });

        test('everything fits any window without scrolling, and every cell can be reached', async ({ page }) => {
            await start(page, 12);
            for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [768, 1024], [390, 664], [360, 640], [320, 480], [640, 360], [568, 320], [280, 653], [412, 400]]) {
                await page.setViewportSize({ width, height });
                await page.waitForTimeout(60);
                const where = `${width}×${height}`;
                const fit = await page.evaluate(() => {
                    const doc = document.documentElement;
                    const out = [canvas, ...document.querySelectorAll('#play button, .hud strong, #clue-text')]
                        .filter((el) => el.offsetWidth && !el.closest('#clues'))
                        .filter((el) => { const b = el.getBoundingClientRect(); return b.top < -0.5 || b.left < -0.5 || b.bottom > innerHeight + 0.5 || b.right > innerWidth + 0.5; });
                    return {
                        scrolls: doc.scrollHeight > doc.clientHeight || doc.scrollWidth > doc.clientWidth,
                        out: out.map((el) => el.id || el.textContent),
                        cell: cellCentre(1, 1).x - cellCentre(1, 0).x,
                        clipped: byId('clue-text').scrollHeight > byId('clue-text').clientHeight + 1,
                    };
                });
                expect(fit, where).toMatchObject({ scrolls: false, out: [], clipped: false });
                expect(fit.cell, where).toBeGreaterThanOrEqual(28);
                // Each word comes into view as it is chosen, and a click finds its first cell.
                for (const e of await entryList(page)) {
                    await page.evaluate(({ r, c, dir }) => go(() => select(r, c, dir)), e);
                    const [x, y] = await at(page, e.r, e.c);
                    const box = await page.locator('#canvas').boundingBox();
                    expect(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height, `${e.answer} at ${where}`).toBe(true);
                }
            }
        });

        test('the line round the scroll covers none of it', async ({ page }) => {
            await start(page, 9);
            await page.keyboard.press('Tab');
            const [gap, line] = await page.evaluate(() => {
                const [inner, outer] = [canvas, byId('stage')].map((el) => el.getBoundingClientRect());
                const { outlineOffset, outlineWidth } = getComputedStyle(canvas);
                return [Math.min(inner.top - outer.top, inner.left - outer.left), [parseFloat(outlineOffset), parseFloat(outlineWidth)]];
            });
            expect(line[0]).toBeGreaterThanOrEqual(0);
            expect(gap).toBeGreaterThanOrEqual(line[0] + line[1]);
        });

        test('the list of clues closes if the window grows to have it always there', async ({ page }) => {
            await page.setViewportSize({ width: 768, height: 1024 });
            await start(page);
            const [e] = await entryList(page);
            await page.locator('#btn-clues').click();
            await page.keyboard.type('Q');
            expect(await read(page, e)).toBe('-'.repeat(e.len));
            for (let i = 0; i < 30; i++) {
                await page.keyboard.press('Tab');
                expect(await page.evaluate(() => Boolean(document.activeElement.closest('.foot, .hud, #stage')))).toBe(false);
            }
            await page.setViewportSize({ width: 1024, height: 768 });
            await expect(page.locator('#play')).not.toHaveClass(/listing/);
            await page.keyboard.type('Q');
            expect((await read(page, e))[0]).toBe('Q');
        });

        test('Escape closes the list of clues before it opens the menu', async ({ page }) => {
            await page.setViewportSize({ width: 390, height: 664 });
            await start(page);
            await page.locator('#btn-clues').click();
            await page.keyboard.press('Escape');
            await expect(page.locator('#clues')).toBeHidden();
            await expect(page.locator('#canvas')).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(page.locator('#overlay')).toBeVisible();
        });

        test('the longest clue fits its line on the narrowest phones', async ({ page }) => {
            await start(page);
            for (const [width, height] of [[320, 480], [360, 640], [375, 667], [390, 664], [568, 320], [280, 653]]) {
                await page.setViewportSize({ width, height });
                const clipped = await page.evaluate(() => WORD_BANK.filter(([answer, text]) => {
                    byId('clue-text').textContent = `20 across: ${text} (${answer.length})`;
                    return byId('clue-text').scrollHeight > byId('clue-text').clientHeight + 1;
                }).map(([answer]) => answer));
                expect(clipped, `${width}×${height}`).toEqual([]);
            }
        });

        test('no cell moves from under the finger that taps it', async ({ page }) => {
            await page.setViewportSize({ width: 320, height: 568 });
            await start(page, 12);
            await page.waitForTimeout(60);
            const cells = await page.evaluate(() => letterCells().filter(({ r, c }) => entryAt(r, c, 'across') && entryAt(r, c, 'down')));
            for (const { r, c } of cells) {
                await page.evaluate(([row, col]) => { panTo(row - view.rows + 1, col - view.cols + 1); draw(); }, [r, c]);
                const [x, y] = await at(page, r, c);
                await page.mouse.click(x, y);
                const { dir } = await chosen(page);
                await page.mouse.click(x, y);
                expect(await chosen(page)).toEqual({ r, c, dir: dir === 'across' ? 'down' : 'across' });
            }
        });

        test('a drag moves a grid that is larger than its window, and chooses nothing', async ({ page }) => {
            await start(page, 12);
            await page.setViewportSize({ width: 320, height: 480 });
            await page.waitForTimeout(60);
            await page.evaluate(() => go(() => hopEntry(-1)));
            const before = await chosen(page);
            const from = await page.evaluate(() => ({ ...view }));
            expect(from.rows).toBeLessThan(await page.evaluate(() => puzzle.bounds.height));
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + 100, box.y + 20);
            await page.mouse.down();
            await page.mouse.move(box.x + 100, box.y + 140, { steps: 6 });
            await page.mouse.up();
            const to = await page.evaluate(() => ({ ...view }));
            expect(to.top).toBeLessThan(from.top);
            expect(await chosen(page)).toEqual(before);
        });

        test('the picture is as sharp as the screen', async ({ page }) => {
            await start(page);
            const cdp = await page.context().newCDPSession(page);
            await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false });
            await page.evaluate(() => go(() => writeLetter('Q')));
            await expect.poll(() => page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(2, 1);
        });
    });
});
