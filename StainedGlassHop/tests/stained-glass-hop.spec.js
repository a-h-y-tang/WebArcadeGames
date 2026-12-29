// The rules the game has always had. windows.spec.js covers the twelve windows,
// the draughts, the cat, the doves, high scores, saves and window sizes.
const { test, expect } = require('@playwright/test');
const { open, start, advance, hop, at } = require('./helpers');

/** Puts the chorister on a pane. */
const place = (page, r, c) => page.evaluate(([row, col]) => standOn(row, col), [r, c]);
/** Lights every pane but these. */
const lightAllBut = (page, ...dark) => page.evaluate((list) => {
    panes.forEach((row, r) => row.forEach((p, c) => {
        if (p) p.lit = list.some(([a, b]) => a === r && b === c) ? 0 : win.coats;
    }));
}, dark);

test.describe('Stained Glass Hop', () => {
    test.beforeEach(({ page }) => open(page));

    test.describe('initial state', () => {
        test('the menu is up, with the title, a verse and how to start', async ({ page }) => {
            await expect(page).toHaveTitle('Stained Glass Hop');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-sub')).toContainText('Genesis 1:3');
            await expect(page.locator('#overlay-help')).toContainText('Press');
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('HUD shows the starting figures', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#lives')).toHaveText('3');
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#panes')).toHaveText('1/28');
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('the first window has 7 rows and 28 panes, and he is at the top', async ({ page }) => {
            expect(await page.evaluate(() => [ROWS, paneCount()])).toEqual([7, 28]);
            expect(await at(page)).toEqual([0, 0]);
        });

        test('nothing moves before the game starts', async ({ page }) => {
            await advance(page, 10);
            expect(await page.evaluate(() => [movers.length, clock])).toEqual([0, 0]);
        });
    });

    test('hasPane knows the window from what is outside it', async ({ page }) => {
        expect(await page.evaluate(() => [[0, 0], [6, 0], [6, 6], [-1, 0], [1, -1], [2, 3], [7, 0]].map(([r, c]) => hasPane(r, c))))
            .toEqual([true, true, true, false, false, false, false]);
    });

    test('neighbour works out the four diagonals', async ({ page }) => {
        expect(await page.evaluate(() => ['upLeft', 'upRight', 'downLeft', 'downRight'].map((d) => neighbour(3, 2, d))))
            .toEqual([{ r: 2, c: 1 }, { r: 2, c: 2 }, { r: 4, c: 2 }, { r: 4, c: 3 }]);
    });

    test.describe('starting', () => {
        for (const [what, go] of [
            ['Space', (page) => page.keyboard.press('Space')],
            ['the Start button', (page) => page.locator('#btn-start').click()],
        ]) {
            test(`${what} starts the game`, async ({ page }) => {
                await go(page);
                await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
                expect(await page.evaluate(() => [state, litCount()])).toEqual(['playing', 1]);
            });
        }
    });

    test.describe('hopping', () => {
        test.beforeEach(({ page }) => start(page));

        for (const [keys, where] of [
            [['ArrowUp', 'w', '9'], [2, 1]], [['ArrowRight', 'd', '3'], [4, 2]],
            [['ArrowDown', 's', '1'], [4, 1]], [['ArrowLeft', 'a', '7'], [2, 0]],
        ]) {
            test(`${keys.join(', ')} hop to ${where}`, async ({ page }) => {
                for (const key of keys) {
                    await place(page, 3, 1);
                    await hop(page, key);
                    expect(await at(page), key).toEqual(where);
                }
            });
        }

        test('landing on a dark pane lights it for 25 points, once', async ({ page }) => {
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => panes[1][0].lit)).toBe(0); // still in the air
            await advance(page, 0.25);
            expect(await page.evaluate(() => panes[1][0].lit)).toBe(1);
            await expect(page.locator('#score')).toHaveText('25');
            await expect(page.locator('#panes')).toHaveText('2/28');
            await hop(page, 'ArrowUp');
            await hop(page, 'ArrowDown');
            await expect(page.locator('#score')).toHaveText('25');
        });

        test('a second press during a hop is kept, a third replaces it', async ({ page }) => {
            for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key);
            await advance(page, 0.6);
            expect(await at(page)).toEqual([2, 1]);
        });

        test('a key held down hops once', async ({ page }) => {
            await page.keyboard.down('ArrowDown');
            for (let i = 0; i < 8; i++) { await page.keyboard.down('ArrowDown'); await advance(page, 0.25); }
            expect(await at(page)).toEqual([1, 0]);
        });
    });

    test.describe('falling', () => {
        test.beforeEach(({ page }) => start(page));

        test('hopping off costs a life and puts him back at the top, panes as they were', async ({ page }) => {
            await hop(page, 'ArrowDown');
            await hop(page, 'ArrowLeft', 2);
            await expect(page.locator('#lives')).toHaveText('2');
            expect(await at(page)).toEqual([0, 0]);
            expect(await page.evaluate(() => [state, litCount()])).toEqual(['playing', 2]);
        });

        test('presses while he falls do nothing', async ({ page }) => {
            for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
            await advance(page, 2);
            await expect(page.locator('#lives')).toHaveText('2');
        });

        test('the third fall ends the game', async ({ page }) => {
            for (let i = 0; i < 3; i++) await hop(page, 'ArrowLeft', 2);
            await expect(page.locator('#lives')).toHaveText('0');
            expect(await page.evaluate(() => state)).toBe('over');
            await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        });
    });

    test.describe('stones', () => {
        test.beforeEach(({ page }) => start(page));

        test('hopping onto a stone costs a life', async ({ page }) => {
            await page.evaluate(() => { addMover('stone', 1, 0).wait = 99; });
            await hop(page, 'ArrowDown', 1.5);
            await expect(page.locator('#lives')).toHaveText('2');
            expect(await page.evaluate(() => movers.length)).toBe(0);
        });

        test('a stone landing on him costs a life, but only once it lands', async ({ page }) => {
            await place(page, 6, 0);
            await page.evaluate(() => { random = () => 0; addMover('stone', 5, 0).wait = 0; });
            await advance(page, 0.1);
            expect(await page.evaluate(() => hopper.mode)).toBe('stand');
            await advance(page, 1.5);
            await expect(page.locator('#lives')).toHaveText('2');
        });

        test('meeting a stone in mid-air costs a life', async ({ page }) => {
            await place(page, 2, 0);
            await page.evaluate(() => { random = () => 0; addMover('stone', 1, 0).wait = 0; step(1 / 60); });
            await hop(page, 'ArrowUp', 1.5);
            await expect(page.locator('#lives')).toHaveText('2');
        });

        test('hopping away before it lands is safe', async ({ page }) => {
            await place(page, 2, 0);
            await page.evaluate(() => { random = () => 0; addMover('stone', 1, 0).wait = 0; step(1 / 60); });
            await hop(page, 'ArrowRight', 0.4);
            await expect(page.locator('#lives')).toHaveText('3');
        });

        test('a stone rolls down over panes and off the foot', async ({ page }) => {
            await place(page, 6, 6);
            const seen = await page.evaluate(() => {
                random = () => 0;
                const stone = addMover('stone', 0, 0);
                const rows = new Set();
                for (let i = 0; i < 1200 && movers.length; i++) { step(1 / 60); rows.add(stone.r); }
                return [[...rows], movers.length];
            });
            expect(seen).toEqual([[0, 1, 2, 3, 4, 5, 6, 7], 0]);
        });
    });

    test.describe('finishing a window', () => {
        test.beforeEach(({ page }) => start(page));

        test('lighting the last pane finishes it, even with a stone there', async ({ page }) => {
            await lightAllBut(page, [1, 0]);
            await page.evaluate(() => { addMover('stone', 1, 0).wait = 99; });
            await hop(page, 'ArrowDown');
            expect(await page.evaluate(() => [state, lives])).toEqual(['cleared', 3]);
            await expect(page.locator('#overlay-title')).toContainText('First Light');
        });

        test('going on brings the next window, dark but for the top', async ({ page }) => {
            await lightAllBut(page, [1, 0]);
            await hop(page, 'ArrowDown');
            await page.waitForTimeout(600);
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/12');
            expect(await page.evaluate(() => [state, litCount()])).toEqual(['playing', 1]);
        });
    });

    test.describe('pausing', () => {
        test.beforeEach(({ page }) => start(page));

        test('P pauses and goes on', async ({ page }) => {
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            await expect(page.locator('#overlay-title')).toHaveText('Paused');
            await hop(page, 'ArrowDown');
            expect(await at(page)).toEqual([0, 0]);
            await page.keyboard.press('p');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('the pause button pauses, and Space goes on', async ({ page }) => {
            await page.locator('#btn-pause').click();
            expect(await page.evaluate(() => state)).toBe('paused');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('playing');
        });
    });

    test('after a game over, Space starts again from nothing; other keys do not', async ({ page }) => {
        await start(page);
        await hop(page, 'ArrowDown');
        await page.evaluate(() => { lives = 1; });
        await hop(page, 'ArrowLeft', 2);
        await page.locator('#name-form button').focus();
        await page.waitForTimeout(600);
        for (const key of ['Shift', 'ArrowDown', 'x']) await page.keyboard.press(key);
        expect(await page.evaluate(() => state)).toBe('over');
        await page.locator('#btn-start').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, score, lives, level])).toEqual(['playing', 0, 3, 1]);
    });
});
