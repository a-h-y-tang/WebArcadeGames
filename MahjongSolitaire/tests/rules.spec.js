const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test.describe('free tiles', () => {
    /** Which tiles of a plan are free once some are gone. */
    const free = (page, plan, taken = []) => page.evaluate(([p, t]) => {
        const board = buildBoard(p);
        return freeTiles(board, board.map((_, i) => t.includes(i)));
    }, [plan, taken]);

    test('a tile alone is free', async ({ page }) => expect(await free(page, ['1'])).toEqual([0]));
    test('a tile is held by the one on it', async ({ page }) => {
        expect(await free(page, ['2'])).toEqual([1]);
        expect(await free(page, ['2'], [1])).toEqual([0]);
    });
    test('a tile is held by one on each side, but not by one', async ({ page }) => {
        expect(await free(page, ['111'])).toEqual([0, 2]);
        expect(await free(page, ['111'], [2])).toEqual([0, 1]);
    });
    test('tiles above and below on the page, or on another layer, hold nothing', async ({ page }) => {
        expect(await free(page, ['1', '1', '1'])).toEqual([0, 1, 2]);
        expect(await free(page, ['212'], [0, 2])).toEqual([1, 3, 4]);
    });
});

test('only two different free tiles with one face can be taken', async ({ page }) => {
    const taken = await page.evaluate(() => {
        const board = buildBoard(['111', '1..']);
        const none = board.map(() => false);
        const faces = [5, 5, 6, 5];
        return [[0, 3], [0, 0], [0, 1], [0, 2], [0, 9]].map((pair) => takePair(board, faces, none, pair));
    });
    expect(taken).toEqual([[true, false, false, true], null, null, null, null]);
});

test.describe('the twelve boards', () => {
    test('the first is the board the game has always had', async ({ page }) => {
        expect(await page.evaluate(() => [0, 1, 2].map((l) => buildBoard(BOARDS[0].plan).filter((t) => t.layer === l).length))).toEqual([40, 18, 6]);
    });

    test('each holds four of every face, and fits the screen it was measured for', async ({ page }) => {
        const boards = await page.evaluate(() => BOARDS.map(({ plan }) => ({ tiles: buildBoard(plan).length, rows: plan.length, widths: plan.map((row) => row.length) })));
        expect(boards).toHaveLength(12);
        for (const { tiles, rows, widths } of boards) {
            expect(tiles % 4).toBe(0);
            expect(tiles).toBeLessThanOrEqual(96);
            expect(rows).toBeLessThanOrEqual(7);
            expect(new Set(widths)).toEqual(new Set([8]));
        }
    });

    test('a hundred deals of each can be cleared, with four tiles to a face', async ({ page }) => {
        const bad = await page.evaluate(() => BOARDS.flatMap(({ name, plan }) => {
            const board = buildBoard(plan);
            return Array.from({ length: 100 }, (_, n) => {
                const { faces, way } = dealFaces(board, n + 1);
                const end = way.reduce((gone, pair) => gone && takePair(board, faces, gone, pair), board.map(() => false));
                const counts = FACES.map((_face, i) => faces.filter((f) => f === i).length).filter(Boolean);
                return end && end.every(Boolean) && counts.every((c) => c === 4) ? null : `${name} ${n + 1}`;
            }).filter(Boolean);
        }));
        expect(bad).toEqual([]);
    });

    test('a number always gives the same deal', async ({ page }) => {
        const [a, b, c] = await page.evaluate(() => [7, 7, 8].map((n) => JSON.stringify(dealFaces(buildBoard(BOARDS[3].plan), n))));
        expect(a).toBe(b);
        expect(a).not.toBe(c);
    });
});

test.describe('looking for a way', () => {
    test('it agrees with trying everything', async ({ page }) => {
        const wrong = await page.evaluate(() => {
            const board = buildBoard(['121', '232', '.1.']);
            const all = (faces, gone) => gone.every(Boolean) || findPairs(board, faces, gone).some((pair) => all(faces, takePair(board, faces, gone, pair)));
            const random = randomFrom(1);
            const seen = { clear: 0, stuck: 0, wrong: 0 };
            for (let n = 0; n < 300; n++) {
                const faces = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 3].slice(0, board.length).sort(() => random() - 0.5);
                const none = board.map(() => false);
                const { way, sure } = findWay(board, faces, none);
                const can = all(faces, none);
                seen[can ? 'clear' : 'stuck']++;
                const ends = way && way.reduce((gone, pair) => gone && takePair(board, faces, gone, pair), none);
                if (!sure || can !== Boolean(way) || (way && !ends.every(Boolean))) seen.wrong++;
            }
            return seen;
        });
        expect(wrong.wrong).toBe(0);
        expect(wrong.clear).toBeGreaterThan(20);
        expect(wrong.stuck).toBeGreaterThan(20);
    });

    test('it says so when it has given up', async ({ page }) => {
        expect(await page.evaluate(() => {
            const board = buildBoard(BOARDS[11].plan);
            return findWay(board, dealFaces(board, 1).faces, board.map(() => false), 1);
        })).toEqual({ way: null, sure: false });
    });
});
