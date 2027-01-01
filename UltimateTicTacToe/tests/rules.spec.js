const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

// The rules and the computer player, called directly.
test.describe('Ultimate Tic-Tac-Toe rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('boards', () => {
        test('a row, a column and both diagonals win; anything else does not', async ({ page }) => {
            const won = await page.evaluate(() => [
                '111000000', '200200200', '100010001', '002020200', '121212212', '000000000',
            ].map((s) => boardStatus(Uint8Array.from(s), 0)));
            expect(won).toEqual([1, 2, 1, 2, 3, 0]);
        });

        test('a full board with no line is drawn, and counts for nobody', async ({ page }) => {
            const r = await page.evaluate(() => {
                const pos = makePosition({ marks: { 0: '111000000', 1: '121122211', 2: '111000000' } });
                return { boards: [...pos.boards].slice(0, 3), outcome: outcome(pos) };
            });
            expect(r).toEqual({ boards: [1, 3, 1], outcome: 0 });
        });

        test('three boards in a row win the game', async ({ page }) => {
            const r = await page.evaluate(() => {
                const pos = makePosition({ marks: { 2: '222000000', 4: '222000000', 6: '222000000' } });
                return [outcome(pos), winningLine(pos)];
            });
            expect(r).toEqual([2, [2, 4, 6]]);
        });

        test('nine decided boards with no three in a row are a draw', async ({ page }) => {
            const r = await page.evaluate(() => outcome(makePosition({
                marks: [1, 2, 1, 2, 2, 1, 1, 1, 2].map((side) => String(side).repeat(3) + '000000'),
            })));
            expect(r).toBe(3);
        });
    });

    test.describe('moves', () => {
        test('X starts, anywhere on the 81 cells', async ({ page }) => {
            const r = await page.evaluate(() => {
                const pos = makePosition();
                return [pos.turn, pos.active, movesFor(pos).length];
            });
            expect(r).toEqual([1, -1, 81]);
        });

        test('a move sends the other side to the matching board, and only there', async ({ page }) => {
            const r = await page.evaluate(() => {
                const pos = makePosition();
                playMove(pos, cellIndex(0, 5));
                return {
                    turn: pos.turn, active: pos.active, moves: movesFor(pos),
                    inside: canPlay(pos, 5, 0), outside: canPlay(pos, 3, 0), taken: canPlay(pos, 0, 5),
                };
            });
            expect(r).toEqual({
                turn: 2, active: 5, moves: [45, 46, 47, 48, 49, 50, 51, 52, 53],
                inside: true, outside: false, taken: false,
            });
        });

        test('being sent to a decided board gives a free choice of the others', async ({ page }) => {
            const r = await page.evaluate(() => {
                const pos = makePosition({ marks: { 5: '111000000' } });
                playMove(pos, cellIndex(0, 5));
                return [pos.active, canPlay(pos, 3, 0), canPlay(pos, 5, 4)];
            });
            expect(r).toEqual([-1, true, false]);
        });

        test('winning a board with the cell that points to it also gives a free choice', async ({ page }) => {
            const active = await page.evaluate(() => {
                const pos = makePosition({ marks: { 2: '110000000' }, active: 2 });
                playMove(pos, cellIndex(2, 2));
                return pos.active;
            });
            expect(active).toBe(-1);
        });

        test('a closed board counts as decided from the start', async ({ page }) => {
            const r = await page.evaluate(() => {
                const pos = makePosition({ closed: [4] });
                const start = movesFor(pos).length;
                playMove(pos, cellIndex(0, 4));
                return [start, canPlay(pos, 4, 4), pos.active];
            });
            expect(r).toEqual([72, false, -1]);
        });
    });

    test.describe('the computer', () => {
        const skill = { nodes: 3000, slip: 0 };

        test('takes a win of the game, even at its weakest', async ({ page }) => {
            const picks = await page.evaluate(() => {
                const pos = makePosition({ marks: { 0: '222000000', 1: '222000000', 2: '220000000' }, turn: O });
                return Array.from({ length: 20 }, (_, i) => bestMove(pos, { nodes: 1, slip: 1 }, seeded(i)));
            });
            expect(new Set(picks)).toEqual(new Set([20]));
        });

        test('does not hand over a win it can see', async ({ page }) => {
            // O must play in board 8; cell 2 there would send X to board 2, and the game.
            const sent = await page.evaluate((s) => {
                const pos = makePosition({
                    marks: { 0: '111000000', 1: '111000000', 2: '110000000' }, active: 8, turn: O,
                });
                return Array.from({ length: 10 }, (_, i) => bestMove(pos, s, seeded(i)) % 9);
            }, skill);
            for (const c of sent) expect([0, 1, 2]).not.toContain(c); // 0 and 1 are free choices
        });

        test('leaves the position as it was, and is repeatable', async ({ page }) => {
            const r = await page.evaluate((s) => {
                const pos = makePosition();
                playMove(pos, 40);
                const before = JSON.stringify(pos);
                const a = bestMove(pos, s, seeded(4)), b = bestMove(pos, s, seeded(4));
                return { same: JSON.stringify(pos) === before, a, b, legal: movesFor(pos).includes(a) };
            }, skill);
            expect(r.same).toBe(true);
            expect(r.a).toBe(r.b);
            expect(r.legal).toBe(true);
        });

        test('plays only legal moves, to the end of the game', async ({ page }) => {
            const results = await page.evaluate(() => {
                const rand = seeded(11);
                return ROUNDS.map((round) => {
                    const pos = makePosition(round);
                    while (!outcome(pos)) {
                        const i = bestMove(pos, { nodes: 200, slip: 0.3 }, rand);
                        if (!movesFor(pos).includes(i)) return `illegal ${i}`;
                        playMove(pos, i);
                    }
                    return 'ended';
                });
            });
            expect(new Set(results)).toEqual(new Set(['ended']));
        });
    });
});
