const { test, expect } = require('@playwright/test');
const { open, start, lay, move, solve, placeOf, pointAt, drag, SQUARE, DIAGONALS } = require('./helpers');

const dot = (page, i) => page.evaluate((n) => dots[n], i);
const score = (page) => page.evaluate(() => score());
const text = (page, id) => page.locator(`#${id}`);

test.beforeEach(({ page }) => open(page));

test.describe('moving dots', () => {
    test('dragging a dot moves it, and the crossings follow while it is held', async ({ page }) => {
        await lay(page, [...SQUARE, [300, 50]], [...DIAGONALS, [0, 4], [1, 4]]);
        await expect(text(page, 'crossings')).toHaveText('1');
        const from = await placeOf(page, 3);
        const to = await pointAt(page, 560, 300);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 3 });
        await expect(text(page, 'crossings')).toHaveText('0');
        await expect(text(page, 'moves')).toHaveText('0');
        await expect(page.locator('#overlay')).toBeHidden();
        await page.mouse.up();
        await expect(text(page, 'moves')).toHaveText('1');
        await expect(page.locator('#overlay-title')).toHaveText('Untangled!');
    });

    test('a dot does not jump when it is taken off centre', async ({ page }) => {
        await start(page, 3);
        const at = await dot(page, 0);
        const from = await pointAt(page, at.x + 8, at.y + 6);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        expect(await dot(page, 0)).toEqual(at);
        await page.mouse.up();
        await expect(text(page, 'moves')).toHaveText('0');
    });

    test('a click, or a drag of nothing, is not a move', async ({ page }) => {
        await start(page, 3);
        const at = await dot(page, 0);
        await drag(page, 0, at.x, at.y);
        await drag(page, 0, at.x + 1, at.y);
        const empty = await pointAt(page, 300, 590);
        await page.mouse.click(empty.x, empty.y);
        expect(await dot(page, 0)).toEqual(at);
        await expect(text(page, 'moves')).toHaveText('0');
        await page.keyboard.press('u');
        await expect(text(page, 'status')).toHaveText('There is nothing to undo.');
    });

    test('a dot cannot leave the board', async ({ page }) => {
        await start(page, 3);
        await move(page, 0, -500, 9000);
        expect(await dot(page, 0)).toEqual({ x: 14, y: 586 });
    });

    test('the nearer of two close dots is taken', async ({ page }) => {
        await lay(page, [...SQUARE, [118, 100]], [...DIAGONALS, [0, 4]]);
        await drag(page, 4, 300, 560);
        expect(await dot(page, 0)).toEqual({ x: 100, y: 100 });
        const { x, y } = await dot(page, 4);
        expect(Math.hypot(x - 300, y - 560)).toBeLessThan(4);
    });

    test('only the first mouse button drags', async ({ page }) => {
        await start(page, 3);
        const at = await dot(page, 0);
        const from = await placeOf(page, 0);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down({ button: 'right' });
        await page.mouse.move(from.x + 50, from.y + 50);
        await page.mouse.up({ button: 'right' });
        expect(await dot(page, 0)).toEqual(at);
    });

    test('a drag cut short by the browser puts the dot back', async ({ page }) => {
        await start(page, 3);
        const at = await dot(page, 0);
        const from = await placeOf(page, 0);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(from.x + 50, from.y + 50);
        expect(await dot(page, 0)).not.toEqual(at);
        await page.evaluate(() => board.dispatchEvent(new PointerEvent('pointercancel', { pointerId: held.pointer, bubbles: true })));
        expect(await dot(page, 0)).toEqual(at);
        await expect(text(page, 'moves')).toHaveText('0');
        await page.mouse.up();
    });

    test('the lines that cross are marked, and no others', async ({ page }) => {
        await lay(page, SQUARE, [...DIAGONALS, [0, 1]]);
        expect(await page.locator('#board line').evaluateAll((all) => all.map((l) => l.classList.contains('crossed')))).toEqual([true, true, false]);
    });

    test('it says what a move did', async ({ page }) => {
        await start(page, 9);
        const before = await page.evaluate(() => crossings().count);
        await page.evaluate(() => { const { dot: i, x, y } = findHint(net, dots); moveDot(i, x, y); });
        const after = await page.evaluate(() => crossings().count);
        expect(after).toBeLessThan(before);
        await expect(text(page, 'status')).toHaveText(`${before - after} fewer crossing${before - after === 1 ? '' : 's'}.`);
    });
});

test.describe('undo, restart and hints', () => {
    test('undo takes back the last move', async ({ page }) => {
        await start(page, 3);
        const at = await dot(page, 0);
        await move(page, 0, 300, 20);
        await page.locator('#btn-undo').click();
        expect(await dot(page, 0)).toEqual(at);
        await expect(text(page, 'moves')).toHaveText('0');
        await move(page, 0, 300, 20);
        await page.keyboard.press('Control+z');
        expect(await dot(page, 0)).toEqual(at);
    });

    test('restart lays the net as it was, and undo brings the moves back', async ({ page }) => {
        await start(page, 3);
        const first = await page.evaluate(() => JSON.stringify(dots));
        await move(page, 0, 300, 20);
        await move(page, 1, 20, 300);
        const moved = await page.evaluate(() => JSON.stringify(dots));
        await page.keyboard.press('r');
        expect(await page.evaluate(() => JSON.stringify(dots))).toBe(first);
        await expect(text(page, 'moves')).toHaveText('0');
        await page.keyboard.press('r');
        await page.keyboard.press('u');
        expect(await page.evaluate(() => JSON.stringify(dots))).toBe(moved);
        await expect(text(page, 'moves')).toHaveText('2');
    });

    test('a hint marks a dot and where it goes, and is paid for once', async ({ page }) => {
        await start(page, 7);
        await expect(page.locator('#ring')).toBeHidden();
        await page.keyboard.press('h');
        await page.keyboard.press('h');
        await expect(page.locator('#ring')).toBeVisible();
        await expect(page.locator('.dot.hinted')).toHaveCount(1);
        await expect(text(page, 'status')).toContainText('Move the marked dot to the ring');
        expect(await page.evaluate(() => game.hints)).toBe(1);
        const advice = await page.evaluate(() => advice);
        await drag(page, advice.dot, advice.x + 15, advice.y - 12); // near enough
        expect(await dot(page, advice.dot)).toEqual({ x: advice.x, y: advice.y });
        await expect(page.locator('#ring')).toBeHidden();
    });

    test('a hint can be followed even if the dot is all but there', async ({ page }) => {
        await start(page, 7);
        const spot = await page.evaluate(() => {
            giveHint();
            advice.x = dots[advice.dot].x + 2;
            advice.y = dots[advice.dot].y;
            refresh();
            return advice;
        });
        await drag(page, spot.dot, spot.x, spot.y);
        expect(await dot(page, spot.dot)).toEqual({ x: spot.x, y: spot.y });
        await expect(text(page, 'moves')).toHaveText('1');
    });

    test('a hint stays until a dot is moved, even over the menu and a reload', async ({ page }) => {
        await start(page, 7);
        await page.keyboard.press('h');
        await page.keyboard.press('Escape');
        await page.reload();
        await page.locator('#btn-start').click();
        await expect(page.locator('.dot.hinted')).toHaveCount(1);
        await page.keyboard.press('h');
        expect(await page.evaluate(() => game.hints)).toBe(1);
    });

    test('a dot in hand is put back before anything else is done', async ({ page }) => {
        await start(page, 3);
        const at = await dot(page, 0);
        for (const key of ['u', 'r', 'h']) {
            const from = await placeOf(page, 0);
            await page.mouse.move(from.x, from.y);
            await page.mouse.down();
            await page.mouse.move(from.x + 60, from.y + 60);
            await page.keyboard.press(key);
            expect(await dot(page, 0)).toEqual(at);
            await page.mouse.move(from.x + 90, from.y + 90);
            await page.mouse.up();
            expect(await dot(page, 0)).toEqual(at);
        }
        await expect(text(page, 'moves')).toHaveText('0');
    });
});

test.describe('the score', () => {
    test('pays for lines, for moves saved and for speed, less hints', async ({ page }) => {
        await start(page, 1);
        await page.evaluate(() => { game.time = 50_000; game.hints = 2; });
        await solve(page);
        const moves = await page.evaluate(() => game.moves.length);
        // 12 lines, 6 dots: 20 a line, 20 a move short of 12, 1 a second under 120.
        const due = 240 + 20 * (12 - moves) + 70 - 100;
        expect(Math.abs(await score(page) - due)).toBeLessThanOrEqual(1);
        await expect(page.locator('#overlay-detail')).toContainText('240 for lines');
        await expect(page.locator('#overlay-detail')).toContainText('less 100 for 2 hints');
    });

    test('is never less than 50', async ({ page }) => {
        await start(page, 1);
        await page.evaluate(() => { game.time = 9_000_000; game.hints = 90; });
        await solve(page);
        expect(await score(page)).toBe(50);
    });

    test('the clock stands still on the menu', async ({ page }) => {
        await start(page);
        await page.waitForTimeout(120);
        await page.keyboard.press('Escape');
        const then = await page.evaluate(() => playTime());
        expect(then).toBeGreaterThan(50);
        await page.waitForTimeout(120);
        expect(await page.evaluate(() => playTime())).toBe(then);
    });
});

test.describe('the keyboard', () => {
    test('arrows choose a dot, Enter takes it up, arrows move it, Enter puts it down', async ({ page }) => {
        await lay(page, SQUARE, [...DIAGONALS, [0, 1]]);
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('.dot[data-dot="0"]')).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('.dot[data-dot="1"]')).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(page.locator('.dot[data-dot="2"]')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('.dot.held')).toHaveCount(1);
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Shift+ArrowLeft');
        expect(await dot(page, 2)).toEqual({ x: 495, y: 460 });
        await expect(text(page, 'moves')).toHaveText('0');
        await page.keyboard.press('Enter');
        await expect(text(page, 'moves')).toHaveText('1');
        await expect(page.locator('.dot.held')).toHaveCount(0);
    });

    test('Escape puts a dot back, and only then leaves for the menu', async ({ page }) => {
        await lay(page, SQUARE, DIAGONALS);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        await page.keyboard.press('ArrowDown');
        expect(await dot(page, 0)).toEqual({ x: 100, y: 120 });
        await page.keyboard.press('Escape');
        expect(await dot(page, 0)).toEqual({ x: 100, y: 100 });
        await expect(page.locator('#overlay')).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('a net can be untangled without a mouse', async ({ page }) => {
        await lay(page, SQUARE, DIAGONALS);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        for (let n = 0; n < 24; n++) await page.keyboard.press('ArrowRight');
        for (let n = 0; n < 2; n++) await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        // Dot 0 is now beyond the line from 1 to 3.
        await expect(text(page, 'crossings')).toHaveText('0');
        await expect(page.locator('#overlay-title')).toHaveText('Untangled!');
    });

    test('every dot can be reached with the arrows', async ({ page }) => {
        for (const n of [5, 9, 12]) {
            await start(page, n);
            const missed = await page.evaluate(() => {
                const seen = new Set([0]);
                for (const i of seen) for (const arrow of Object.values(ARROWS)) seen.add(nextDot(i, arrow));
                return dots.length - seen.size;
            });
            expect(missed, `net ${n}`).toBe(0);
        }
    });

    test('dots are named for a screen reader', async ({ page }) => {
        await lay(page, SQUARE, [...DIAGONALS, [0, 1]]);
        await expect(page.locator('.dot[data-dot="0"]')).toHaveAttribute('aria-label', 'Dot 1, joined to 3 and 2, 1 crossing');
        await expect(page.locator('.dot[tabindex="0"]')).toHaveCount(1);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page, 3);
        await page.evaluate(() => addEventListener('keydown', (e) => { window.stopped = e.defaultPrevented; e.preventDefault(); }));
        await page.keyboard.press('Control+r');
        expect(await page.evaluate(() => window.stopped)).toBe(false);
        await page.keyboard.press('Control+h');
        expect(await page.evaluate(() => game.hints)).toBe(0);
    });
});
