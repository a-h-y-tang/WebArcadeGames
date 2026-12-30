// The rules, and playing with a mouse and a keyboard.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, useBoard } = require('./helpers');

const lampList = (page) => page.evaluate(() => [...lamps].sort((a, b) => a - b));
const markList = (page) => page.evaluate(() => [...marks].sort((a, b) => a - b));

test.describe('Light Up', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu', async ({ page }) => {
            await expect(page).toHaveTitle('Light Up');
            await expect(page.locator('#overlay-title')).toHaveText('Light Up');
            await expect(page.locator('#overlay-sub')).toContainText('Matthew 5:15');
            await expect(page.locator('#overlay-detail')).toContainText('every square');
            await expect(page.locator('#btn-scores')).toBeVisible();
            expect(await page.evaluate(() => state)).toBe('menu');
        });

        test('the button or Enter starts a journey in the first room', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('1/12');
            expect(await page.evaluate(() => [state, size, lamps.size])).toEqual(['playing', 7, 0]);
        });

        test('no lamp can be set behind the menu', async ({ page }) => {
            expect(await page.evaluate(() => { toggleLamp(1); toggleMark(2); return lamps.size + marks.size; })).toBe(0);
        });
    });

    test.describe('rules', () => {
        // A room of the tests' own: a wall of stones with one gap.
        const ROOM = ['.....', '.1#..', '.#.2.', '.....', '....o'];
        test.beforeEach(async ({ page }) => { await useBoard(page, ...ROOM); });

        test('a lamp is set and taken up again, but not on a stone', async ({ page }) => {
            expect(await page.evaluate(() => { toggleLamp(0); return lamps.has(0); })).toBe(true);
            expect(await page.evaluate(() => { toggleLamp(0); return lamps.has(0); })).toBe(false);
            expect(await page.evaluate(() => { toggleLamp(6); toggleLamp(7); toggleMark(6); return lamps.size + marks.size; })).toBe(0);
        });

        test('light runs along the row and column until a stone stops it', async ({ page }) => {
            const lit = await page.evaluate(() => { toggleLamp(9); return map.stones.map((_, i) => i).filter(isLit); });
            expect(lit).toEqual([4, 8, 9, 14, 19, 24]);
        });

        test('lamps that shine on each other clash, and lamps with a stone between do not', async ({ page }) => {
            expect(await page.evaluate(() => {
                toggleLamp(0);
                toggleLamp(4);
                toggleLamp(12);
                return [0, 4, 12].map(clashes);
            })).toEqual([true, true, false]);
        });

        test('a numbered stone knows when it has enough lamps and when too many', async ({ page }) => {
            const stones = () => page.evaluate(() => [stoneState(6), stoneState(13), stoneState(7)]);
            expect(await stones()).toEqual(['short', 'short', 'plain']);
            await page.evaluate(() => { toggleLamp(1); toggleLamp(8); toggleLamp(14); });
            expect(await stones()).toEqual(['right', 'right', 'plain']);
            await page.evaluate(() => { toggleLamp(5); });
            expect(await stones()).toEqual(['over', 'right', 'plain']);
        });

        test('marks are notes: they light nothing, and a lamp clears one', async ({ page }) => {
            expect(await page.evaluate(() => { toggleMark(0); return [marks.has(0), isLit(0)]; })).toEqual([true, false]);
            expect(await page.evaluate(() => { toggleLamp(0); toggleMark(0); return [marks.has(0), lamps.has(0)]; })).toEqual([false, true]);
        });

        test('says so when every square is lit but something is wrong', async ({ page }) => {
            await useBoard(page, '...', '.2.', '.oo');
            await page.evaluate(() => { toggleLamp(0); toggleLamp(8); });
            await expect(page.locator('#status')).toHaveText('Every square is lit, but a numbered stone has too few lamps.');
            await page.evaluate(() => { toggleLamp(2); });
            await expect(page.locator('#status')).toHaveText('Two lamps shine on each other.');
        });
    });

    test.describe('lighting a room', () => {
        test('the last lamp lights it, and pays 100 a lamp', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            expect(await page.evaluate(() => [state, isSolved()])).toEqual(['playing', false]);
            await solve(page);
            const lampsNeeded = await page.evaluate(() => answer.length);
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', lampsNeeded * 100]);
            await expect(page.locator('#overlay-title')).toHaveText('Goshen is full of light');
            await expect(page.locator('#overlay-sub')).toContainText('Exodus 10:23');
        });

        test('each lamp over the fewest costs 10, and half is always paid', async ({ page }) => {
            const pay = (extra) => page.evaluate((n) => {
                startJourney(1);
                const spare = map.stones.findIndex((s, i) => s === null && !answer.includes(i));
                for (let i = 0; i < n * 2; i++) toggleLamp(spare);
                for (const i of answer) toggleLamp(i);
                return score - answer.length * 100;
            }, extra);
            expect(await pay(3)).toBe(-30);
            expect(await pay(500)).toBe(-(await page.evaluate(() => answer.length)) * 50);
        });

        test('a hint costs 100', async ({ page }) => {
            await start(page);
            await page.evaluate(() => giveHint());
            await solve(page);
            expect(await page.evaluate(() => score - answer.length * 100)).toBe(-100);
        });

        test('the button, or N, goes on to the next room with the score', async ({ page }) => {
            await start(page);
            await solve(page);
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/12');
            await solve(page);
            await page.keyboard.press('n');
            expect(await page.evaluate(() => [room, state, lamps.size, score > 1000])).toEqual([3, 'playing', 0, true]);
        });

        test('the last room ends the journey', async ({ page }) => {
            await start(page, 12);
            await solve(page);
            await expect(page.locator('#overlay-title')).toHaveText('The Lamb is the light thereof');
            await expect(page.locator('#name-form')).toBeVisible();
            expect(await page.evaluate(() => [state, underway])).toEqual(['over', false]);
        });

        test('the finished room is seen before the card can be pressed', async ({ page }) => {
            await start(page);
            await solve(page);
            expect(await page.evaluate(() => getComputedStyle(overlay).opacity)).toBe('0');
            expect(await page.evaluate(() => getComputedStyle(overlay).pointerEvents)).toBe('none');
            await expect.poll(() => page.evaluate(() => getComputedStyle(overlay).opacity)).toBe('1');
            expect(await page.evaluate(() => getComputedStyle(overlay).pointerEvents)).toBe('auto');
        });
    });

    test.describe('undo and restart', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('undo takes back lamps and marks one at a time, but not the count', async ({ page }) => {
            await page.evaluate(() => { toggleMark(1); toggleLamp(1); toggleMark(5); });
            await page.locator('#btn-undo').click();
            expect([await lampList(page), await markList(page)]).toEqual([[1], []]);
            await page.locator('#btn-undo').click();
            expect([await lampList(page), await markList(page)]).toEqual([[], [1]]);
            await page.keyboard.press('Control+z');
            expect(await page.evaluate(() => [marks.size, placed, undos.length])).toEqual([0, 1, 0]);
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        });

        test('restart clears the room and can be undone', async ({ page }) => {
            await page.evaluate(() => { toggleLamp(1); toggleMark(5); });
            await page.locator('#btn-restart').click();
            expect(await page.evaluate(() => [lamps.size, marks.size, placed])).toEqual([0, 0, 1]);
            await page.keyboard.press('u');
            expect([await lampList(page), await markList(page)]).toEqual([[1], [5]]);
        });

        test('Ctrl+R is left to the browser', async ({ page }) => {
            const kept = await page.evaluate(() => {
                toggleLamp(1);
                const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
                document.body.dispatchEvent(e);
                return [lamps.size, e.defaultPrevented];
            });
            expect(kept).toEqual([1, false]);
        });
    });

    test.describe('mouse', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('a click sets a lamp, a right-click or Ctrl+click a mark', async ({ page }) => {
            await page.mouse.click(...await at(page, 1));
            await page.mouse.click(...await at(page, 5), { button: 'right' });
            await page.keyboard.down('Control');
            await page.mouse.click(...await at(page, 8));
            await page.keyboard.up('Control');
            expect([await lampList(page), await markList(page)]).toEqual([[1], [5, 8]]);
        });

        test('the middle button does nothing, nor does a press that slides to another square', async ({ page }) => {
            await page.mouse.click(...await at(page, 1), { button: 'middle' });
            await page.mouse.move(...await at(page, 4));
            await page.mouse.down();
            await page.mouse.move(...await at(page, 5));
            await page.mouse.up();
            expect([await lampList(page), await markList(page)]).toEqual([[], []]);
        });

        test('works at every size the board is drawn', async ({ page }) => {
            for (const [width, height] of [[1600, 1000], [420, 500], [900, 420]]) {
                await page.setViewportSize({ width, height });
                const last = await page.evaluate(() => { restartRoom(); return map.stones.lastIndexOf(null); });
                await page.mouse.click(...await at(page, last));
                expect(await lampList(page), `${width}×${height}`).toEqual([last]);
            }
        });
    });

    test.describe('keyboard', () => {
        test('arrows move, Space sets a lamp and X a mark', async ({ page }) => {
            await page.keyboard.press('Enter');
            await page.keyboard.press('ArrowRight'); // the first key only shows where it is
            await expect(page.locator('#live')).toHaveText('Row 1, column 1: stone 1, has 0');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Space');
            await expect(page.locator('#live')).toHaveText('Row 1, column 2: lamp');
            for (const key of ['ArrowDown', 'x']) await page.keyboard.press(key);
            await expect(page.locator('#live')).toHaveText('Row 2, column 2: lit, marked');
            expect([await lampList(page), await markList(page)]).toEqual([[1], [8]]);
            await page.keyboard.press('ArrowUp');
            await page.keyboard.press('ArrowRight');
            await expect(page.locator('#live')).toHaveText('Row 1, column 3: stone 3, has 1');
        });

        test('Space on a tool button works that button, not the board', async ({ page }) => {
            await start(page);
            await page.evaluate(() => toggleLamp(1));
            await page.locator('#btn-undo').focus();
            await page.keyboard.press('Space');
            expect(await lampList(page)).toEqual([]);
        });

        test('a held key does not flicker a lamp or press the next screen', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            const last = await page.evaluate(() => answer.find((i) => !lamps.has(i)));
            await page.evaluate((i) => { marker = i; }, last);
            for (let i = 0; i < 4; i++) await page.keyboard.down('Space');
            expect(await page.evaluate(() => [state, room])).toEqual(['cleared', 1]);
        });

        test('no key presses the card before it shows, or types into it while held over', async ({ page }) => {
            await start(page, 12);
            await page.evaluate(() => { marker = answer.at(-1); });
            await solve(page, 1);
            await page.keyboard.press('Enter');
            await page.keyboard.press('Enter');
            await expect(page.locator('#name-form')).toBeVisible();
            expect(await page.evaluate(() => loadScores())).toEqual([]);

            await start(page, 12);
            await solve(page, 1);
            for (let i = 0; i < 4; i++) await page.keyboard.down('h');
            await expect(page.locator('#name-input')).toHaveValue('');
            await page.keyboard.up('h');
            await page.keyboard.type('hh');
            await expect(page.locator('#name-input')).toHaveValue('hh');
        });

        test('the board shows that it has the focus', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#canvas')).toBeFocused();
            await expect(page.locator('#canvas')).toHaveCSS('outline-style', 'solid');
        });

        test('Escape opens the menu and the journey goes on from there', async ({ page }) => {
            await start(page);
            await page.evaluate(() => toggleLamp(1));
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.keyboard.press('Enter');
            expect(await lampList(page)).toEqual([1]);
        });
    });

    test('the board is sharp from the next move when only the pixel ratio changes', async ({ page }) => {
        await start(page);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false });
        await page.evaluate(() => toggleLamp(1));
        await expect.poll(() => page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(2, 1);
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
});
