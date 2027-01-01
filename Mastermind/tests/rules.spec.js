// The rules, without the page.
const { test, expect } = require('@playwright/test');
const { KEYS, CLASSIC, open, five } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('marks', () => {
    const cases = [
        ['every stone in place', [0, 1, 2, 3], [0, 1, 2, 3], 4, 0],
        ['nothing right', [0, 0, 0, 0], [1, 2, 3, 4], 0, 0],
        ['right stones, all in the wrong place', [3, 2, 1, 0], [0, 1, 2, 3], 0, 4],
        ['some of each', [0, 2, 1, 4], [0, 1, 2, 3], 1, 2],
        ['a stone guessed too often counts once', [0, 0, 0, 1], [0, 2, 3, 4], 1, 0],
        ['two of a stone, both elsewhere', [5, 5, 1, 2], [1, 2, 5, 5], 0, 4],
        ['in place is counted before elsewhere', [1, 0, 0, 2], [0, 0, 1, 1], 1, 2],
        ['five places', [0, 1, 2, 3, 4], [4, 1, 2, 3, 0], 3, 2],
    ];
    for (const [name, row, code, inPlace, elsewhere] of cases) {
        test(name, async ({ page }) => {
            expect(await page.evaluate(([r, c]) => markRow(r, c), [row, code])).toEqual({ inPlace, elsewhere });
        });
    }
});

test.describe('the twelve questions', () => {
    test('the fourth is the classic game', async ({ page }) => {
        const q = await page.evaluate((n) => QUESTIONS[n], CLASSIC);
        expect(q).toMatchObject({ places: 4, stones: 6, repeats: true, guesses: 10 });
    });

    test('there are twelve, each with its own name and verse, and each can be shown', async ({ page }) => {
        const all = await page.evaluate(() => QUESTIONS);
        expect(all).toHaveLength(12);
        expect(new Set(all.map((q) => q.name)).size).toBe(12);
        expect(new Set(all.map((q) => q.ref)).size).toBe(12);
        const stones = await page.evaluate(() => STONES.length);
        for (const q of all) {
            expect(q.stones).toBeLessThanOrEqual(stones);
            if (!q.repeats) expect(q.stones).toBeGreaterThanOrEqual(q.places);
            expect(q.places).toBeLessThanOrEqual(5);
            expect(q.guesses).toBeLessThanOrEqual(10);
        }
    });

    test('hidden rows keep to the rules of their question, and reach every stone', async ({ page }) => {
        const bad = await page.evaluate(() => QUESTIONS.filter((q) => {
            const seen = new Set();
            for (let i = 0; i < 400; i++) {
                const code = hideRow(q);
                code.forEach((s) => seen.add(s));
                if (code.length !== q.places || code.some((s) => !Number.isInteger(s) || s < 0 || s >= q.stones)) return true;
                if (!q.repeats && new Set(code).size !== q.places) return true;
            }
            return seen.size !== q.stones;
        }));
        expect(bad).toEqual([]);
    });
});

test.describe('laying a row', () => {
    const lay = (page, moves) => page.evaluate(([q, m]) => {
        newGame(q, [0, 1, 2, 3]);
        for (const [fn, arg] of m) window.eval(fn)(arg);
        return { row: game.row, at: game.at };
    }, [CLASSIC, moves]);

    test('stones go in from the left', async ({ page }) => {
        expect(await lay(page, [['layStone', 2], ['layStone', 5]])).toEqual({ row: [2, 5, null, null], at: 2 });
    });

    test('a full row takes no more', async ({ page }) => {
        const moves = [1, 2, 3, 4, 5].map((s) => ['layStone', s]);
        expect(await lay(page, moves)).toEqual({ row: [1, 2, 3, 4], at: null });
    });

    test('a stone the question does not use is refused', async ({ page }) => {
        expect((await lay(page, [['layStone', 6], ['layStone', -1]])).row).toEqual([null, null, null, null]);
    });

    test('a place can be chosen, and its stone changed', async ({ page }) => {
        const moves = [...[1, 2, 3, 4].map((s) => ['layStone', s]), ['choosePlace', 1], ['layStone', 0]];
        expect(await lay(page, moves)).toEqual({ row: [1, 0, 3, 4], at: null });
    });

    test('after a stone laid further on, the next goes to the first gap that follows, round to the start', async ({ page }) => {
        expect(await lay(page, [['choosePlace', 3], ['layStone', 0]])).toEqual({ row: [null, null, null, 0], at: 0 });
    });

    test('taking away removes the last stone', async ({ page }) => {
        expect(await lay(page, [['layStone', 1], ['layStone', 2], ['takeStone']])).toEqual({ row: [1, null, null, null], at: 1 });
        expect(await lay(page, [['takeStone']])).toEqual({ row: [null, null, null, null], at: 0 });
    });

    test('taking away removes the stone in the chosen place', async ({ page }) => {
        const moves = [...[1, 2, 3].map((s) => ['layStone', s]), ['choosePlace', 0], ['takeStone']];
        expect(await lay(page, moves)).toEqual({ row: [null, 2, 3, null], at: 0 });
    });

    test('taking away in an empty chosen place removes the stone before it, or else the last', async ({ page }) => {
        const two = [['choosePlace', 2], ['layStone', 1]];
        expect(await lay(page, [...two, ['choosePlace', 3], ['takeStone']])).toEqual({ row: [null, null, null, null], at: 2 });
        expect(await lay(page, [...two, ['choosePlace', 0], ['takeStone']])).toEqual({ row: [null, null, null, null], at: 2 });
    });
});

test.describe('asking', () => {
    const ask = (page, rows, question = CLASSIC) => page.evaluate(([q, r]) => {
        newGame(q, [0, 1, 2, 3]);
        return r.map((row) => askRow(row));
    }, [question, rows]);

    test('an unfinished row is refused and costs nothing', async ({ page }) => {
        expect(await ask(page, [[0, 1, null, null]])).toEqual([{ ok: false, reason: 'short' }]);
        expect(await page.evaluate(() => game.guesses.length)).toBe(0);
    });

    test('a row already asked is refused and costs nothing', async ({ page }) => {
        const [first, second] = await ask(page, [[5, 5, 5, 5], [5, 5, 5, 5]]);
        expect(first.ok).toBe(true);
        expect(second).toEqual({ ok: false, reason: 'again' });
        expect(await page.evaluate(() => game.guesses.length)).toBe(1);
    });

    test('points: 100 for each question number and 50 for each guess left', async ({ page }) => {
        await ask(page, [[5, 5, 5, 5], [0, 1, 2, 3]]);
        expect(await page.evaluate(() => [game.phase, game.score, game.gained])).toEqual(['told', 800, { points: 800, bonus: 0 }]);
    });

    test('a hint shows one place that the last guess had wrong, once, for half the points', async ({ page }) => {
        const got = await page.evaluate((q) => {
            newGame(q, [0, 1, 2, 3]);
            askRow([0, 1, 5, 3]);
            const first = takeHint();
            const hint = game.hint;
            const second = takeHint();
            askRow([0, 1, 2, 3]);
            return { first, hint, second, score: game.score };
        }, CLASSIC);
        expect(got).toEqual({ first: true, hint: 2, second: false, score: 400 });
    });

    test('a miss costs a chance, and the same question comes again with other stones', async ({ page }) => {
        const got = await page.evaluate((q) => {
            newGame(q, [0, 1, 2, 3]);
            for (let i = 0; i < 10; i++) askRow([5, 5, i % 5, Math.floor(i / 5)]);
            const told = game.phase;
            next();
            return { told, phase: game.phase, chances: game.chances, question: game.question, guesses: game.guesses.length, code: game.code, score: game.score };
        }, CLASSIC);
        expect(got).toMatchObject({ told: 'told', phase: 'ask', chances: 2, question: CLASSIC, guesses: 0, score: 0 });
        expect(got.code).not.toEqual([0, 1, 2, 3]);
    });

    test('the third miss ends the game', async ({ page }) => {
        const got = await page.evaluate(() => {
            newGame(0, [0, 1, 2]);
            for (let m = 0; m < 3; m++) {
                for (let n = 0; game.phase === 'ask'; n++) {
                    const row = [n % 5, Math.floor(n / 5), 0];
                    if (row.join() !== game.code.join()) askRow(row);
                }
                next();
            }
            return [game.phase, game.won, game.chances];
        });
        expect(got).toEqual(['over', false, 0]);
    });

    test('the twelfth question wins the game, with 500 for each chance left', async ({ page }) => {
        const got = await page.evaluate(() => {
            newGame(0);
            let questions = 0;
            while (game.phase === 'ask') {
                questions++;
                askRow(game.code);
                next();
            }
            return { questions, won: game.won, score: game.score, gained: game.gained };
        });
        const most = await page.evaluate(() => QUESTIONS.reduce((sum, q, i) => sum + 100 * (i + 1) + 50 * (q.guesses - 1), 1500));
        expect(got).toMatchObject({ questions: 12, won: true, score: most });
        expect(got.gained.bonus).toBe(1500);
    });
});

test.describe('the top five', () => {
    test('keeps the best five, older first between equals', async ({ page }) => {
        const got = await page.evaluate(([key, list]) => {
            localStorage.setItem(key, JSON.stringify(list));
            return { low: rankOf(1000), zero: rankOf(0), tie: addScore('Ruth', 4000, 2), names: loadScores().map((s) => s.name) };
        }, [KEYS.scores, five]);
        expect(got).toEqual({ low: -1, zero: -1, tie: 2, names: ['Player 1', 'Player 2', 'Ruth', 'Player 3', 'Player 4'] });
    });

    test('damaged lists are read as far as they make sense', async ({ page }) => {
        const got = await page.evaluate((key) => [
            'not json', '{}', 'null', JSON.stringify([null, 3, { name: 'A' }, { name: 'B', score: -5, question: 1 },
                { name: 'C', score: 10, question: 13 }, { name: '  Mary   Ann of Bethany ', score: 10, question: 2 }]),
        ].map((raw) => { localStorage.setItem(key, raw); return loadScores(); }), KEYS.scores);
        expect(got).toEqual([[], [], [], [{ name: 'Mary Ann of', score: 10, question: 2 }]]);
    });
});
