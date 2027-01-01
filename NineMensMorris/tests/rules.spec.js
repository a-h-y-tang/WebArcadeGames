const { test, expect } = require('@playwright/test');
const { gameUrl } = require('../../shared/test-helpers/touch');

// The rules and the computer (rules.js, places.js), without the screen.

test.beforeEach(async ({ page }) => {
    await page.goto(gameUrl('NineMensMorris'));
    await page.evaluate(() => {
        /** A position from lists of points. */
        window.at = (board, white, black, turn = WHITE, hand = [0, 0]) => {
            const cells = board.points.map((_, i) => (white.includes(i) ? WHITE : black.includes(i) ? BLACK : EMPTY));
            return { cells, hand: [0, ...hand], turn, trail: [] };
        };
        window.text = (turns) => turns.map((t) => `${t.from}>${t.to}x${t.take}`);
        window.steps = (board, pos) => [...new Set(turnsFor(board, pos).map((t) => `${t.from}-${t.to}`))].sort();
        // The same "random" numbers every time, so a test cannot fail by luck.
        window.dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    });
});

test.describe('the boards', () => {
    test('nine men\'s morris has 24 points and the 16 mills', async ({ page }) => {
        const board = await page.evaluate(() => ({ n: BOARDS.nine.points.length, men: BOARDS.nine.men, mills: BOARDS.nine.mills }));
        expect(board.n).toBe(24);
        expect(board.men).toBe(9);
        const sorted = (list) => list.map((m) => [...m].sort((a, b) => a - b).join()).sort();
        expect(sorted(board.mills)).toEqual(sorted([
            [0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23],
            [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23],
        ]));
    });

    test('nine men\'s morris joins the right points', async ({ page }) => {
        expect(await page.evaluate(() => BOARDS.nine.near)).toEqual([
            [1, 9], [0, 2, 4], [1, 14], [4, 10], [1, 3, 5, 7], [4, 13], [7, 11], [4, 6, 8], [7, 12],
            [0, 10, 21], [3, 9, 11, 18], [6, 10, 15], [8, 13, 17], [5, 12, 14, 20], [2, 13, 23],
            [11, 16], [15, 17, 19], [12, 16], [10, 19], [16, 18, 20, 22], [13, 19], [9, 22], [19, 21, 23], [14, 22],
        ]);
    });

    test('six men\'s morris has 16 points, and mills only on the squares', async ({ page }) => {
        const b = await page.evaluate(() => ({ n: BOARDS.six.points.length, men: BOARDS.six.men, mills: BOARDS.six.mills.length, near: BOARDS.six.near[1] }));
        expect(b).toEqual({ n: 16, men: 6, mills: 8, near: [0, 2, 4] });
    });

    test('twelve men\'s morris adds the four corner lines', async ({ page }) => {
        const b = await page.evaluate(() => ({ n: BOARDS.twelve.points.length, men: BOARDS.twelve.men, mills: BOARDS.twelve.mills.length, near: BOARDS.twelve.near[3] }));
        expect(b).toEqual({ n: 24, men: 12, mills: 20, near: [0, 4, 6, 10] });
    });

    test('every connection runs both ways', async ({ page }) => {
        expect(await page.evaluate(() => Object.values(BOARDS).every((b) =>
            b.near.every((list, i) => list.every((j) => b.near[j].includes(i)))))).toBe(true);
    });
});

test.describe('turns', () => {
    test('while placing, a stone may go on any empty point', async ({ page }) => {
        const got = await page.evaluate(() => {
            const pos = playTurn(BOARDS.nine, newPosition(BOARDS.nine), { from: -1, to: 5, take: -1 });
            return { pos, n: turnsFor(BOARDS.nine, pos).length };
        });
        expect(got.pos.cells[5]).toBe(1);
        expect(got.pos.hand).toEqual([0, 8, 9]);
        expect(got.pos.turn).toBe(2);
        expect(got.n).toBe(23);
    });

    test('playing a turn leaves the old position alone', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = newPosition(BOARDS.nine);
            const before = JSON.stringify(pos);
            playTurn(BOARDS.nine, pos, { from: -1, to: 5, take: -1 });
            return JSON.stringify(pos) === before;
        })).toBe(true);
    });

    test('with none in hand, stones slide along a line', async ({ page }) => {
        expect(await page.evaluate(() => steps(BOARDS.nine, at(BOARDS.nine, [0, 3, 6, 8], [23, 22, 16, 19]))))
            .toEqual(['0-1', '0-9', '3-10', '3-4', '6-11', '6-7', '8-12', '8-7'].sort());
    });

    test('three stones may fly anywhere', async ({ page }) => {
        const got = await page.evaluate(() => {
            const pos = at(BOARDS.nine, [0, 4, 23], [9, 10, 18, 19]);
            return { n: steps(BOARDS.nine, pos).length, phase: phaseOf(BOARDS.nine, pos, WHITE), black: phaseOf(BOARDS.nine, pos, BLACK) };
        });
        expect(got).toEqual({ n: 3 * 17, phase: 'flying', black: 'moving' });
    });

    test('there is no flying in six men\'s morris', async ({ page }) => {
        const got = await page.evaluate(() => {
            const pos = at(BOARDS.six, [0, 4, 15], [9, 10, 12, 8]);
            return { phase: phaseOf(BOARDS.six, pos, WHITE), steps: steps(BOARDS.six, pos) };
        });
        expect(got.phase).toBe('moving');
        expect(got.steps).not.toContain('0-5');
    });

    test('a mill takes one stone, from outside a mill if there is one', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = at(BOARDS.nine, [0, 1], [9, 10, 11, 5], WHITE, [5, 5]);
            return text(turnsFor(BOARDS.nine, pos).filter((t) => t.to === 2));
        })).toEqual(['-1>2x5']);
    });

    test('if every stone is in a mill, any may be taken', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = at(BOARDS.nine, [0, 1], [9, 10, 11], WHITE, [5, 5]);
            return turnsFor(BOARDS.nine, pos).filter((t) => t.to === 2).map((t) => t.take);
        })).toEqual([9, 10, 11]);
    });

    test('a stone leaving a mill does not count as still in it', async ({ page }) => {
        expect(await page.evaluate(() => {
            // 1 slides to 4: the mill 0 1 2 opens and no other is made.
            const pos = at(BOARDS.nine, [0, 1, 2, 18], [9, 10, 23, 22]);
            return text(turnsFor(BOARDS.nine, pos).filter((t) => t.from === 1));
        })).toEqual(['1>4x-1']);
    });

    test('opening and closing a mill takes a stone each time', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = at(BOARDS.nine, [0, 4, 2, 18], [9, 10, 23, 22]);
            const next = playTurn(BOARDS.nine, pos, { from: 4, to: 1, take: 23 });
            return [next.cells[4], next.cells[1], next.cells[23], next.turn];
        })).toEqual([0, 1, 0, 2]);
    });
});

test.describe('how a game ends', () => {
    const end = (page, fn) => page.evaluate(fn);

    test('it goes on while both sides can play', async ({ page }) => {
        expect(await end(page, () => outcome(BOARDS.nine, newPosition(BOARDS.nine)))).toBe(null);
    });

    test('two stones is a loss', async ({ page }) => {
        expect(await end(page, () => outcome(BOARDS.nine, at(BOARDS.nine, [0, 1, 9, 16], [5, 12], BLACK))))
            .toEqual({ winner: 1, why: 'few' });
    });

    test('two on the board with more in hand is not a loss', async ({ page }) => {
        expect(await end(page, () => outcome(BOARDS.nine, at(BOARDS.nine, [0, 1, 9, 16], [5, 12], BLACK, [4, 5])))).toBe(null);
    });

    test('having no move is a loss', async ({ page }) => {
        expect(await end(page, () => outcome(BOARDS.nine, at(BOARDS.nine, [0, 1, 2, 3], [9, 4, 14, 10]))))
            .toEqual({ winner: 2, why: 'stuck' });
    });

    test('a board filled in the placing is a draw', async ({ page }) => {
        expect(await end(page, () => {
            const all = BOARDS.twelve.points.map((_, i) => i);
            return outcome(BOARDS.twelve, at(BOARDS.twelve, all.filter((i) => i % 2), all.filter((i) => i % 2 === 0)));
        })).toEqual({ winner: 0, why: 'full' });
    });

    test('the same position three times is a draw', async ({ page }) => {
        const got = await end(page, () => {
            let pos = at(BOARDS.nine, [0, 3, 6, 8], [23, 22, 16, 19]);
            const seen = [];
            const shuffle = [[0, 1], [23, 14], [1, 0], [14, 23]];
            for (let i = 0; i < 12 && !outcome(BOARDS.nine, pos); i++) {
                const [from, to] = shuffle[i % 4];
                pos = playTurn(BOARDS.nine, pos, { from, to, take: -1 });
                seen.push(i);
            }
            return { turns: seen.length, end: outcome(BOARDS.nine, pos) };
        });
        // The first position came before any turn, so it is the one after turn 1 that comes back.
        expect(got).toEqual({ turns: 9, end: { winner: 0, why: 'repeat' } });
    });

    test('fifty turns without a mill is a draw, and a mill starts the count again', async ({ page }) => {
        const got = await end(page, () => {
            const pos = at(BOARDS.nine, [0, 4, 2, 18], [9, 10, 23, 22]);
            pos.trail = Array.from({ length: QUIET_LIMIT - 1 }, (_, i) => `x${i}`);
            const quiet = playTurn(BOARDS.nine, pos, { from: 4, to: 5, take: -1 });
            const mill = playTurn(BOARDS.nine, pos, { from: 4, to: 1, take: 9 });
            return [outcome(BOARDS.nine, quiet), outcome(BOARDS.nine, mill), mill.trail.length, QUIET_LIMIT];
        });
        expect(got).toEqual([{ winner: 0, why: 'quiet' }, null, 0, 50]);
    });
});

test.describe('the computer', () => {
    test('completes a mill', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = at(BOARDS.nine, [5, 17], [0, 1], BLACK, [7, 7]);
            const t = bestTurn(BOARDS.nine, pos, { nodes: 500 }, dice(1));
            return [t.to, t.take >= 0];
        })).toEqual([2, true]);
    });

    test('blocks a mill', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = at(BOARDS.nine, [0, 1], [12], BLACK, [7, 8]);
            return bestTurn(BOARDS.nine, pos, { nodes: 500 }, dice(1)).to;
        })).toBe(2);
    });

    test('takes the last stone it needs rather than anything slower', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = at(BOARDS.nine, [3, 13, 22], [0, 4, 2, 18], BLACK);
            const t = bestTurn(BOARDS.nine, pos, { nodes: 2000 }, dice(3));
            return outcome(BOARDS.nine, playTurn(BOARDS.nine, pos, t));
        })).toEqual({ winner: 2, why: 'few' });
    });

    test('only ever plays legal turns, on every board and at any strength', async ({ page }) => {
        expect(await page.evaluate(() => {
            const bad = [];
            for (const [name, board] of Object.entries(BOARDS)) {
                for (const skill of [{ nodes: 1, slip: 1 }, { nodes: 60, slip: 0.2 }]) {
                    const random = dice(7);
                    let pos = newPosition(board);
                    let n = 0;
                    for (; n < 400 && !outcome(board, pos); n++) {
                        const t = bestTurn(board, pos, skill, random);
                        if (!text(turnsFor(board, pos)).includes(text([t])[0])) bad.push([name, t]);
                        pos = playTurn(board, pos, t);
                    }
                    if (n === 400) bad.push([name, 'never ended']);
                }
            }
            return bad;
        })).toEqual([]);
    });

    test('can finish a turn already begun', async ({ page }) => {
        expect(await page.evaluate(() => {
            const pos = at(BOARDS.nine, [0, 1], [5, 13], WHITE, [7, 7]);
            const t = bestTurn(BOARDS.nine, pos, { nodes: 200 }, dice(1), { from: -1, to: 2 });
            return [t.from, t.to, [5, 13].includes(t.take)];
        })).toEqual([-1, 2, true]);
    });

    test('looking further beats looking less far', async ({ page }) => {
        test.setTimeout(30_000);
        const won = await page.evaluate(() => {
            let score = 0;
            for (let g = 0; g < 10; g++) {
                const random = dice(100 + g);
                const strong = g % 2 ? WHITE : BLACK;
                let pos = newPosition(BOARDS.nine);
                while (!outcome(BOARDS.nine, pos)) {
                    const skill = pos.turn === strong ? { nodes: 1500 } : { nodes: 1, slip: 0.2 };
                    pos = playTurn(BOARDS.nine, pos, bestTurn(BOARDS.nine, pos, skill, random));
                }
                if (outcome(BOARDS.nine, pos).winner === strong) score++;
            }
            return score;
        });
        expect(won).toBeGreaterThanOrEqual(8);
    });
});

test('there are twelve places, each with a verse, a tip and a stronger opponent', async ({ page }) => {
    const places = await page.evaluate(() => PLACES);
    expect(places).toHaveLength(12);
    expect(new Set(places.map((p) => p.name)).size).toBe(12);
    for (const p of places) {
        expect(['six', 'nine', 'twelve']).toContain(p.board);
        expect(p.verse.length).toBeGreaterThan(10);
        expect(p.ref).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
        expect(p.tip.length).toBeLessThanOrEqual(80);
    }
    for (let i = 1; i < 12; i++) {
        expect(places[i].skill.nodes).toBeGreaterThanOrEqual(places[i - 1].skill.nodes);
        expect(places[i].skill.slip).toBeLessThanOrEqual(places[i - 1].skill.slip);
    }
    expect(places[0].board).toBe('nine');
    expect(places[11]).toMatchObject({ board: 'nine', skill: { slip: 0 } });
});
