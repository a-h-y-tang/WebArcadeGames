// The rules and the computer, called directly: nothing here plays through the page.
const { test, expect } = require('@playwright/test');
const { URL, cellsOf, sq } = require('./helpers');

test.beforeEach(async ({ page }) => {
    await page.goto(URL);
    await page.evaluate(() => {
        // A seeded stand-in for Math.random.
        window.dice = (seed) => () => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed / 2147483648;
        };
    });
});

/** The turns a side has, as "from>square>square xN", sorted. */
const turns = (page, drawing, side) => page.evaluate(([cells, s]) => turnsFor(cells, s)
    .map((t) => `${[t.from, ...t.path].join('>')}${t.takes.length ? ` x${t.takes.length}` : ''}`).sort(), [cellsOf(drawing), side]);
const say = (squares, taken = 0) => squares.map(([r, c]) => sq(r, c)).join('>') + (taken ? ` x${taken}` : '');

/** Plays the turn that follows these squares and returns the new cells. */
const played = (page, drawing, side, squares) => page.evaluate(([cells, turn, want]) => {
    const t = turnsFor(cells, turn).find((u) => [u.from, ...u.path].join() === want);
    return playTurn({ cells, turn, trail: [] }, t).cells;
}, [cellsOf(drawing), side, squares.map(([r, c]) => sq(r, c)).join()]);

test.describe('moving', () => {
    test('the opening has twelve men a side and seven turns each', async ({ page }) => {
        const pos = await page.evaluate(() => opening(1));
        expect(pos.cells).toEqual(cellsOf(`
            .b.b.b.b
            b.b.b.b.
            .b.b.b.b
            ........
            ........
            r.r.r.r.
            .r.r.r.r
            r.r.r.r.`));
        expect(pos.turn).toBe(1);
        expect(await page.evaluate(() => [1, 2].map((s) => turnsFor(opening(s).cells, s).length))).toEqual([7, 7]);
    });

    test('men go forward only, kings both ways', async ({ page }) => {
        const board = (piece) => `
            ........
            ........
            ........
            ........
            ...${piece}....
            ........
            ........
            ........`;
        const from = [4, 3];
        const up = [[3, 2], [3, 4]], down = [[5, 2], [5, 4]];
        const list = (...to) => to.map((t) => say([from, t])).sort();
        expect(await turns(page, board('r'), 1)).toEqual(list(...up));
        expect(await turns(page, board('b'), 2)).toEqual(list(...down));
        expect(await turns(page, board('R'), 1)).toEqual(list(...up, ...down));
        expect(await turns(page, board('B'), 2)).toEqual(list(...up, ...down));
    });

    test('pieces do not wrap around the edge of the board', async ({ page }) => {
        expect(await turns(page, `
            ........
            ........
            ........
            r.......
            .......r
            ........
            ........
            ........`, 1)).toEqual([say([[4, 7], [3, 6]]), say([[3, 0], [2, 1]])].sort());
    });
});

test.describe('jumping', () => {
    test('a jump must be taken when there is one', async ({ page }) => {
        expect(await turns(page, `
            ........
            ........
            ........
            ........
            ...b....
            ..r.....
            ........
            ......r.`, 1)).toEqual([say([[5, 2], [3, 4]], 1)]);
    });

    test('a jump needs an enemy, and an empty square beyond', async ({ page }) => {
        const got = await turns(page, `
            ........
            ........
            ........
            ....b...
            .r.b....
            ..r.....
            ........
            ........`, 1);
        expect(got.every((t) => !t.includes('x'))).toBe(true);
    });

    test('men do not jump backward; kings do', async ({ page }) => {
        const board = (piece) => `
            ........
            ........
            ........
            ..${piece}.....
            ...b....
            ........
            ........
            ........`;
        expect((await turns(page, board('r'), 1)).some((t) => t.includes('x'))).toBe(false);
        expect(await turns(page, board('R'), 1)).toEqual([say([[3, 2], [5, 4]], 1)]);
    });

    test('a jump goes on as long as it can, by either way', async ({ page }) => {
        const drawing = `
            ........
            ........
            ...b.b..
            ........
            ...b....
            ..r.....
            ........
            ........`;
        expect(await turns(page, drawing, 1)).toEqual([
            say([[5, 2], [3, 4], [1, 2]], 2), say([[5, 2], [3, 4], [1, 6]], 2)].sort());
        const after = await played(page, drawing, 1, [[5, 2], [3, 4], [1, 2]]);
        expect(after[sq(1, 2)]).toBe(1);
        expect([sq(4, 3), sq(2, 3), sq(3, 4), sq(5, 2)].map((i) => after[i])).toEqual([0, 0, 0, 0]);
        expect(after[sq(2, 5)]).toBe(2);
    });

    test('a king may come round to the square it left', async ({ page }) => {
        const square = `
            ........
            ........
            ...b.b..
            ..R.....
            ...b.b..
            ........
            ........
            ........`;
        const back = [[3, 2], [1, 4], [3, 6], [5, 4], [3, 2]];
        const after = await played(page, square, 1, back);
        expect(after.filter(Boolean)).toEqual([3]);
        expect(after[sq(3, 2)]).toBe(3);
    });

    test('a man reaching the far row is crowned, and its turn ends there', async ({ page }) => {
        const drawing = `
            ........
            ..b.b...
            .r......
            ........
            ........
            ........
            ........
            ........`;
        expect(await turns(page, drawing, 1)).toEqual([say([[2, 1], [0, 3]], 1)]);
        const after = await played(page, drawing, 1, [[2, 1], [0, 3]]);
        expect(after[sq(0, 3)]).toBe(3);
        expect(after[sq(1, 4)]).toBe(2);
    });
});

test.describe('the end of a game', () => {
    const end = (page, drawing, turn) => page.evaluate(([cells, t]) => outcome({ cells, turn: t, trail: [] }), [cellsOf(drawing), turn]);

    test('a side with no pieces, or no move, has lost', async ({ page }) => {
        const empty = `
            ........
            ........
            ........
            ........
            ........
            ........
            ........
            r.......`;
        expect(await end(page, empty, 1)).toBeNull();
        expect(await end(page, empty, 2)).toEqual({ winner: 1, why: 'taken' });
        const shut = `
            ........
            ........
            ........
            ........
            ........
            ........
            .......b
            ......r.`;
        expect(await end(page, shut, 2)).toEqual({ winner: 1, why: 'stuck' });
    });

    test('the same position three times is a draw', async ({ page }) => {
        const got = await page.evaluate(([cells, a, a2, b, b2]) => {
            let pos = newPosition(cells, 1);
            const shuffle = [[a, a2], [b, b2], [a2, a], [b2, b]];
            let n = 0;
            for (; n < 20 && !outcome(pos); n++) {
                const [from, to] = shuffle[n % 4];
                pos = playTurn(pos, { from, path: [to], takes: [] });
            }
            return [n, outcome(pos)];
        }, [cellsOf(`
            .......B
            ........
            ........
            ........
            ........
            ........
            ........
            R.......`), sq(7, 0), sq(6, 1), sq(0, 7), sq(1, 6)]);
        expect(got).toEqual([8, { winner: 0, why: 'repeat' }]);
    });

    test('forty moves each of kings wandering is a draw; a jump or a man moved starts the count again', async ({ page }) => {
        const cells = cellsOf(`
            .......B
            ........
            ........
            ........
            ........
            ........
            ...r....
            R.......`);
        const got = await page.evaluate(([c, king, kingTo, man, manTo]) => {
            const pos = newPosition(c, 1);
            pos.trail = Array.from({ length: QUIET_LIMIT }, (_, i) => `x${i}`);
            const quiet = playTurn(pos, { from: king, path: [kingTo], takes: [] });
            const moved = playTurn(pos, { from: man, path: [manTo], takes: [] });
            return [outcome(pos), outcome(quiet), outcome(moved), quietTurns(quiet), quietTurns(moved), QUIET_LIMIT];
        }, [cells, sq(7, 0), sq(6, 1), sq(6, 3), sq(5, 2)]);
        expect(got).toEqual([null, { winner: 0, why: 'quiet' }, null, 80, 0, 80]);
    });
});

test.describe('the computer', () => {
    const best = (page, drawing, turn, nodes = 2000) => page.evaluate(([cells, t, n]) => {
        const pos = newPosition(cells, t);
        return bestTurn(pos, { nodes: n }, dice(5));
    }, [cellsOf(drawing), turn, nodes]);

    test('takes two pieces rather than one', async ({ page }) => {
        for (const nodes of [0, 2000]) { // even when it may only look one turn ahead
            const t = await best(page, `
                ...b....
                b...b...
                .r...r..
                ........
                ...r....
                ........
                ........
                r.......`, 2, nodes);
            expect(t.path).toEqual([sq(3, 2), sq(5, 4)]);
        }
    });

    test('does not walk into a jump when there is another way', async ({ page }) => {
        const t = await best(page, `
            ........
            ........
            ...b....
            ........
            .r......
            ........
            ........
            ........`, 2);
        expect(t.path).toEqual([sq(3, 4)]);
    });

    test('with no turn to play it gives none', async ({ page }) => {
        expect(await best(page, `
            ........
            ........
            ........
            ........
            ........
            ........
            ........
            r.......`, 2)).toBeNull();
    });

    test('only ever plays legal turns, at any strength, and every game ends', async ({ page }) => {
        test.setTimeout(30_000);
        expect(await page.evaluate(() => {
            const bad = [];
            for (const skill of [{ nodes: 1, slip: 1 }, { nodes: 60, slip: 0.2 }, { nodes: 400 }]) {
                for (let seed = 1; seed <= 4; seed++) {
                    const random = dice(seed);
                    let pos = opening(seed % 2 + 1);
                    let n = 0;
                    for (; n < 1200 && !outcome(pos); n++) {
                        const before = pos.cells.join('');
                        const t = bestTurn(pos, skill, random);
                        if (pos.cells.join('') !== before) bad.push('the search changed the board');
                        if (!turnsFor(pos.cells, pos.turn).some((u) => JSON.stringify(u) === JSON.stringify(t))) bad.push(t);
                        pos = playTurn(pos, t);
                    }
                    if (n === 1200) bad.push('never ended');
                }
            }
            return bad;
        })).toEqual([]);
    });

    test('looking further beats looking less far', async ({ page }) => {
        test.setTimeout(40_000);
        const won = await page.evaluate(() => {
            let score = 0;
            for (let g = 0; g < 10; g++) {
                const random = dice(100 + g);
                const strong = 1 + (g % 2);
                let pos = opening(1);
                while (!outcome(pos)) {
                    pos = playTurn(pos, bestTurn(pos, pos.turn === strong ? { nodes: 1500 } : { nodes: 1, slip: 0.2 }, random));
                }
                if (outcome(pos).winner === strong) score++;
            }
            return score;
        });
        expect(won).toBeGreaterThanOrEqual(8);
    });
});

test('there are twelve tables, each with a verse, a tip and a stronger opponent', async ({ page }) => {
    const tables = await page.evaluate(() => TABLES);
    expect(tables).toHaveLength(12);
    expect(new Set(tables.map((t) => t.name)).size).toBe(12);
    tables.forEach((t, i) => {
        expect(t.verse.length).toBeGreaterThan(10);
        expect(t.ref).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
        expect(t.tip.length).toBeLessThanOrEqual(80);
        if (!i) return;
        expect(t.skill.nodes).toBeGreaterThanOrEqual(tables[i - 1].skill.nodes);
        expect(t.skill.slip).toBeLessThanOrEqual(tables[i - 1].skill.slip);
    });
    expect(tables[11].skill.slip).toBe(0);
});
