// Streams in the Desert on a desktop: the rules, the scoring, the controls.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, drag } = require('./helpers');

// Beersheba, the first board:   r r r r R
//                               R G b b B
//                               Y g b G P
//                               y g B g p
//                               Y g g g P

test.describe('Streams in the Desert', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu', async ({ page }) => {
            await expect(page).toHaveTitle('Streams in the Desert');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toHaveText('Streams in the Desert');
            await expect(page.locator('#overlay-sub')).toContainText('Isaiah 35:1');
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#pipe')).toHaveText('0%');
        });

        test('the button starts a journey', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => [state, size])).toEqual(['playing', 5]);
        });

        test('Enter starts a journey', async ({ page }) => {
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('the board cannot be drawn on behind the menu', async ({ page }) => {
            expect(await page.evaluate(() => startPath(0, 4))).toBe(false);
        });
    });

    test.describe('drawing', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('a stream starts at a spring and nowhere else', async ({ page }) => {
            expect(await page.evaluate(() => [startPath(0, 0), startPath(0, 4), paths.R.length])).toEqual([false, true, 1]);
        });

        test('it grows into the next square, not a further one', async ({ page }) => {
            expect(await page.evaluate(() => {
                startPath(0, 4);
                return [extendPath(0, 2), extendPath(1, 3), extendPath(0, 3), paths.R.length];
            })).toEqual([false, false, true, 2]);
        });

        test('going back takes it up again, by one square or by many', async ({ page }) => {
            expect(await page.evaluate(() => {
                startPath(0, 4);
                for (const c of [3, 2, 1, 0]) extendPath(0, c);
                extendPath(0, 1);
                const one = paths.R.length;
                dragTo(0, 3);
                return [one, paths.R.length];
            })).toEqual([4, 2]);
        });

        test('it joins its other spring and stops there', async ({ page }) => {
            expect(await page.evaluate(() => {
                startPath(0, 4);
                for (const c of [3, 2, 1, 0]) extendPath(0, c);
                extendPath(1, 0);
                return [isConnected('R'), extendPath(2, 0), extendPath(1, 1)];
            })).toEqual([true, false, false]);
        });

        test('it cannot run through another spring', async ({ page }) => {
            expect(await page.evaluate(() => { startPath(0, 4); return [extendPath(1, 4), board[1][4]]; })).toEqual([false, 'B']);
        });

        test('crossing a stream cuts it, and drawing back mends it', async ({ page }) => {
            expect(await page.evaluate(() => {
                startPath(1, 4); extendPath(1, 3); extendPath(1, 2); extendPath(2, 2); extendPath(3, 2); endPath();
                startPath(1, 1); extendPath(1, 2);
                const cut = [paths.B.length, board[1][2], isConnected('B')];
                extendPath(1, 1);
                return [...cut, paths.B.length, isConnected('B')];
            })).toEqual([2, 'G', false, 5, true]);
        });

        test('a stream can be taken up again from the middle', async ({ page }) => {
            expect(await page.evaluate(() => {
                startPath(0, 4); extendPath(0, 3); extendPath(0, 2); extendPath(0, 1); endPath();
                return [startPath(0, 2), paths.R.length];
            })).toEqual([true, 3]);
        });

        test('each stroke that changes something counts, and a touch that does not is free', async ({ page }) => {
            await page.evaluate(() => { startPath(0, 4); endPath(); });
            await expect(page.locator('#moves')).toHaveText('0');
            await page.evaluate(() => { startPath(0, 4); extendPath(0, 3); endPath(); });
            await expect(page.locator('#moves')).toHaveText('1');
        });

        test('says so when every pair is joined but squares are dry', async ({ page }) => {
            await start(page, 4);
            const dry = await page.evaluate(() => {
                // The answer, but for one stream shown as if it had taken a short cut.
                paths = Object.fromEntries(COLORS.map((c) => [c, answers[c].slice()]));
                paths.R = [answers.R[0], answers.R.at(-1)];
                rebuildBoard();
                refresh();
                return size * size - filledCount();
            });
            await expect(page.locator('#status')).toContainText(`${dry} squares are still dry`);
        });
    });

    test.describe('clearing a place', () => {
        test('needs every pair joined and every square watered', async ({ page }) => {
            await start(page);
            await solve(page, 'P');
            expect(await page.evaluate(() => [isSolved(), state])).toEqual([false, 'playing']);
            await solve(page);
            await expect(page.locator('#pipe')).toHaveText('100%');
            await expect(page.locator('#overlay-title')).toHaveText('Beersheba is watered');
            await expect(page.locator('#overlay-sub')).toContainText('Genesis 21:19');
        });

        test('a perfect first place pays 10 a square and 50 a pair', async ({ page }) => {
            await start(page);
            await solve(page);
            await expect(page.locator('#score')).toHaveText('500');
            expect(await page.evaluate(() => localStorage.getItem('flow-best-1'))).toBe('5');
        });

        test('each stroke over the fewest costs 10, and the squares always pay', async ({ page }) => {
            await start(page);
            await page.evaluate(() => { moves = 3; });
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(470);
            await start(page);
            await page.evaluate(() => { moves = 900; });
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(250);
        });

        test('the button goes on to the next place with the score', async ({ page }) => {
            await start(page);
            await solve(page);
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/12');
            await expect(page.locator('#moves')).toHaveText('0');
            await expect(page.locator('#score')).toHaveText('500');
        });

        test('the last place ends the journey', async ({ page }) => {
            await start(page, 12);
            await solve(page);
            await expect(page.locator('#overlay-title')).toHaveText('The desert blossoms!');
            await expect(page.locator('#name-form')).toBeVisible();
            await page.locator('#name-form button').click();
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('1/12');
        });
    });

    test.describe('hint, undo and restart', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('a hint lays one right stream, which stays and pays nothing', async ({ page }) => {
            await page.locator('#btn-hint').click();
            expect(await page.evaluate(() => {
                const [color] = hinted;
                const [r, c] = answers[color][0];
                return [hinted.size, isConnected(color), startPath(r, c), moves];
            })).toEqual([1, true, false, 0]);
            await expect(page.locator('#status')).toContainText('no points');
            const squares = await page.evaluate(() => answers[[...hinted][0]].length);
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(500 - 50 - squares * 10);
        });

        test('no stream can cross one that a hint laid', async ({ page }) => {
            expect(await page.evaluate(() => {
                giveHint('B');
                startPath(1, 1);
                return [extendPath(1, 2), paths.B.length];
            })).toEqual([false, 5]);
        });

        test('a hint skips streams that are already right', async ({ page }) => {
            await solve(page, 'Y');
            await page.locator('#btn-hint').click();
            expect(await page.evaluate(() => [[...hinted], state])).toEqual([['Y'], 'cleared']);
        });

        test('hints alone clear a place and pay nothing', async ({ page }) => {
            await page.evaluate(() => { while (state === 'playing') giveHint(); });
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 0]);
        });

        test('undo takes back whole strokes, cuts and all, but not their count', async ({ page }) => {
            await page.evaluate(() => {
                startPath(1, 4); extendPath(1, 3); extendPath(1, 2); endPath();
                startPath(1, 1); extendPath(1, 2); endPath();
            });
            await page.locator('#btn-undo').click();
            expect(await page.evaluate(() => [paths.B.length, paths.G.length, moves])).toEqual([3, 0, 2]);
            await page.keyboard.press('u');
            expect(await page.evaluate(() => [filledCount(), moves])).toEqual([0, 2]);
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
            await page.keyboard.press('u');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('restart clears all but the hints, and can be undone', async ({ page }) => {
            await page.evaluate(() => {
                giveHint('B');
                startPath(0, 4); extendPath(0, 3); endPath();
            });
            await page.locator('#btn-restart').click();
            expect(await page.evaluate(() => [paths.R.length, paths.B.length, moves])).toEqual([0, 5, 1]);
            await page.keyboard.press('Control+z');
            expect(await page.evaluate(() => paths.R.length)).toBe(2);
        });

        test('Ctrl+R is left to the browser', async ({ page }) => {
            await page.evaluate(() => { startPath(0, 4); extendPath(0, 3); endPath(); });
            expect(await page.evaluate(() => {
                const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
                document.dispatchEvent(e);
                return [e.defaultPrevented, paths.R.length];
            })).toEqual([false, 2]);
        });
    });

    test.describe('mouse', () => {
        test.beforeEach(async ({ page }) => { await start(page); });

        test('a drag draws a stream', async ({ page }) => {
            await drag(page, [0, 4], [0, 3], [0, 2], [0, 1], [0, 0], [1, 0]);
            expect(await page.evaluate(() => [isConnected('R'), moves])).toEqual([true, 1]);
        });

        test('a drag too fast to report every square still draws them all', async ({ page }) => {
            await drag(page, [0, 4], [0, 0], [1, 0]);
            expect(await page.evaluate(() => isConnected('R'))).toBe(true);
        });

        test('a drag that cuts the corner goes round it', async ({ page }) => {
            await drag(page, [1, 1], [4, 1], [4, 3], [2, 3]);
            expect(await page.evaluate(() => isConnected('G'))).toBe(true);
        });

        test('a drag that leaves the board can be let go outside it', async ({ page }) => {
            const [x, y] = await at(page, 0, 4);
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(...await at(page, 0, 3));
            await page.mouse.move(...await at(page, -3, 3));
            await page.mouse.up();
            expect(await page.evaluate(() => [dragging, paths.R.length])).toEqual([false, 2]);
        });

        test('works at every size the board is drawn', async ({ page }) => {
            for (const [width, height] of [[1280, 720], [500, 900], [900, 400], [1920, 1080]]) {
                await page.setViewportSize({ width, height });
                await start(page);
                await drag(page, [1, 4], [1, 3], [1, 2], [2, 2], [3, 2]);
                expect(await page.evaluate(() => isConnected('B')), `${width}×${height}`).toBe(true);
            }
        });

        test('the right button draws nothing', async ({ page }) => {
            await page.mouse.move(...await at(page, 0, 4));
            await page.mouse.down({ button: 'right' });
            expect(await page.evaluate(() => dragging)).toBe(false);
            await page.mouse.up({ button: 'right' });
        });

        test('a whole place can be cleared by mouse, and the menu is safe from the last drag', async ({ page }) => {
            const routes = await page.evaluate(() => Object.values(answers));
            for (const route of routes) await drag(page, ...route);
            await expect(page.locator('#overlay-title')).toHaveText('Beersheba is watered');
        });
    });

    test('the menu opened in the middle of a drag leaves the board ready to draw on', async ({ page }) => {
        await start(page);
        await page.mouse.move(...await at(page, 0, 4));
        await page.mouse.down();
        await page.mouse.move(...await at(page, 0, 3));
        await page.evaluate(() => { document.getElementById('btn-menu').click(); });
        await page.mouse.up();
        await page.locator('#btn-start').click();
        await drag(page, [1, 4], [1, 3], [1, 2], [2, 2], [3, 2]);
        expect(await page.evaluate(() => [paths.R.length, isConnected('B')])).toEqual([2, true]);
    });

    test.describe('keyboard', () => {
        test('a stream can be drawn with the arrows and Space', async ({ page }) => {
            await page.keyboard.press('Enter');
            await page.keyboard.press('ArrowRight'); // the marker starts at the top left
            for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Space');
            for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => [isConnected('R'), dragging, moves])).toEqual([true, false, 1]);
            await expect(page.locator('#live')).toContainText(/row 2, column 1.*red/i);
        });

        test('Space on a tool button works that button, not the board', async ({ page }) => {
            await start(page);
            await page.locator('#btn-hint').focus();
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [hinted.size, dragging])).toEqual([1, false]);
        });

        test('the marker does not stay off the edge of a smaller board', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await start(page, 12);
            for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
            await start(page, 1);
            await page.keyboard.press('Space');
            await page.keyboard.press('ArrowRight');
            await expect(page.locator('#live')).toHaveText('Row 1, column 2: dry');
            expect(errors).toEqual([]);
        });

        test('Escape opens the menu and the journey goes on from there', async ({ page }) => {
            await start(page);
            await page.evaluate(() => { startPath(0, 4); extendPath(0, 3); });
            await page.keyboard.press('Escape');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [state, paths.R.length, moves])).toEqual(['playing', 2, 1]);
        });
    });

    test('the board and tools fit any window without scrolling', async ({ page }) => {
        await start(page, 12);
        for (const [width, height] of [[1280, 720], [320, 480], [480, 320], [1024, 1366], [2560, 1300]]) {
            await page.setViewportSize({ width, height });
            const where = `${width}×${height}`;
            const box = await page.locator('#canvas').boundingBox();
            expect(Math.abs(box.width - box.height), where).toBeLessThan(1);
            expect(box.width, where).toBeGreaterThan(Math.min(width, height) * 0.5);
            for (const id of ['#canvas', '#btn-undo', '#btn-menu', '#score', '#status']) {
                const b = await page.locator(id).boundingBox();
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height, `${id} ${where}`).toBe(true);
            }
            expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), where).toBe(true);
        }
    });
});
