const { test, expect } = require('@playwright/test');
const { open, weave } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test.describe('the board', () => {
    test('a cell touches six others, and fewer at the edges', async ({ page }) => {
        const near = await page.evaluate(() => [60, 0, 120, 10, 110, 5].map((i) => neighbours(11, i).length));
        expect(near).toEqual([6, 2, 2, 3, 3, 4]);
    });

    test('the slanting neighbours are up to the right and down to the left', async ({ page }) => {
        const near = await page.evaluate(() => neighbours(11, 60).sort((a, b) => a - b));
        expect(near).toEqual([49, 50, 59, 61, 70, 71]);
    });

    test('sides take turns, and a taken cell is refused', async ({ page }) => {
        expect(await page.evaluate(() => {
            const t = new Table(11);
            t.play(40);
            t.play(50);
            return [t.cells[40], t.cells[50], t.turn, t.canPlay(40), t.canPlay(41), t.canPlay(121), t.stones];
        })).toEqual([1, 2, 1, false, true, false, 2]);
    });
});

test.describe('winning', () => {
    /** Who has won with these cells filled by one side. */
    const winner = (page, side, cells) => page.evaluate(([s, list]) => {
        const t = new Table(11);
        for (const i of list) t.cells[i] = s;
        const end = t.outcome();
        return end && { winner: end.winner, length: end.line.length };
    }, [side, cells]);
    const column = Array.from({ length: 11 }, (_, r) => r * 11 + 5);
    const row = Array.from({ length: 11 }, (_, c) => 6 * 11 + c);

    test('Red wins from top to bottom and Blue from left to right', async ({ page }) => {
        expect(await winner(page, 1, column)).toEqual({ winner: 1, length: 11 });
        expect(await winner(page, 2, row)).toEqual({ winner: 2, length: 11 });
    });

    test('not along the other side\'s way, with a gap, or one short', async ({ page }) => {
        expect(await winner(page, 1, row)).toBeNull();
        expect(await winner(page, 2, column)).toBeNull();
        expect(await winner(page, 1, column.slice(1))).toBeNull();
        expect(await winner(page, 1, column.filter((i) => i !== 60))).toBeNull();
        expect(await winner(page, 1, [])).toBeNull();
    });

    test('the slanting neighbours join', async ({ page }) => {
        const slant = Array.from({ length: 11 }, (_, r) => r * 11 + 10 - r);
        expect(await winner(page, 1, slant)).toEqual({ winner: 1, length: 11 });
        expect(await winner(page, 2, slant)).toEqual({ winner: 2, length: 11 });
        // Down to the right is not a neighbour.
        expect(await winner(page, 1, Array.from({ length: 11 }, (_, r) => r * 12))).toBeNull();
    });

    test('the chain shown leaves out stones that play no part', async ({ page }) => {
        expect(await winner(page, 1, [...column, 61, 62, 63, 0, 1])).toEqual({ winner: 1, length: 11 });
    });

    test('a full board always has exactly one winner', async ({ page }) => {
        expect(await page.evaluate(() => {
            for (let n = 0; n < 300; n++) {
                const t = new Table(7);
                t.cells = t.cells.map(() => (Math.random() < 0.5 ? RED : BLUE));
                const flip = new Table(7);
                flip.cells = t.cells.map((v) => (v === RED ? BLUE : EMPTY));
                // Turned over the long diagonal and recoloured, the other side wins.
                const turned = new Table(7);
                t.cells.forEach((v, i) => { turned.cells[mirror(7, i)] = other(v); });
                if (!t.outcome() || turned.outcome().winner !== other(t.outcome().winner)) return n;
            }
            return 'always';
        })).toBe('always');
    });
});

test.describe('the swap', () => {
    test('is offered once, for the first stone only', async ({ page }) => {
        expect(await page.evaluate(() => [[], [3], [3, 4], [3, SWAP]].map((m) => new Table(11, RED, m).canSwap)))
            .toEqual([false, true, false, false]);
    });

    test('turns the stone over the long diagonal, so that it is worth the same to its new owner', async ({ page }) => {
        expect(await page.evaluate(() => {
            const t = new Table(11, RED, [2 * 11 + 3, SWAP]);
            return [t.cells[25], t.cells[3 * 11 + 2], t.turn, t.stones, t.last];
        })).toEqual([0, 2, 1, 1, 35]);
    });

    test('works the other way when Blue opens', async ({ page }) => {
        expect(await page.evaluate(() => {
            const t = new Table(11, BLUE, [25, SWAP]);
            return [t.cells[35], t.turn];
        })).toEqual([1, 2]);
    });
});

test.describe('the computer', () => {
    const best = (page, size, first, moves, skill = { playouts: 200 }) => page.evaluate(
        ([s, f, m, k]) => bestMove(new Table(s, f, m), k), [size, first, moves, skill]);

    test('wins when it can, and blocks when it must, however weak', async ({ page }) => {
        const weak = { playouts: 1, slip: 1 };
        for (let n = 0; n < 5; n++) {
            expect([9, 14]).toContain(await best(page, 5, 1, weave([0, 2, 4, 20, 22], [10, 11, 12, 13]), weak));
            // Red threatens at 22 only, as Blue has 21.
            expect(await best(page, 5, 1, weave([2, 7, 12, 17], [0, 4, 21]), weak)).toBe(22);
        }
    });

    test('always plays on an empty cell, to the very end', async ({ page }) => {
        expect(await page.evaluate(() => {
            for (let n = 0; n < 20; n++) {
                const t = new Table(5, n % 2 ? RED : BLUE);
                while (!t.outcome()) {
                    const at = bestMove(t, { playouts: 20, slip: 0.5 });
                    if (!t.canPlay(at)) return [t.moves, at];
                    t.play(at);
                }
            }
            return 'fine';
        })).toBe('fine');
    });

    test('looks without touching the board it was given', async ({ page }) => {
        expect(await page.evaluate(() => {
            const t = new Table(7, RED, [24, 10, 12]);
            const before = JSON.stringify(t);
            bestMove(t, { playouts: 300 });
            return JSON.stringify(t) === before;
        })).toBe(true);
    });

    test('mends a bridge that is broken into', async ({ page }) => {
        // Blue: 11 and 22 share cells 12 and... on a 9 board, r,c = (4,2) to (3,4) share (3,3) and (4,3).
        const at = (r, c) => r * 9 + c;
        const moves = weave(
            [at(0, 8), at(8, 0), at(0, 7), at(8, 1), at(4, 3)],
            [at(4, 2), at(3, 4), at(5, 0), at(2, 6)]);
        expect(await best(page, 9, 1, moves, { playouts: 3000 })).toBe(at(3, 3));
    });

    test('takes a strong opening and leaves a weak one', async ({ page }) => {
        const skill = { playouts: 50, swap: true };
        for (let n = 0; n < 5; n++) {
            expect(await best(page, 7, 1, [24], skill)).toBe(-1);
            expect(await best(page, 7, 1, [0], skill)).not.toBe(-1);
        }
        expect(await best(page, 7, 1, [24], { playouts: 200 })).not.toBe(-1); // not every place swaps
    });

    test('beats a player who picks cells by chance, nearly always', async ({ page }) => {
        expect(await page.evaluate(() => {
            let wins = 0;
            for (let n = 0; n < 20; n++) {
                const t = new Table(7, n % 2 ? RED : BLUE);
                let end = null;
                while (!(end = t.outcome())) {
                    const free = [...t.cells.keys()].filter((i) => t.canPlay(i));
                    t.play(t.turn === BLUE ? bestMove(t, { playouts: 300 }) : free[Math.floor(Math.random() * free.length)]);
                }
                wins += end.winner === BLUE;
            }
            return wins;
        })).toBeGreaterThanOrEqual(19);
    });

    test('hints say why', async ({ page }) => {
        const why = (size, moves, at) => page.evaluate(([s, m, a]) => reasonFor(new Table(s, RED, m), a), [size, moves, at]);
        expect(await why(5, weave([2, 7, 12, 17], [0, 4, 20, 24]), 22)).toBe('win');
        expect(await why(5, weave([0, 2, 4, 20], [10, 11, 12, 13]), 14)).toBe('block');
        expect(await why(11, [60, 0], 60 - 11 * 2 + 1)).toBe('bridge');
        expect(await why(11, [60, 0], 71)).toBe('strong');
        expect(await why(11, [60], -1)).toBe('swap');
    });
});

test.describe('the twelve places', () => {
    test('each has a name, a verse, a tip and a board, up to the full 11 by 11', async ({ page }) => {
        const places = await page.evaluate(() => PLACES);
        expect(places).toHaveLength(12);
        expect(new Set(places.map((p) => p.name)).size).toBe(12);
        for (const p of places) {
            expect(p.verse && p.tip).toBeTruthy();
            expect(p.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
            expect(p.size).toBeGreaterThanOrEqual(5);
            expect(p.size).toBeLessThanOrEqual(11);
        }
        expect(places.at(-1).size).toBe(11);
    });

    test('boards never shrink, and Blue opens in some, on a cell worth thinking about', async ({ page }) => {
        const places = await page.evaluate(() => PLACES);
        places.slice(1).forEach((p, i) => expect(p.size).toBeGreaterThanOrEqual(places[i].size));
        const blue = places.filter((p) => p.first === 2);
        expect(blue.length).toBeGreaterThan(1);
        for (const p of blue) {
            expect(p.skill.open.length).toBeGreaterThan(1);
            const at = await page.evaluate(({ size, skill }) => bestMove(new Table(size, BLUE), skill), p);
            expect(p.skill.open).toContain(at);
        }
    });
});
