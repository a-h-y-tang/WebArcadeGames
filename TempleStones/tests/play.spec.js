// How a stone lands, how it turns, the courses, and the keys.
const { test, expect } = require('@playwright/test');
const { open, startStill, finish } = require('./helpers');

const clearRows = (page, n) => page.evaluate((count) => {
    for (let i = 0; i < count; i++) {
        board[ROWS - 1].fill('I');
        clearLines();
    }
}, n);

test.describe('Temple Stones: landing', () => {
    test('a landed stone can still slide for half a second, even on the fastest course', async ({ page }) => {
        await open(page);
        await startStill(page);
        const m = await page.evaluate(() => {
            level = MAX_LEVEL;
            spawn('O');
            while (move(0, 1));
            step(200); step(200);
            const stillFree = current.y;
            shift(-1);
            step(200); step(200); // the slide gave it a fresh half second
            const cells = board.flat().filter(Boolean).length;
            step(200);
            return { stillFree, cells, after: board.flat().filter(Boolean).length, left: board[ROWS - 1].indexOf('O') };
        });
        expect(m).toEqual({ stillFree: 18, cells: 0, after: 4, left: 3 });
    });

    test('a stone cannot be kept up for ever', async ({ page }) => {
        await open(page);
        await startStill(page);
        for (const how of ['slide', 'turn']) {
            const moves = await page.evaluate((h) => {
                board = emptyBoard();
                spawn('T');
                while (move(0, 1));
                let n = 0;
                while (!board.flat().some(Boolean) && n < 500) {
                    if (h === 'turn') rotateCurrent(); else shift(n % 2 ? 1 : -1);
                    step(100);
                    n++;
                }
                return n;
            }, how);
            expect(moves).toBeLessThan(120);
        }
    });

    test('gravity keeps its pace whatever the frame rate, and a long gap is not made up', async ({ page }) => {
        await open(page);
        await startStill(page);
        const falls = await page.evaluate(() => [16, 50, 100].map((ms) => {
            spawn('O');
            for (let t = 0; t < 4000; t += ms) step(ms);
            return current.y;
        }));
        for (const y of falls) expect(Math.abs(y - 5)).toBeLessThanOrEqual(1);
        expect(await page.evaluate(() => { spawn('O'); step(60000); return current.y; })).toBeLessThanOrEqual(1);
    });

    test('a new stone gets its full first step after a drop', async ({ page }) => {
        await open(page);
        await startStill(page);
        expect(await page.evaluate(() => {
            spawn('O');
            step(200); step(200); step(200);
            hardDrop();
            const y = current.y;
            step(200); step(200);
            return current.y - y;
        })).toBe(0);
    });
});

test.describe('Temple Stones: turning', () => {
    test('Z turns a stone the other way', async ({ page }) => {
        await open(page);
        await startStill(page);
        await page.evaluate(() => { spawn('T'); current.y = 5; });
        const shape = () => page.evaluate(() => JSON.stringify(current.matrix));
        const before = await shape();
        await page.keyboard.press('z');
        const turned = await shape();
        expect(turned).not.toBe(before);
        await page.keyboard.press('ArrowUp');
        expect(await shape()).toBe(before);
        for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
        expect(await shape()).toBe(turned);
    });

    test('a long stone lying on the floor can stand up', async ({ page }) => {
        await open(page);
        await startStill(page);
        expect(await page.evaluate(() => {
            spawn('I');
            while (move(0, 1));
            return rotateCurrent() && !collides(current) && new Set(cellsOf(current).map((c) => c.x)).size;
        })).toBe(1);
    });
});

test.describe('Temple Stones: courses', () => {
    test('every course has a note with a Bible reference', async ({ page }) => {
        await open(page);
        const notes = await page.evaluate(() => NOTES);
        expect(notes).toHaveLength(20);
        for (const n of notes) expect(n).toMatch(/ \((1 Kings|2 Chronicles) \d+:\d+\)$/);
    });

    test('the first game offers no choice; a course reached can be started from', async ({ page }) => {
        await open(page);
        await expect(page.locator('#pick')).toBeHidden();
        await startStill(page);
        await clearRows(page, 20);
        await expect(page.locator('#level')).toHaveText('3');
        await finish(page, 0);
        await page.locator('#btn-menu').click();
        await expect(page.locator('#pick-course option')).toHaveCount(3);
        await page.locator('#pick-course').selectOption('3');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('3');
        await expect(page.locator('#course')).toHaveText('Cedar Beams');
        await clearRows(page, 9);
        await expect(page.locator('#level')).toHaveText('3');
        await clearRows(page, 1);
        await expect(page.locator('#level')).toHaveText('4');
    });

    test('ten rows on the last course finish the house, and play goes on', async ({ page }) => {
        await open(page, { 'temple-stones-reached': '20' });
        await page.locator('#pick-course').selectOption('20');
        await startStill(page);
        await clearRows(page, 9);
        expect(await page.evaluate(() => houseFinished())).toBe(false);
        await clearRows(page, 1);
        expect(await page.evaluate(() => [houseFinished(), banner.text, state])).toEqual([true, 'The house is finished', 'running']);
        await clearRows(page, 1);
        await finish(page, 5);
        await expect(page.locator('#overlay-title')).toHaveText('The House Is Finished');
    });
});

test.describe('Temple Stones: keys', () => {
    test('holding Space drops one stone, not a stream of them', async ({ page }) => {
        await open(page);
        await startStill(page);
        await page.evaluate(() => { spawn('O'); });
        for (let i = 0; i < 5; i++) await page.keyboard.down('Space');
        await page.keyboard.up('Space');
        expect(await page.evaluate(() => board.flat().filter(Boolean).length)).toBe(4);
    });

    test('keys mashed as the game ends do not start another', async ({ page }) => {
        await open(page);
        await startStill(page);
        await finish(page, 0);
        await page.keyboard.press('Space');
        await page.keyboard.press('ArrowLeft');
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('Enter does not restart a game in progress', async ({ page }) => {
        await open(page);
        await startStill(page);
        await page.keyboard.press('Space');
        const before = await page.evaluate(() => score);
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => score)).toBe(before);
        expect(before).toBeGreaterThan(0);
    });

    test('Enter held a moment too long after a name does not start another game', async ({ page }) => {
        await open(page);
        await startStill(page);
        await finish(page, 900);
        for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('Ctrl, Cmd and Alt shortcuts are left to the browser', async ({ page }) => {
        await open(page);
        await startStill(page);
        for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
            const m = await page.evaluate((k) => {
                const sent = ['p', 'c', 'ArrowLeft'].map((key) => document.body.dispatchEvent(
                    new KeyboardEvent('keydown', { key, [k]: true, bubbles: true, cancelable: true })));
                return { state, held, sent };
            }, mod);
            expect(m).toEqual({ state: 'running', held: null, sent: [true, true, true] });
        }
    });

    test('an arrow key or Space takes up a paused game, and does not start another', async ({ page }) => {
        await open(page);
        await startStill(page);
        await page.keyboard.press('Space');
        const before = await page.evaluate(() => score);
        await page.keyboard.press('p');
        await page.keyboard.press('ArrowLeft');
        expect(await page.evaluate(() => [state, score])).toEqual(['running', before]);
    });

    test('Space on a menu button presses that button', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        await expect(page.locator('#btn-menu')).toBeVisible();
        expect(await page.evaluate(() => state)).toBe('idle');
    });
});

test('Temple Stones: the rules hold through a thousand random stones', async ({ page }) => {
    await open(page);
    await startStill(page);
    const m = await page.evaluate(() => {
        const acts = [() => shift(-1), () => shift(1), () => rotateCurrent(1), () => rotateCurrent(-1), softDrop, holdPiece, hardDrop, () => step(200), () => step(200)];
        const faults = new Set();
        let games = 0;
        for (let i = 0; i < 12000; i++) {
            acts[Math.floor(Math.random() * acts.length)]();
            if (state === 'over') { games++; startGame(1 + (games % MAX_LEVEL)); }
            if (collides(current)) faults.add('overlap');
            if (board.length !== ROWS || board.some((r) => r.every(Boolean))) faults.add('board');
            if (nextQueue.length !== NEXT_COUNT || !Number.isSafeInteger(score)) faults.add('state');
            if (i % 50 === 0) { saveGame(); if (!loadGame()) faults.add('save'); }
        }
        cancelAnimationFrame(animId);
        return { faults: [...faults], games };
    });
    expect(m.faults).toEqual([]);
    expect(m.games).toBeGreaterThan(5);
});

test.describe('Temple Stones: fits any window', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [700, 500], [601, 900], [600, 600], [480, 800], [360, 740], [320, 568], [900, 400]]) {
        test(`${w} by ${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page, { 'temple-stones-reached': '20' });
            await page.locator('#btn-start').click();
            await page.evaluate(() => { holdPiece(); level = 20; updateHud(); score = 1234567; updateHud(); fitBoard(); });
            const m = await page.evaluate(() => {
                const boxes = ['.board-wrap', '.side', '.hud'].map((s) => document.querySelector(s).getBoundingClientRect());
                const apart = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
                return {
                    over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                    inside: boxes.every((b) => b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight),
                    apart: apart(boxes[0], boxes[1]) && apart(boxes[0], boxes[2]) && apart(boxes[1], boxes[2]),
                };
            });
            expect(m.over[0]).toBeLessThanOrEqual(0);
            expect(m.over[1]).toBeLessThanOrEqual(0);
            expect(m.inside).toBe(true);
            expect(m.apart).toBe(true);
        });
    }

    test('the well is drawn at the screen\'s own sharpness', async ({ browser }) => {
        const page = await browser.newPage({ deviceScaleFactor: 2 });
        await open(page);
        expect(await page.evaluate(() => canvas.width / canvas.getBoundingClientRect().width)).toBe(2);
        await page.close();
    });

    test('zooming the page keeps the drawing to scale', async ({ page }) => {
        await open(page);
        // Twice the zoom and half the size: as many real pixels as before.
        const scale = await page.evaluate(() => {
            ratio = 1;
            sizeCanvas(canvas, 300, 600);
            ratio = 2;
            sizeCanvas(canvas, 150, 300);
            return ctx.getTransform().a;
        });
        expect(scale).toBe(2);
    });
});
