const { test, expect } = require('@playwright/test');
const { open, weave } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

/** What `new Table(size, first, moves).outcome()` says. */
const outcome = (page, moves, size = 15, first = 1) => page.evaluate(
    ([m, s, f]) => new Table(s, f, m).outcome(), [moves, size, first],
);
/** The point chosen by a computer that never slips. */
const best = (page, moves, nodes = 1500, first = 1) => page.evaluate(
    ([m, n, f]) => bestPoint(15, f, m, { nodes: n }), [moves, nodes, first],
);
const at = (row, col) => row * 15 + col;
const FAR = [0, 30, 60, 90, 14, 44];

test.describe('the rules', () => {
    for (const [name, dr, dc] of [['across', 0, 1], ['down', 1, 0], ['diagonal', 1, 1], ['other diagonal', 1, -1]]) {
        test(`five in a row wins: ${name}`, async ({ page }) => {
            const five = [0, 1, 2, 3, 4].map((k) => at(5 + k * dr, 7 + k * dc));
            expect(await outcome(page, weave(five.slice(0, 4), FAR.slice(0, 4)))).toBeNull();
            const end = await outcome(page, weave(five, FAR.slice(0, 4)));
            expect(end.winner).toBe(1);
            expect([...end.line].sort((a, b) => a - b)).toEqual([...five].sort((a, b) => a - b));
        });
    }

    test('six in a row wins too, and the whole line is shown', async ({ page }) => {
        const six = [3, 4, 5, 7, 8, 6].map((c) => at(7, c));
        const end = await outcome(page, weave(six, FAR.slice(0, 5)));
        expect(end.winner).toBe(1);
        expect(end.line).toHaveLength(6);
    });

    test('a row does not carry on round the edge of the board', async ({ page }) => {
        const wrapped = [at(3, 12), at(3, 13), at(3, 14), at(4, 0), at(4, 1)];
        expect(await outcome(page, weave(wrapped, FAR.slice(1, 5)))).toBeNull();
    });

    test('White wins with five as well, and may be the first to play', async ({ page }) => {
        const five = [3, 4, 5, 6, 7].map((c) => at(7, c));
        expect((await outcome(page, weave([...FAR.slice(0, 5)], five))).winner).toBe(2);
        expect((await outcome(page, weave(five, FAR.slice(0, 4)), 15, 2)).winner).toBe(2);
    });

    test('it is a draw once neither side has room left for five', async ({ page }) => {
        // Pairs of colours, shifted from row to row, leave no five anywhere.
        const drawn = await page.evaluate(() => {
            const size = 11, black = [], white = [];
            for (let i = 0; i < size * size; i++) {
                const [r, c] = [Math.floor(i / size), i % size];
                ((c + 2 * r) % 4 < 2 ? black : white).push(i);
            }
            const moves = [];
            while (black.length || white.length) {
                const next = moves.length % 2 ? white : black;
                if (!next.length) break;
                moves.push(next.pop());
            }
            const at = moves.findIndex((_, n) => new Table(size, BLACK, moves.slice(0, n)).outcome());
            return { at, all: moves.length, end: new Table(size, BLACK, moves.slice(0, at)).outcome() };
        });
        expect(drawn.end.winner).toBe(0);
        expect(drawn.at).toBeGreaterThan(20);
        expect(drawn.at).toBeLessThanOrEqual(drawn.all);
    });

    test('undoing every move leaves the counts as they were', async ({ page }) => {
        expect(await page.evaluate(() => {
            const look = (t) => JSON.stringify([t.cells, t.counts, t.pull, t.total, t.open, t.near.map((s) => s && [...s].map((x) => [...x].sort()))]);
            const t = new Table(11, BLACK);
            const before = look(t);
            const moves = [60, 61, 49, 72, 48, 50, 71, 59, 62, 37, 5, 38, 39, 40, 41];
            for (const m of moves) t.play(m);
            const changed = look(t) !== before;
            for (const _ of moves) t.undo();
            return changed && look(t) === before;
        })).toBe(true);
    });
});

test.describe('the computer', () => {
    test('opens in the middle', async ({ page }) => {
        expect(await best(page, [], 1, 2)).toBe(at(7, 7));
    });

    test('takes five when it can, rather than block', async ({ page }) => {
        const moves = weave([at(3, 3), at(3, 4), at(3, 5), at(3, 6), 0], [at(9, 3), at(9, 4), at(9, 5), at(9, 6)]);
        expect([at(9, 2), at(9, 7)]).toContain(await best(page, moves, 1));
    });

    test('blocks a four, even at its weakest and when it slips', async ({ page }) => {
        const moves = weave([at(9, 0), at(9, 1), at(9, 2), at(9, 3)], [0, 30, 60]);
        expect(await page.evaluate((m) => Array.from({ length: 20 }, () => bestPoint(15, BLACK, m, { nodes: 1, slip: 1 })), moves))
            .toEqual(Array(20).fill(at(9, 4)));
    });

    test('blocks an open three', async ({ page }) => {
        const moves = weave([at(7, 5), at(7, 6), at(7, 7)], [0, 14]);
        expect([at(7, 3), at(7, 4), at(7, 8), at(7, 9)]).toContain(await best(page, moves));
    });

    test('makes an open four', async ({ page }) => {
        const moves = weave([0, 14, 210, 224], [at(7, 5), at(7, 6), at(7, 7)]);
        expect([at(7, 4), at(7, 8)]).toContain(await best(page, moves));
    });

    test('finds a win by one four after another', async ({ page }) => {
        // Two threes blocked at one end meet at (7, 7): a four each way.
        const mine = [at(7, 4), at(7, 5), at(7, 6), at(4, 7), at(5, 7), at(6, 7)];
        const moves = weave(mine, [at(7, 3), at(3, 7), 0, 14, 210, 224]);
        expect(await best(page, moves)).toBe(at(7, 7));
        expect(await page.evaluate((m) => fourWin(new Table(15, BLACK, m), BLACK, { left: 200 }), moves)).toBe(at(7, 7));
        expect(await page.evaluate((m) => fourWin(new Table(15, BLACK, m), WHITE, { left: 200 }), moves)).toBe(-1);
    });

    test('always plays an empty point, on every board and at every strength', async ({ page }) => {
        const bad = await page.evaluate(() => PLACES.filter(({ size, first, skill }) => {
            const t = new Table(size, first);
            while (t.moves.length < 24 && !t.outcome()) {
                const i = bestPoint(size, first, t.moves, { ...skill, nodes: Math.min(skill.nodes, 200) });
                if (t.cells[i] !== EMPTY) return true;
                t.play(i);
            }
            return false;
        }));
        expect(bad).toEqual([]);
    });

    test('a strong place beats a weak one', async ({ page }) => {
        test.setTimeout(60_000);
        const wins = await page.evaluate(() => {
            let strong = 0;
            for (let n = 0; n < 6; n++) {
                const first = n % 2 ? BLACK : WHITE; // Black is the strong one
                const t = new Table(15, first);
                while (!t.outcome()) t.play(bestPoint(15, first, t.moves, t.turn === BLACK ? { nodes: 400 } : PLACES[0].skill));
                if (t.outcome().winner === BLACK) strong++;
            }
            return strong;
        });
        expect(wins).toBeGreaterThanOrEqual(5);
    });

    test('answers quickly', async ({ page }) => {
        const slowest = await page.evaluate(() => {
            const skill = PLACES.at(-1).skill;
            const t = new Table(15, BLACK);
            let worst = 0;
            while (t.moves.length < 30 && !t.outcome()) {
                const from = performance.now();
                t.play(bestPoint(15, BLACK, t.moves, skill));
                worst = Math.max(worst, performance.now() - from);
            }
            return worst;
        });
        expect(slowest).toBeLessThan(2000); // far less in practice; test machines are shared
    });
});

test('there are twelve places, each with its verse, tip and a real board', async ({ page }) => {
    const places = await page.evaluate(() => PLACES);
    expect(places).toHaveLength(12);
    expect(new Set(places.map((p) => p.name)).size).toBe(12);
    for (const p of places) {
        expect(p.verse && p.tip).toBeTruthy();
        expect(p.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
        expect([11, 13, 15]).toContain(p.size);
        expect([1, 2]).toContain(p.first);
    }
});
