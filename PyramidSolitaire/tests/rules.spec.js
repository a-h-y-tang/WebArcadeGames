// Unto the Hills: the hills themselves, the rules, and what is saved.
const { test, expect } = require('@playwright/test');
const { open, start, lay, climb } = require('./helpers');

test.describe('the hills', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each with a verse, a sound shape and several deals', async ({ page }) => {
        const hills = await page.evaluate(() => HILLS);
        expect(hills).toHaveLength(12);
        expect(new Set(hills.map((h) => h.name)).size).toBe(12);
        const deals = hills.flatMap((h) => h.deals);
        expect(new Set(deals).size).toBe(deals.length);
        for (const { name, verse, ref, shape, deals: own } of hills) {
            expect(verse.length, name).toBeGreaterThan(20);
            expect(ref, name).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
            expect(own.length, name).toBeGreaterThanOrEqual(6);
            expect(shape.map((row) => row.length), name).toEqual(shape.map((_, r) => r + 1));
            // Every card but those at the foot lies under two others.
            for (let r = 0; r < shape.length - 1; r++) {
                for (let c = 0; c <= r; c++) {
                    if (shape[r][c] === '#') expect(shape[r + 1].slice(c, c + 2), `${name} ${r},${c}`).toBe('##');
                }
            }
        }
    });

    test('every deal is of different cards and has a way to the top that a hint can find', async ({ page }) => {
        test.setTimeout(60_000);
        const bad = await page.evaluate(() => {
            const wrong = [];
            for (const { name, shape, turns, deals } of HILLS) {
                for (const seed of deals) {
                    const laidOut = layOut(shape, turns, seed);
                    const ids = [...laidOut.spots.map((s) => s.id), ...laidOut.pack];
                    if (new Set(ids).size !== ids.length || laidOut.pack.length !== 24) wrong.push(`${name} ${seed}: cards`);
                    const way = findWay(laidOut, opening(laidOut), HINT_SEARCH);
                    const end = way && way.reduce((p, move) => p && play(laidOut, p, move), opening(laidOut));
                    if (!end || end.hill) wrong.push(`${name} ${seed}: no way`);
                }
            }
            return wrong;
        });
        expect(bad).toEqual([]);
    });
});

test.describe('the rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a card is open once both cards on it are gone', async ({ page }) => {
        await lay(page, [5, 6, 7, 1, 13, 13]);
        expect(await page.evaluate(() => {
            const open = () => table.spots.map((_, i) => isOpen(table, at, i));
            const first = open();
            makeMove([4]);
            const one = open();
            makeMove([5]);
            return [first, one, open()];
        })).toEqual([
            [false, false, false, true, true, true],
            [false, false, false, true, false, true],
            [false, false, true, true, false, false],
        ]);
    });

    test('only pairs that make 13, and Kings alone, can be taken', async ({ page }) => {
        await lay(page, [1, 2, 3, 12, 1, 13]);
        expect(await page.evaluate(() => [[3], [3, 5], [4, 5], [5, 5], [0], [3, 4, 5], [3, 0], [99], [WASTE], ['x'], [null], [3, 4], [5]]
            .map((move) => Boolean(play(table, at, move)))))
            .toEqual([false, false, false, false, false, false, false, false, false, false, false, true, true]);
    });

    test('the turned card pairs with the hill, and shows the one beneath it when taken', async ({ page }) => {
        await lay(page, [6, 6, 13], [7, 4, 9]);
        expect(await page.evaluate(() => {
            const seen = [];
            const top = () => seen.push(wasteTop(at) < 0 ? null : rankOf(cardAt(table, at, WASTE)));
            top();
            turnCard(); top();
            turnCard(); top();
            seen.push(Boolean(play(table, at, [1, WASTE])));
            at = { ...at, pack: at.pack & ~2 }; top(); // as if the 4 had been taken
            seen.push(makeMove([1, WASTE])); top();
            turnCard(); top();
            return seen;
        })).toEqual([null, 7, 4, false, 7, true, null, 9]);
    });

    test('the pack goes round in the same order, as many times as the hill allows', async ({ page }) => {
        await lay(page, [1, 1, 1], [2, 3], 2);
        expect(await page.evaluate(() => {
            const seen = [];
            while (turnCard()) seen.push(wasteTop(at) < 0 ? 'round' : rankOf(cardAt(table, at, WASTE)));
            return [seen, at.turn, isStuck(table, at)];
        })).toEqual([[2, 3, 'round', 2, 3], 2, true]);
    });

    test('an empty pack cannot be turned, even with times left', async ({ page }) => {
        await lay(page, [1, 1, 12], [13]);
        expect(await page.evaluate(() => {
            turnCard();
            tapCard(WASTE);
            return [at.pack, turnCard()];
        })).toEqual([0, false]);
    });

    test('the search finds a way when there is one, and knows when there is not', async ({ page }) => {
        const search = (limit) => page.evaluate((n) => {
            const way = findWay(table, at, n || undefined);
            return way === undefined ? 'gave up' : way;
        }, limit);
        await lay(page, [6, 13, 1], [7, 12]);
        const way = await search();
        expect(await page.evaluate((moves) => moves.reduce((p, m) => play(table, p, m), at).hill, way)).toBe(0);
        expect(await search(1)).toBe('gave up');
        await lay(page, [6, 13, 1], [7, 11]);
        expect(await search()).toBe(null);
        // The 12 lies under the 1 it needs, and there is no other.
        await lay(page, [12, 1, 13], [2]);
        expect(await search()).toBe(null);
    });

    test('the search agrees with trying everything, on small hills', async ({ page }) => {
        const [differ, ways] = await page.evaluate(() => {
            const every = (t, p) => !p.hill || [...takes(t, p), []].some((m) => {
                const next = play(t, p, m);
                return next && every(t, next);
            });
            let wrong = 0;
            let found = 0;
            for (let seed = 1; seed <= 300; seed++) {
                const t = layOut(fullHill(3), 2, seed);
                const few = (id) => [4, 5, 6, 7, 12][id % 5]; // 5 to 8 and Kings, or few hills have a way
                t.spots.forEach((spot) => { spot.id = few(spot.id); });
                t.pack = t.pack.slice(0, 5).map(few);
                const p = opening(t);
                const way = findWay(t, p);
                if (way) found++;
                if (Boolean(way) !== every(t, p)) wrong++;
            }
            return [wrong, found];
        });
        expect(differ).toBe(0);
        expect(ways).toBeGreaterThan(20);
        expect(ways).toBeLessThan(280);
    });
});

test.describe('high scores', () => {
    const five = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, hill: 2 }));

    test('only the best five are kept, in order, and an equal score goes below', async ({ page }) => {
        await open(page, { 'pyramid-scores': five });
        expect(await page.evaluate(() => [
            addScore('Low', 100, 1), addScore('None', 0, 1), addScore('Ruth', 400, 3), loadScores().map((s) => s.name),
        ])).toEqual([-1, -1, 2, ['P0', 'P1', 'Ruth', 'P2', 'P3']]);
    });

    test('names are trimmed, cut to twelve letters and never empty', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => ['  Mary   Ann ', 'Nebuchadnezzar', '   ', null].map(cleanName)))
            .toEqual(['Mary Ann', 'Nebuchadnezz', 'Friend', 'Friend']);
    });

    for (const [what, value] of [
        ['not JSON', '{oops'], ['not a list', '{"a":1}'],
        ['full of nonsense', [null, 3, { name: 5, score: 5, hill: 1 }, { name: 'x', score: -4, hill: 1 }, { name: 'x', score: 9, hill: 99 }]],
    ]) {
        test(`a saved list that is ${what} is left out`, async ({ page }) => {
            await open(page, { 'pyramid-scores': value, 'pyramid-tops': value, 'pyramid-journey': value });
            expect(await page.evaluate(() => [loadScores(), loadReached(), underway])).toEqual([[], 1, false]);
            await expect(page.locator('#overlay-title')).toHaveText('Unto the Hills');
        });
    }

    test('a name is shown as text, not as markup', async ({ page }) => {
        await open(page, { 'pyramid-scores': [{ name: '<b>x</b>', score: 5, hill: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
    });
});

test.describe('the journey', () => {
    test('goes on after the page is closed, move for move', async ({ page }) => {
        await open(page);
        await start(page);
        await climb(page, 3);
        await page.evaluate(() => { undo(); });
        const now = () => page.evaluate(() => JSON.stringify([level, deal, at, moves, slips, score()]));
        const then = await now();
        await page.reload();
        await expect(page.locator('#overlay-score')).toContainText('Ararat');
        expect(await now()).toBe(then);
        await page.locator('#btn-start').click();
        await climb(page);
        await expect(page.locator('#overlay-title')).toHaveText('The top of Ararat');
    });

    test('closed between hills, it goes on at the next with the score', async ({ page }) => {
        await open(page);
        await start(page);
        await climb(page);
        const points = await page.evaluate(() => score());
        await page.reload();
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText(String(points));
    });

    test('a save that could not have happened is refused', async ({ page }) => {
        const good = { level: 2, deal: 0, before: 300, slips: 0, moves: [] };
        for (const [change, ok] of [[{}, true], [{ level: 3 }, false], [{ level: 13 }, false], [{ deal: 6 }, false],
            [{ before: 99999 }, false], [{ slips: -1 }, false], [{ moves: 'x' }, false]]) {
            await open(page, { 'pyramid-tops': [300], 'pyramid-journey': { ...good, ...change } });
            expect(await page.evaluate(() => underway), JSON.stringify(change)).toBe(ok);
        }
    });

    test('moves that break the rules are dropped from a save', async ({ page }) => {
        await open(page, { 'pyramid-journey': { level: 1, deal: 0, before: 0, slips: 0, moves: [[], [], [0], [], 7] } });
        expect(await page.evaluate(() => [underway, moves.length, at.dealt])).toEqual([true, 2, 2]);
    });

    test('the game plays on when the browser refuses to store anything', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await start(page);
        await climb(page);
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        expect(errors).toEqual([]);
    });
});
