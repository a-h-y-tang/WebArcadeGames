// The rules and the computer, called directly.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the board', () => {
    test('a plot bursts with one flower for each plot beside it', async ({ page }) => {
        const needs = await page.evaluate(() => PAIR_BOARD.near.map((n) => n.length));
        expect([needs[0], needs[1], needs[7]]).toEqual([2, 3, 4]);
    });

    test('stones are not plots, and make the plots beside them burst sooner', async ({ page }) => {
        const b = await page.evaluate(() => makeBoard(['...', '.#.', '...']));
        expect(b.plots).toHaveLength(8);
        expect(b.near.map((n) => n.length)).toEqual(Array(8).fill(2));
    });

    test('every field is joined up, fits a phone, and has no plot that bursts at once', async ({ page }) => {
        const bad = await page.evaluate(() => FIELDS.filter(({ picture, board }) => {
            const seen = new Set([0]);
            for (const i of seen) for (const j of board.near[i]) seen.add(j);
            return seen.size !== board.plots.length || board.near.some((n) => n.length < 2)
                || board.cols > 8 || board.rows > 8 || picture.some((row) => row.length !== board.cols);
        }).map((f) => f.name));
        expect(bad).toEqual([]);
        expect(await page.evaluate(() => [FIELDS.length, new Set(FIELDS.map((f) => f.picture.join())).size])).toEqual([12, 12]);
    });
});

test.describe('planting and bursting', () => {
    /** Plays on the 6 x 6 board from flowers given by plot. */
    const played = (page, flowers, i, side) => page.evaluate(([f, plot, s]) => {
        const pos = newPosition(PAIR_BOARD).map((_, n) => f[n] || 0);
        const waves = [];
        const next = play(PAIR_BOARD, pos, plot, s, waves);
        return { next, waves, before: pos, won: winnerOf(next) };
    }, [flowers, i, side]);

    test('red begins and the turns alternate', async ({ page }) => {
        expect(await page.evaluate(() => {
            const start = newPosition(PAIR_BOARD);
            const one = play(PAIR_BOARD, start, 14, RED);
            return [sideToMove(start), sideToMove(one), one[14], start[14]];
        })).toEqual([1, -1, 1, 0]);
    });

    test('you may plant in an empty plot or your own, not the other side’s or off the field', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = [2, -1, 0];
            return [canPlay(pos, 0, RED), canPlay(pos, 1, RED), canPlay(pos, 2, RED), canPlay(pos, 1, BLUE), canPlay(pos, -1, RED), canPlay(pos, 3, RED)];
        })).toEqual([true, false, true, true, false, false]);
    });

    test('a corner bursts at two, and sends a flower each way', async ({ page }) => {
        const { next, waves } = await played(page, { 0: 1, 35: -1 }, 0, 1);
        expect([next[0], next[1], next[6], next[35]]).toEqual([0, 1, 1, -1]);
        expect(waves).toHaveLength(1);
    });

    test('a burst takes over the flowers it lands on, and none are lost', async ({ page }) => {
        const { next } = await played(page, { 0: 1, 1: -1, 35: -2 }, 0, 1);
        expect([next[1], next[6], next[35]]).toEqual([2, 1, -2]);
        expect(next.reduce((n, v) => n + Math.abs(v), 0)).toBe(5);
    });

    test('one burst sets off the next, a round at a time', async ({ page }) => {
        const { next, waves } = await played(page, { 0: 1, 1: -2, 35: -1 }, 0, 1);
        expect(waves.map((w) => w.burst)).toEqual([[0], [1]]);
        expect([next[0], next[1], next[2], next[6], next[7]]).toEqual([1, 0, 1, 1, 1]);
    });

    test('nobody has won before both have played', async ({ page }) => {
        const { won } = await played(page, {}, 14, 1);
        expect(won).toBe(0);
    });

    test('taking the last flower wins', async ({ page }) => {
        expect((await played(page, { 0: 1, 1: -1 }, 0, 1)).won).toBe(1);
        expect((await played(page, { 0: -1, 1: 2 }, 0, -1)).won).toBe(-1);
    });

    test('a field too full to settle still ends, with a winner', async ({ page }) => {
        const wins = await page.evaluate(() => FIELDS.map(({ board }) => {
            // Every plot ready to burst, all blue but the first.
            const pos = board.near.map((n, i) => (n.length - 1) * (i ? BLUE : RED));
            return winnerOf(play(board, pos, 0, RED));
        }));
        expect(wins).toEqual(Array(12).fill(1));
    });
});

test.describe('the computer', () => {
    test('takes a win when it sees one', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = newPosition(PAIR_BOARD);
            Object.assign(pos, { 0: -1, 1: 2 });
            return bestPlot(PAIR_BOARD, pos, { nodes: 1 });
        })).toBe(0);
    });

    test('looking ahead, it does not leave its only flowers to be taken', async ({ page }) => {
        const safe = await page.evaluate(() => {
            // Red's corner is ready. Blue has one flower far away and is to move.
            const pos = newPosition(PAIR_BOARD);
            Object.assign(pos, { 0: 1, 35: -1, 14: 1 });
            return Array.from({ length: 20 }, () => bestPlot(PAIR_BOARD, pos, { nodes: 200 })).filter((i) => i === 1 || i === 6);
        });
        expect(safe).toEqual([]);
    });

    test('always plays by the rules, and answers quickly, on every field', async ({ page }) => {
        test.setTimeout(60_000);
        const problems = await page.evaluate(() => FIELDS.flatMap(({ name, board, skill }) => {
            let pos = newPosition(board);
            const found = [];
            for (let turn = 0; turn < 30 && !winnerOf(pos); turn++) {
                const start = performance.now();
                const i = bestPlot(board, pos, skill);
                if (performance.now() - start > 1000) found.push(`${name}: slow`);
                if (!canPlay(pos, i, sideToMove(pos))) found.push(`${name}: ${i} is not allowed`);
                pos = play(board, pos, i, sideToMove(pos));
            }
            return found;
        }));
        expect(problems).toEqual([]);
    });

    test('is stronger the more it looks at', async ({ page }) => {
        test.setTimeout(60_000);
        const wins = await page.evaluate(() => {
            // A small generator, so that the games are the same every time.
            let seed = 7;
            const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
            let won = 0;
            for (let n = 0; n < 10; n++) {
                const strong = n % 2 ? RED : BLUE;
                let pos = newPosition(FIELDS[0].board);
                while (!winnerOf(pos)) {
                    const side = sideToMove(pos);
                    const skill = side === strong ? { nodes: 300 } : { nodes: 1, slip: 0.3 };
                    pos = play(FIELDS[0].board, pos, bestPlot(FIELDS[0].board, pos, skill, random), side);
                }
                if (winnerOf(pos) === strong) won++;
            }
            return won;
        });
        expect(wins).toBeGreaterThanOrEqual(8);
    });
});
