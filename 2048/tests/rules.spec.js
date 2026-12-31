// The rules and the boards, with no page to look at.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

const slideRow = (page, row, dir) => page.evaluate(([r, d]) => {
    const board = makeBoard(['.'.repeat(r.length)]);
    const turn = slide(board, r, d);
    return turn && { cells: turn.cells, gained: turn.gained };
}, [row, dir]);

test.describe('sliding', () => {
    const cases = [
        ['left', [2, 2, 0, 0], [4, 0, 0, 0], 4],
        ['left', [2, 0, 2, 0], [4, 0, 0, 0], 4],
        ['left', [0, 0, 0, 2], [2, 0, 0, 0], 0],
        ['left', [2, 2, 2, 2], [4, 4, 0, 0], 8],
        ['left', [2, 2, 2, 0], [4, 2, 0, 0], 4],
        ['left', [4, 4, 8, 0], [8, 8, 0, 0], 8],
        ['left', [4, 0, 0, 4], [8, 0, 0, 0], 8],
        ['right', [2, 2, 0, 0], [0, 0, 0, 4], 4],
        ['right', [2, 2, 2, 0], [0, 0, 2, 4], 4],
    ];
    for (const [dir, from, to, gained] of cases) {
        test(`${dir} turns ${from} into ${to}`, async ({ page }) => {
            expect(await slideRow(page, from, dir)).toEqual({ cells: to, gained });
        });
    }

    test('a slide that changes nothing is no turn', async ({ page }) => {
        expect(await slideRow(page, [2, 4, 2, 4], 'left')).toBeNull();
        expect(await slideRow(page, [2, 0, 0, 0], 'left')).toBeNull();
    });

    test('up and down work on columns', async ({ page }) => {
        const got = await page.evaluate(() => {
            const board = makeBoard(['..', '..', '..']);
            const from = [2, 0, 2, 4, 0, 4];
            return [slide(board, from, 'up').cells, slide(board, from, 'down').cells, from];
        });
        expect(got).toEqual([[4, 8, 0, 0, 0, 0], [0, 0, 0, 0, 4, 8], [2, 0, 2, 4, 0, 4]]);
    });

    test('tiles stop at a stone and never join across it', async ({ page }) => {
        const got = await page.evaluate(() => {
            const board = makeBoard(['..#..']);
            return ['left', 'right'].map((d) => slide(board, [0, 2, 0, 2, 0], d).cells);
        });
        expect(got).toEqual([[2, 0, 0, 2, 0], [0, 2, 0, 0, 2]]);
    });

    test('says where every tile went, for the picture', async ({ page }) => {
        const steps = await page.evaluate(() => slide(makeBoard(['....']), [2, 0, 2, 4], 'left').steps);
        expect(steps).toEqual([
            { from: 0, to: 0, value: 2, joined: false },
            { from: 2, to: 0, value: 2, joined: true },
            { from: 3, to: 1, value: 4, joined: false },
        ]);
    });
});

test.describe('when a game is stuck', () => {
    const can = (page, rows, tiles) => page.evaluate(([r, t]) => canMove(makeBoard(r), t), [rows, tiles]);

    test('an empty place or two equal neighbours leave a move', async ({ page }) => {
        expect(await can(page, ['..', '..'], [2, 4, 8, 0])).toBe(true);
        expect(await can(page, ['..', '..'], [2, 4, 2, 8])).toBe(true);
        expect(await can(page, ['..', '..'], [2, 4, 4, 2])).toBe(false);
    });

    test('equal tiles either side of a stone do not', async ({ page }) => {
        expect(await can(page, ['.#.'], [2, 0, 2])).toBe(false);
    });
});

test('new tiles are a 2 nine times in ten, or a 4, on an empty place that is not a stone', async ({ page }) => {
    const got = await page.evaluate(() => {
        const board = makeBoard(['.#..']);
        const pick = (...rolls) => newTile(board, [2, 0, 0, 0], () => rolls.shift());
        return [pick(0, 0.89), pick(0.99, 0.9)];
    });
    expect(got).toEqual([{ at: 2, value: 2 }, { at: 3, value: 4 }]);
});

test.describe('the twelve boards', () => {
    test('begin with the classic board and its goal of 2048', async ({ page }) => {
        const all = await page.evaluate(() => BOARDS.map(({ id, name, goal, shape }) => ({ id, name, goal, shape })));
        expect(all).toHaveLength(12);
        expect(all[0]).toEqual({ id: 'classic', name: 'Classic', goal: 2048, shape: ['....', '....', '....', '....'] });
        for (const key of ['id', 'name']) expect(new Set(all.map((b) => b[key])).size).toBe(12);
        expect(new Set(all.map((b) => b.shape.join())).size).toBe(12);
    });

    test('are true rectangles, small enough for a phone, with a goal that is a power of two', async ({ page }) => {
        const all = await page.evaluate(() => BOARDS.map(({ goal, shape }) => ({ goal, shape })));
        for (const { goal, shape } of all) {
            expect(Number.isInteger(Math.log2(goal))).toBe(true);
            expect(shape.length).toBeLessThanOrEqual(6);
            expect(shape[0].length).toBeLessThanOrEqual(6);
            for (const row of shape) expect(row).toMatch(new RegExp(`^[.#]{${shape[0].length}}$`));
        }
    });

    test('are joined up, so no tile is ever shut in', async ({ page }) => {
        const joined = await page.evaluate(() => BOARDS.map(({ board }) => {
            const seen = new Set([board.open[0]]);
            for (const at of seen) {
                for (const line of [...board.lines.left, ...board.lines.up]) {
                    if (line.includes(at)) line.forEach((c) => seen.add(c));
                }
            }
            return seen.size === board.open.length;
        }));
        expect(joined).toEqual(Array(12).fill(true));
    });
});
