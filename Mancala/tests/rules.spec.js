// The rules, the fields and the neighbour's play, away from the screen.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

const FOURS = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];

test.beforeEach(async ({ page }) => { await open(page); });

const play = (page, board, pit, who = 1) => page.evaluate(([b, p, w]) => sowPit(b, p, w), [board, pit, who]);

test.describe('sowing', () => {
    test('seeds go one to a furrow, counter-clockwise', async ({ page }) => {
        const r = await play(page, FOURS, 0);
        expect(r.board).toEqual([0, 5, 5, 5, 5, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
        expect(r.path).toEqual([1, 2, 3, 4]);
        expect(r.next).toBe(2);
    });

    test('the last seed in your own barn earns another turn', async ({ page }) => {
        const r = await play(page, FOURS, 2);
        expect(r.board[6]).toBe(1);
        expect(r).toMatchObject({ last: 6, again: true, next: 1 });
    });

    test('the neighbour gets another turn the same way', async ({ page }) => {
        const r = await play(page, FOURS, 9, 2);
        expect(r.board[13]).toBe(1);
        expect(r).toMatchObject({ last: 13, again: true, next: 2 });
    });

    test("sowing passes over the other side's barn", async ({ page }) => {
        const mine = await play(page, [1, 0, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0], 5);
        expect([mine.board[6], mine.board[13], mine.board[0]]).toEqual([1, 0, 2]);
        const theirs = await play(page, [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 8, 0], 12, 2);
        expect([theirs.board[13], theirs.board[6], theirs.board[7]]).toEqual([1, 0, 2]);
    });

    test('the board handed in is not changed', async ({ page }) => {
        const same = await page.evaluate((b) => { const c = b.slice(); sowPit(c, 0, 1); return c; }, FOURS);
        expect(same).toEqual(FOURS);
    });

    test('an empty furrow, a barn and the other side cannot be sown', async ({ page }) => {
        const b = [0, 4, 4, 4, 4, 4, 3, 4, 4, 4, 4, 4, 4, 3];
        for (const pit of [0, 6, 8, 13, -1, 14]) expect(await play(page, b, pit), `pit ${pit}`).toBeNull();
        expect(await play(page, b, 1, 2)).toBeNull();
        expect(await page.evaluate((x) => [legalMoves(x, 1), legalMoves(x, 2)], b)).toEqual([[1, 2, 3, 4, 5], [7, 8, 9, 10, 11, 12]]);
    });
});

test.describe('reaping', () => {
    test('ending in your own empty furrow reaps it and the one opposite', async ({ page }) => {
        const r = await play(page, [2, 1, 0, 0, 0, 0, 0, 1, 0, 0, 5, 0, 0, 0], 1);
        expect([r.board[6], r.board[2], r.board[10]]).toEqual([6, 0, 0]);
        expect(r).toMatchObject({ reaped: 6, next: 2 });
    });

    test('nothing is reaped when the furrow opposite is empty', async ({ page }) => {
        const r = await play(page, [2, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0], 1);
        expect([r.board[6], r.board[2], r.reaped]).toEqual([0, 1, 0]);
    });

    test('nothing is reaped on the other side of the field', async ({ page }) => {
        const r = await play(page, [1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0], 5);
        expect([r.board[6], r.board[8], r.reaped]).toEqual([1, 1, 0]);
    });

    test('a sowing that goes all the way round reaps from where it began', async ({ page }) => {
        const r = await play(page, [1, 0, 13, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0], 2);
        expect(r.last).toBe(2);
        expect(r.reaped).toBe(4); // the last seed, and 2 + 1 opposite
        expect([r.board[2], r.board[10], r.board[6]]).toEqual([0, 0, 5]);
    });
});

test.describe('the end of a field', () => {
    test('an empty side ends it, and what still stands goes to its owner', async ({ page }) => {
        const r = await play(page, [0, 0, 0, 0, 0, 1, 0, 0, 3, 0, 0, 0, 0, 0], 5);
        expect(r.over).toBe(true);
        expect(r.board).toEqual([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 3]);
        expect(r.swept[8]).toBe(3);
        expect(await page.evaluate((b) => leader(b), r.board)).toBe(2);
    });

    test('equal barns are a tie', async ({ page }) => {
        expect(await page.evaluate(() => leader([0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 3]))).toBe(0);
    });

    test('no seed is ever lost, and every field comes to an end', async ({ page }) => {
        const bad = await page.evaluate(() => {
            let s = 7;
            const rng = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
            const out = [];
            for (let g = 0; g < 300; g++) {
                const field = FIELDS[g % FIELDS.length];
                let board = newBoard(field.furrows);
                const total = board.reduce((a, b) => a + b);
                let who = 1;
                for (let n = 0; ; n++) {
                    const moves = legalMoves(board, who);
                    const r = sowPit(board, moves[Math.floor(rng() * moves.length)], who);
                    board = r.board;
                    who = r.next;
                    if (board.reduce((a, b) => a + b) !== total) { out.push(`game ${g} lost seeds`); break; }
                    if (r.over) break;
                    if (n > 500) { out.push(`game ${g} never ends`); break; }
                }
            }
            return out;
        });
        expect(bad).toEqual([]);
    });
});

test.describe('the neighbour', () => {
    test('takes the extra turn when it is there', async ({ page }) => {
        const b = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 1, 0];
        expect(await page.evaluate((x) => bestMove(x, 2, 1), b)).toBe(12);
    });

    test('reaps a great deal rather than a little', async ({ page }) => {
        // From 7 the seed ends in empty 8, opposite nine; from 9 in empty 10, opposite one.
        const b = [0, 0, 1, 0, 9, 1, 0, 1, 0, 1, 0, 3, 0, 0];
        expect(await page.evaluate((x) => bestMove(x, 2, 3), b)).toBe(7);
    });

    test('looking further ahead wins more', async ({ page }) => {
        const wins = await page.evaluate(() => {
            let s = 99;
            const rng = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
            let n = 0;
            for (let g = 0; g < 40; g++) {
                let board = newBoard(FIELDS[g % 12].furrows);
                let who = 1 + (g % 2);
                for (let r = null; !r || !r.over;) {
                    r = sowPit(board, chooseMove(board, who, who === 2 ? { depth: 5, slip: 0 } : { depth: 1, slip: 0.2 }, rng), who);
                    board = r.board;
                    who = r.next;
                }
                if (leader(board) === 2) n++;
            }
            return n;
        });
        expect(wins).toBeGreaterThan(30);
    });

    test('a slip may be any furrow with seed in it', async ({ page }) => {
        const moves = await page.evaluate(() => {
            const b = [4, 4, 4, 4, 4, 4, 0, 0, 3, 4, 0, 4, 2, 0];
            const seen = new Set();
            for (let i = 0; i < 200; i++) seen.add(chooseMove(b, 2, { depth: 2, slip: 1 }, Math.random));
            return [...seen].sort((a, c) => a - c);
        });
        expect(moves).toEqual([8, 9, 11, 12]);
    });

    test('thinks quickly in every field', async ({ page }) => {
        const worst = await page.evaluate(() => {
            let slow = 0;
            for (const f of FIELDS) {
                let board = newBoard(f.furrows);
                let who = 2;
                for (let n = 0; n < 12; n++) {
                    const t = performance.now();
                    const r = sowPit(board, bestMove(board, who, Math.max(f.depth, HINT_DEPTH)), who);
                    slow = Math.max(slow, performance.now() - t);
                    if (r.over) break;
                    board = r.board;
                    who = r.next;
                }
            }
            return slow;
        });
        expect(worst).toBeLessThan(400);
    });
});

test.describe('the twelve fields', () => {
    test('each has a name, a verse, six furrows and a neighbour', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS);
        expect(fields).toHaveLength(12);
        for (const key of ['name', 'ref', 'verse']) expect(new Set(fields.map((f) => f[key])).size, key).toBe(12);
        for (const f of fields) {
            expect(f.furrows, f.name).toHaveLength(6);
            expect(f.furrows.some((n) => n > 0), f.name).toBe(true);
            expect(f.ref, f.name).toMatch(/^[1-3]?\s?[A-Z][a-z]+ \d+:\d+$/);
            expect(f.depth).toBeGreaterThanOrEqual(1);
            expect(f.slip).toBeLessThan(1);
            expect([1, 2]).toContain(f.first);
        }
    });

    test('both sides start with the same furrows, counted from their own left', async ({ page }) => {
        expect(await page.evaluate(() => newBoard([1, 2, 3, 4, 5, 6]))).toEqual([1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0]);
    });
});
