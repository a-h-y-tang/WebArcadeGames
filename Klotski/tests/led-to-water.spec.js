// Playing a stall: moving pieces, counting moves, hints, undoing, finishing.
const { test, expect } = require('@playwright/test');
const { CARD, open, start, rowsOf, cellAt, click, dragThrough, finishStall } = require('./helpers');

const get = (page, name) => page.evaluate(name);

const BASE = ['aOOb', 'aOOb', 'ceed', 'cfgd', 'h..i']; // the classic board
const ROOM = ['OO..', 'OO.a', '..bb', '....', 'c...'];
const NEARLY = ['a...', 'a...', '.OO.', '.OO.', '....']; // one step from the gate

test.describe('Moving pieces', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a piece with one way to go goes there at a click', async ({ page }) => {
        await start(page, 12, BASE);
        await click(page, 4, 0);
        expect((await rowsOf(page))[4]).toBe('.h.i');
        expect(await get(page, 'moves')).toBe(1);
    });

    test('a piece with a choice is picked up, and goes where the next click says', async ({ page }) => {
        await start(page, 1, ROOM);
        await click(page, 4, 0);
        expect(await get(page, 'picked')).toBe('c');
        expect(await get(page, 'moves')).toBe(0);
        await click(page, 3, 3); // round a corner, in one go
        expect(await rowsOf(page)).toEqual(['OO..', 'OO.a', '..bb', '...c', '....']);
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('a big piece can be sent to any clear cell it is able to cover', async ({ page }) => {
        await start(page, 1, ['OO..', 'OO..', '....', '....', '....']);
        await click(page, 0, 0);
        await click(page, 2, 3);
        expect(await page.evaluate(() => board[2 * COLS + 3])).toBe('O');
        expect(await get(page, 'moves')).toBe(1);
    });

    test('a click on a cell out of reach, a stuck piece or a post costs nothing', async ({ page }) => {
        const boxed = ['aOOb', 'aOOb', 'ceed', 'cfgd', '#..#'];
        await start(page, 12, boxed);
        for (const [r, c] of [[0, 1], [4, 1], [4, 0]]) await click(page, r, c);
        expect(await rowsOf(page)).toEqual(boxed);
        expect(await get(page, 'moves')).toBe(0);
    });

    test('dragging takes a piece along, round corners too, as one move', async ({ page }) => {
        await start(page, 1, ROOM);
        await dragThrough(page, [4, 0], [4, 3], [3, 3]);
        expect(await rowsOf(page)).toEqual(['OO..', 'OO.a', '..bb', '...c', '....']);
        expect(await get(page, 'moves')).toBe(1);
    });

    test('a dragged piece stops at whatever is in its way', async ({ page }) => {
        await start(page, 1, ['.OO.', '.OO.', '....', 'a.b.', '....']);
        await dragThrough(page, [3, 0], [3, 3]);
        expect((await rowsOf(page))[3]).toBe('.ab.');
    });

    test('a short flick is enough to send a piece one cell', async ({ page }) => {
        await start(page, 1, ROOM);
        const { x, y } = await cellAt(page, 4, 0);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 20, y + 3);
        await page.mouse.up();
        expect((await rowsOf(page))[4]).toBe('.c..');
    });

    test('a second finger does not spoil the drag of the first', async ({ page }) => {
        await start(page, 1, ROOM);
        const from = await cellAt(page, 4, 0);
        const to = await cellAt(page, 4, 2);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.evaluate(() => {
            for (const type of ['pointermove', 'pointerup', 'pointercancel']) canvas.dispatchEvent(new PointerEvent(type, { pointerId: 99 }));
        });
        await page.mouse.move(to.x, to.y, { steps: 5 });
        await page.mouse.up();
        expect((await rowsOf(page))[4]).toBe('..c.');
    });

    test('a drag still held when the next stall begins is let go', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await start(page, 8);
        const { x, y } = await cellAt(page, 3, 1); // a rack that the next stall in this test lacks
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.evaluate(() => startJourney(1));
        await page.mouse.move(x + 200, y - 100, { steps: 4 });
        await page.mouse.up();
        expect(errors).toEqual([]);
        expect(await page.evaluate(() => [moves, picked])).toEqual([0, null]);
    });

    for (const [key, after] of [
        ['ArrowUp', ['.c..', '....', '....']],
        ['s', ['....', '....', '.c..']],
        ['ArrowLeft', ['....', 'c...', '....']],
        ['D', ['....', '..c.', '....']],
    ]) {
        test(`${key} moves the piece picked up`, async ({ page }) => {
            await start(page, 1, ['OO..', 'OO..', '....', '.c..', '....']);
            await page.evaluate(() => pickUp('c'));
            await page.keyboard.press(key);
            expect((await rowsOf(page)).slice(2)).toEqual(after);
        });
    }

    test('Space goes through the pieces that can move, and Shift+Space goes back', async ({ page }) => {
        await start(page, 12, BASE);
        const seen = [];
        for (let i = 0; i < 5; i++) {
            await page.keyboard.press('Space');
            seen.push(await get(page, 'picked'));
        }
        expect(seen).toEqual(['f', 'g', 'h', 'i', 'f']);
        await page.keyboard.press('Shift+Space');
        expect(await get(page, 'picked')).toBe('i');
        await expect(page.locator('#live')).toContainText('Lamb, row 5, column 4');
    });

    test('an arrow with nothing picked up picks something up', async ({ page }) => {
        await start(page, 12, BASE);
        await page.keyboard.press('ArrowDown');
        expect(await get(page, 'picked')).toBe('f');
        expect(await get(page, 'moves')).toBe(0);
    });

    test('keys held with Ctrl are left to the browser', async ({ page }) => {
        await start(page, 1, ROOM);
        await page.keyboard.press('Control+h');
        await page.keyboard.press('Control+p');
        expect(await page.evaluate(() => [state, moves])).toEqual(['playing', 0]);
    });
});

test.describe('Counting moves', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('one piece going on is one move, and another piece begins the next', async ({ page }) => {
        await start(page, 1, ROOM);
        const counts = await page.evaluate(() => [['c', 'right'], ['c', 'right'], ['c', 'up'], ['b', 'left'], ['c', 'right']].map(([id, dir]) => {
            slidePiece(id, dir);
            return moves;
        }));
        expect(counts).toEqual([1, 1, 1, 2, 3]);
    });

    test('a piece put back where it was has not moved', async ({ page }) => {
        await start(page, 1, ROOM);
        const counts = await page.evaluate(() => [['b', 'left'], ['c', 'right'], ['c', 'left'], ['b', 'right']].map(([id, dir]) => {
            slidePiece(id, dir);
            return moves;
        }));
        expect(counts).toEqual([1, 2, 1, 0]);
    });

    test('undo takes back whole moves, one at a time, to the start', async ({ page }) => {
        await start(page, 1, ROOM);
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        await page.evaluate(() => { for (const [id, dir] of [['c', 'right'], ['c', 'right'], ['b', 'left']]) slidePiece(id, dir); });
        await page.keyboard.press('u');
        expect(await rowsOf(page)).toEqual(['OO..', 'OO.a', '..bb', '....', '..c.']);
        await page.locator('#btn-undo').click();
        expect(await rowsOf(page)).toEqual(ROOM);
        await page.keyboard.press('u');
        expect(await get(page, 'moves')).toBe(0);
    });

    test('starting over puts the stall back and counts from nothing', async ({ page }) => {
        await start(page, 12);
        await page.evaluate(() => { slidePiece('h', 'right'); askHint(); });
        await page.locator('#btn-over').click();
        expect(await rowsOf(page)).toEqual(BASE);
        expect(await page.evaluate(() => [moves, hint, picked])).toEqual([0, null, null]);
    });

    test('undo brings back a stall started over by mistake, moves and all', async ({ page }) => {
        await start(page, 12);
        await page.evaluate(() => { askHint(); slidePiece('h', 'right'); slidePiece('c', 'down'); });
        const before = await rowsOf(page);
        await page.keyboard.press('r');
        await page.keyboard.press('r'); // twice, as a nervous finger does
        expect(await rowsOf(page)).toEqual(BASE);
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'false');
        await page.evaluate(() => slidePiece('f', 'down'));
        for (let i = 0; i < 2; i++) await page.keyboard.press('u');
        expect(await rowsOf(page)).toEqual(before);
        expect(await get(page, 'moves')).toBe(5);
        await page.keyboard.press('u');
        expect(await get(page, 'moves')).toBe(4);
    });

    test('whatever is slid and undone, no piece is lost, and undoing it all leads back', async ({ page }) => {
        const wrong = await page.evaluate(() => {
            let seed = 7;
            const pick = (list) => list[(seed = (seed * 48271) % 2147483647) % list.length];
            for (let n = 1; n <= STALLS.length; n++) {
                startJourney(n);
                const sorted = (cells) => [...cells].sort().join('');
                for (let i = 0; i < 300 && state === 'playing'; i++) {
                    if (i % 7 === 6) undo();
                    else slidePiece(pick(piecesOf(board)).id, pick(DIRS));
                    if (sorted(board) !== sorted(planOf(n)) || moves !== trail.length) return `stall ${n}, slide ${i}`;
                }
                if (state !== 'playing') continue;
                while (trail.length) undo();
                if (board !== planOf(n)) return `stall ${n}, undone`;
            }
            return '';
        });
        expect(wrong).toBe('');
    });
});

test.describe('Hints', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('show the next move for three moves, and cost nothing more until it is made', async ({ page }) => {
        await start(page, 12);
        await page.locator('#btn-hint').click();
        const { id } = await get(page, 'hint');
        expect(await page.evaluate(() => [moves, picked])).toEqual([3, id]);
        await page.keyboard.press('h');
        expect(await get(page, 'moves')).toBe(3);
        await page.evaluate(() => { for (const dir of reach(board, hint.id).find((p) => p.board === hint.board).path) slidePiece(hint.id, dir); });
        expect(await page.evaluate(() => [moves, hint])).toEqual([4, null]);
    });

    test('a hint stands while its piece is on the way, and goes when another moves', async ({ page }) => {
        await start(page, 1, ['.OO.', '.OO.', '.aa.', 'b...', '....']);
        await page.evaluate(() => { way = [{ id: 'a', board: '.OO..OO.....b...aa..' }]; askHint(); slidePiece('a', 'down'); });
        expect((await get(page, 'hint')).id).toBe('a');
        await page.evaluate(() => slidePiece('b', 'up'));
        expect(await get(page, 'hint')).toBeNull();
    });

    test('followed all the way they finish a stall in as many moves as its aim', async ({ page }) => {
        for (const n of [1, 6, 12]) {
            await start(page, n);
            const asked = await page.evaluate(() => {
                let count = 0;
                while (state === 'playing' && count < 200) {
                    askHint();
                    const { id, board: to } = hint;
                    for (const dir of reach(board, id).find((p) => p.board === to).path) slidePiece(id, dir);
                    count++;
                }
                return [count, moves];
            });
            const aim = await get(page, 'aim');
            expect(asked, `stall ${n}`).toEqual([aim, aim * 4]);
        }
    });

    test('Space after a click on Hint does not ask for another', async ({ page }) => {
        await start(page, 12);
        await page.locator('#btn-hint').click();
        await page.evaluate(() => { hint = null; });
        await page.keyboard.press('Space');
        expect(await get(page, 'moves')).toBe(3);
    });
});

test.describe('A stall from start to finish', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('Space starts the first stall', async ({ page }) => {
        await expect(page.locator('#overlay-title')).toHaveText('Led to Water');
        await expect(page.locator('#overlay-sub')).toContainText('Luke 13:15');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, moves])).toEqual(['playing', 1, 0]);
        await expect(page.locator('#aim')).toHaveText('4');
    });

    test('the ox at the gate finishes the stall, and the aim met pays in full', async ({ page }) => {
        await start(page, 3, NEARLY);
        await click(page, 2, 1); // he has a choice, so this picks him up
        await page.keyboard.press('ArrowDown');
        expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 300]);
        await page.waitForTimeout(CARD);
        await expect(page.locator('#overlay-title')).toContainText('water');
        await expect(page.locator('#overlay-sub')).toContainText('Genesis');
    });

    test('dragging the ox out works too, and nothing moves afterwards', async ({ page }) => {
        await start(page, 1, NEARLY);
        await dragThrough(page, [2, 1], [3, 1]);
        expect(await get(page, 'state')).toBe('cleared');
        const before = await rowsOf(page);
        await page.evaluate(() => { slidePiece('a', 'down'); undo(); askHint(); startOver(); tapCell(0); arrow('up'); });
        expect(await rowsOf(page)).toEqual(before);
        expect(await get(page, 'score')).toBe(100);
    });

    test('more moves than the aim pay less, but never under a quarter', async ({ page }) => {
        expect(await page.evaluate(() => [[10, 10], [5, 10], [20, 10], [15, 10], [1000, 10]].map(([m, a]) => pointsFor(4, m, a))))
            .toEqual([400, 400, 200, 267, 100]);
    });

    test('P pauses, and nothing moves until play goes on', async ({ page }) => {
        await start(page, 1, ROOM);
        await page.evaluate(() => pickUp('c'));
        await page.keyboard.press('p');
        await page.keyboard.press('ArrowRight');
        expect(await page.evaluate(() => [state, moves])).toEqual(['paused', 0]);
        await page.keyboard.press('p');
        expect(await get(page, 'state')).toBe('playing');
    });

    test('a finished stall is announced to screen readers', async ({ page }) => {
        await start(page, 1);
        await finishStall(page);
        await expect(page.locator('#live')).toContainText('at the water');
    });
});
