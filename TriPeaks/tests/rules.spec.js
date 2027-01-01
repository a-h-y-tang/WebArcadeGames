// Tents of Abraham: the camps themselves, the rules, and what is saved.
const { test, expect } = require('@playwright/test');
const { open, start, lay, clear } = require('./helpers');

test.describe('the camps', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each with a verse, a sound shape and six deals of its own', async ({ page }) => {
        const camps = await page.evaluate(() => CAMPS);
        expect(camps).toHaveLength(12);
        expect(new Set(camps.map((c) => c.name)).size).toBe(12);
        const seeds = camps.flatMap((c) => c.deals);
        expect(new Set(seeds).size).toBe(seeds.length);
        for (const { name, verse, ref, shape, pack, deals } of camps) {
            expect(verse.length, name).toBeGreaterThan(20);
            expect(ref, name).toMatch(/^Genesis \d+:\d+$/);
            expect(deals, name).toHaveLength(6);
            const cards = shape.join('').split('#').length - 1;
            expect(cards, name).toBeLessThanOrEqual(30); // they must fit in the bits of a number
            expect(cards + 1 + pack, name).toBeLessThanOrEqual(52);
            expect(new Set(shape.map((row) => row.length)).size, name).toBe(1);
            expect(shape[0].length, name).toBeLessThanOrEqual(19); // ten cards across a phone
            shape.forEach((row, r) => [...row].forEach((mark, c) => {
                if (mark !== '#') return;
                expect(c % 2, `${name} ${r},${c}: out of line`).toBe((shape.length - 1 - r) % 2);
                if (r === shape.length - 1) return;
                expect([shape[r + 1][c - 1], shape[r + 1][c + 1]], `${name} ${r},${c}: on nothing`).toContain('#');
            }));
        }
    });

    test('every deal is of different cards and has a way through that a hint can find', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            for (const { name, shape, pack, deals } of CAMPS) {
                for (const seed of deals) {
                    const t = layOut(shape, pack, seed);
                    const ids = [...t.spots.map((s) => s.id), t.first, ...t.pack];
                    if (new Set(ids).size !== t.spots.length + 1 + pack || ids.includes(undefined)) wrong.push(`${name} ${seed}: cards`);
                    const way = findWay(t, opening(t), HINT_SEARCH);
                    const end = way && way.reduce((p, move) => p && play(t, p, move), opening(t));
                    if (!end || end.left) wrong.push(`${name} ${seed}: no way`);
                }
            }
            return wrong;
        });
        expect(bad).toEqual([]);
    });
});

test.describe('the rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('ranks next to each other fit, and an Ace is next to a King and a 2', async ({ page }) => {
        expect(await page.evaluate(() => {
            const fits = {};
            for (const a of [1, 2, 7, 13]) fits[a] = Array.from({ length: 13 }, (_, i) => i + 1).filter((b) => isNext(a - 1, 13 + b - 1));
            return fits;
        })).toEqual({ 1: [2, 13], 2: [1, 3], 7: [6, 8], 13: [1, 12] });
    });

    test('a card is open once the cards on it are gone', async ({ page }) => {
        await lay(page, [5, 6, 7], 7, [6]);
        expect(await page.evaluate(() => {
            const openNow = () => table.spots.map((_, i) => isOpen(table, at, i));
            const seen = [openNow()];
            makeMove(1); seen.push(openNow());
            makeMove(2); seen.push(openNow());
            return seen;
        })).toEqual([[false, true, true], [false, false, true], [true, false, false]]);
    });

    test('a card beside the tent door waits only for the one card on it', async ({ page }) => {
        await lay(page, [5, 6, 7, 8], 9, [], ['.#.#.', '#...#']);
        expect(await page.evaluate(() => { makeMove(3); return [0, 1].map((i) => isOpen(table, at, i)); })).toEqual([false, true]);
    });

    test('nothing else can be done', async ({ page }) => {
        await lay(page, [6, 6, 9], 7, []);
        expect(await page.evaluate(() => [0, 2, 3, 99, TURN, -2, 1.5, '1', null, undefined, [1]].map((m) => play(table, at, m))))
            .toEqual(Array(11).fill(null));
        expect(await page.evaluate(() => Boolean(play(table, at, 1)))).toBe(true);
    });

    test('the points grow along a run, a turn ends the run, and a tent pays when it comes down', async ({ page }) => {
        await lay(page, [4, 5, 6], 7, [5]);
        expect(await page.evaluate(() => {
            const seen = [];
            for (const move of [2, TURN, 1, 0]) seen.push(makeMove(move) && [at.run, at.points]);
            return seen;
        })).toEqual([[1, 10], [0, 10], false, false]);
        await lay(page, [4, 5, 6], 7, [5]);
        expect(await page.evaluate(() => [2, 1, 0].map((m) => { at = play(table, at, m); return [at.run, at.points]; })))
            .toEqual([[1, 10], [2, 30], [3, 110]]);
    });

    test('it is stuck only when the pack is out and nothing fits', async ({ page }) => {
        await lay(page, [4, 5, 9], 7, [1]);
        expect(await page.evaluate(() => { const first = isStuck(table, at); makeMove(TURN); return [first, isStuck(table, at)]; }))
            .toEqual([false, true]);
    });

    test('the search agrees with trying everything, on small camps', async ({ page }) => {
        const [differ, ways] = await page.evaluate(() => {
            const every = (t, p) => !p.left || [...takes(t, p), TURN].some((m) => {
                const next = play(t, p, m);
                return next && every(t, next);
            });
            let wrong = 0;
            let found = 0;
            for (let seed = 1; seed <= 400; seed++) {
                const t = layOut(['..#..', '.#.#.', '#.#.#'], 12, seed);
                const way = findWay(t, opening(t));
                if (way) found++;
                if (Boolean(way) !== every(t, opening(t))) wrong++;
            }
            return [wrong, found];
        });
        expect(differ).toBe(0);
        expect(ways).toBeGreaterThan(20);
        expect(ways).toBeLessThan(380);
    });

    test('the search gives up when told to', async ({ page }) => {
        await start(page, 12);
        expect(await page.evaluate(() => findWay(table, at, 1) === undefined)).toBe(true);
    });
});

test.describe('high scores', () => {
    const five = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, camp: 2 }));

    test('only the best five are kept, in order, and an equal score goes below', async ({ page }) => {
        await open(page, { 'tripeaks-scores': five });
        expect(await page.evaluate(() => [
            addScore('Low', 100, 1), addScore('None', 0, 1), addScore('Sarah', 400, 3), loadScores().map((s) => s.name),
        ])).toEqual([-1, -1, 2, ['P0', 'P1', 'Sarah', 'P2', 'P3']]);
    });

    test('names are trimmed, cut to twelve letters and never empty', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => ['  Mary   Ann ', 'Nebuchadnezzar', '   ', null].map(cleanName)))
            .toEqual(['Mary Ann', 'Nebuchadnezz', 'Friend', 'Friend']);
    });

    for (const [what, value] of [
        ['not JSON', '{oops'], ['not a list', '{"a":1}'],
        ['full of nonsense', [null, 3, { name: 5, score: 5, camp: 1 }, { name: 'x', score: -4, camp: 1 }, { name: 'x', score: 9, camp: 99 }]],
    ]) {
        test(`a saved list that is ${what} is left out`, async ({ page }) => {
            await open(page, { 'tripeaks-scores': value, 'tripeaks-tops': value, 'tripeaks-journey': value });
            expect(await page.evaluate(() => [loadScores(), loadReached(), underway])).toEqual([[], 1, false]);
            await expect(page.locator('#overlay-title')).toHaveText('Tents of Abraham');
        });
    }

    test('a name is shown as text, not as markup', async ({ page }) => {
        await open(page, { 'tripeaks-scores': [{ name: '<b>x</b>', score: 5, camp: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
    });
});

test.describe('the journey', () => {
    test('goes on after the page is closed, move for move', async ({ page }) => {
        await open(page);
        await start(page);
        await clear(page, 3);
        await page.evaluate(() => { undo(); });
        const now = () => page.evaluate(() => JSON.stringify([level, deal, at, moves, cost, score()]));
        const then = await now();
        await page.reload();
        await expect(page.locator('#overlay-score')).toContainText('Ur of the Chaldees');
        expect(await now()).toBe(then);
        await page.locator('#btn-start').click();
        await clear(page);
        await expect(page.locator('#overlay-title')).toHaveText('Camp struck');
    });

    test('closed between camps, it goes on at the next with the score', async ({ page }) => {
        await open(page);
        await start(page);
        await clear(page);
        const points = await page.evaluate(() => score());
        await page.reload();
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText(String(points));
    });

    test('a save that could not have happened is refused', async ({ page }) => {
        const good = { level: 2, deal: 0, before: 300, cost: 0, moves: [] };
        for (const [change, ok] of [[{}, true], [{ level: 3 }, false], [{ level: 13 }, false], [{ deal: 6 }, false],
            [{ before: 99999 }, false], [{ cost: -1 }, false], [{ moves: 'x' }, false]]) {
            await open(page, { 'tripeaks-tops': [300], 'tripeaks-journey': { ...good, ...change } });
            expect(await page.evaluate(() => underway), JSON.stringify(change)).toBe(ok);
        }
    });

    test('moves that break the rules are dropped from a save, with all that follow', async ({ page }) => {
        await open(page, { 'tripeaks-journey': { level: 1, deal: 0, before: 0, cost: 0, moves: [-1, -1, 0, -1, 'x'] } });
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
        await clear(page);
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        expect(await page.evaluate(() => { addScore('Sarah', 50, 1); return loadScores().length; })).toBe(1);
        expect(errors).toEqual([]);
    });
});
