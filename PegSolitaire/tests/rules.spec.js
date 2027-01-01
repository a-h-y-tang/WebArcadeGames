// The rules, the boards, the solver and what is saved, tested without clicking.
const { test, expect } = require('@playwright/test');
const { open, wayThrough } = require('./helpers');

test.describe.configure({ mode: 'parallel' });

const at = (r, c) => `holeAt(${r}, ${c})`;

test.describe('the rules of peg solitaire', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('the board is a cross of 33 holes with no corners', async ({ page }) => {
        const got = await page.evaluate(() => ({
            count: HOLES.length,
            corners: [holeAt(0, 0), holeAt(0, 6), holeAt(6, 0), holeAt(6, 6), holeAt(1, 1), holeAt(-1, 3), holeAt(3, 7)],
            centre: HOLES[CENTRE],
        }));
        expect(got).toEqual({ count: 33, corners: Array(7).fill(-1), centre: [3, 3] });
    });

    test('the whole camp is 32 jars around an empty centre', async ({ page }) => {
        const got = await page.evaluate(() => {
            const b = newBoard(BOARDS.length - 1);
            return { jars: jarsLeft(b), centre: b.jars[CENTRE] };
        });
        expect(got).toEqual({ jars: 32, centre: false });
    });

    test('the whole camp has exactly four opening jumps, all into the centre', async ({ page }) => {
        const to = await page.evaluate(() => allJumps(newBoard(11)).map((j) => j.to));
        expect(to).toHaveLength(4);
        expect(new Set(to).size).toBe(1);
        expect(to[0]).toBe(await page.evaluate(() => CENTRE));
    });

    test('a jump moves the jar and sends the one between home', async ({ page }) => {
        const got = await page.evaluate(() => {
            const b = newBoard(11);
            const jump = makeJump(b, holeAt(1, 3), holeAt(3, 3));
            return {
                over: HOLES[jump.over], left: jarsLeft(b),
                line: [[1, 3], [2, 3], [3, 3]].map(([r, c]) => b.jars[holeAt(r, c)]),
            };
        });
        expect(got).toEqual({ over: [2, 3], left: 31, line: [false, false, true] });
    });

    for (const [what, from, to] of [
        ['a diagonal jump', at(2, 2), at(4, 4)],
        ['a jump into a full hole', at(0, 3), at(2, 3)],
        ['a jump of one hole', at(2, 3), at(3, 3)],
        ['a jump of three holes', at(0, 3), at(3, 3)],
        ['a jump from an empty hole', at(3, 3), at(3, 5)],
        ['a jump off the board', at(1, 3), '-1'],
    ]) {
        test(`${what} is refused and changes nothing`, async ({ page }) => {
            const got = await page.evaluate(`(() => {
                const b = newBoard(11);
                const before = JSON.stringify(b);
                return [makeJump(b, ${from}, ${to}), JSON.stringify(b) === before];
            })()`);
            expect(got).toEqual([null, true]);
        });
    }

    test('a jump over an empty hole is refused', async ({ page }) => {
        const got = await page.evaluate(() => {
            const b = newBoard(11);
            b.jars[holeAt(2, 3)] = false;
            return makeJump(b, holeAt(1, 3), CENTRE);
        });
        expect(got).toBeNull();
    });

    test('taking back undoes a jump and is counted', async ({ page }) => {
        const got = await page.evaluate(() => {
            const b = newBoard(11);
            const before = [...b.jars];
            makeJump(b, holeAt(1, 3), CENTRE);
            takeBack(b);
            return { same: JSON.stringify(b.jars) === JSON.stringify(before), jumps: b.jumps.length, back: b.back, none: takeBack(b), still: b.back };
        });
        expect(got).toEqual({ same: true, jumps: 0, back: 1, none: null, still: 1 });
    });

    test('starting over counts every jump as taken back', async ({ page }) => {
        const got = await page.evaluate(() => {
            const b = newBoard(0);
            for (let i = 0; i < 2; i++) { const j = allJumps(b)[0]; makeJump(b, j.from, j.to); }
            startOver(b);
            return { left: jarsLeft(b), back: b.back, jumps: b.jumps };
        });
        expect(got).toEqual({ left: 6, back: 2, jumps: [] });
    });
});

test.describe('points', () => {
    test('20 for each jar sent home, 100 for the centre, less help, never under half', async ({ page }) => {
        await open(page);
        const got = await page.evaluate(() => {
            const last = (hole, back, hints) => {
                const b = newBoard(1);      // nine jars, so eight go home
                b.jars.fill(false);
                b.jars[hole] = true;
                return boardPoints(Object.assign(b, { back, hints }));
            };
            return [last(CENTRE, 0, 0), last(holeAt(0, 3), 0, 0), last(CENTRE, 2, 1), last(CENTRE, 500, 500), last(holeAt(0, 3), 500, 0)];
        });
        expect(got).toEqual([260, 160, 235, 180, 80]);
    });
});

test.describe('the twelve boards', () => {
    test('each has a name, a verse from Judges 6 or 7, and its own shape, in story order', async ({ page }) => {
        await open(page);
        const boards = await page.evaluate(() => BOARDS.map(({ name, verse, ref, rows }) => ({ name, verse, ref, rows: rows.join('/') })));
        expect(boards).toHaveLength(12);
        expect(new Set(boards.map((b) => b.name)).size).toBe(12);
        expect(new Set(boards.map((b) => b.rows)).size).toBe(12);
        const places = boards.map(({ ref, verse }) => {
            expect(verse.length).toBeGreaterThan(20);
            const [, chapter, v] = /^Judges ([67]):(\d+)$/.exec(ref);
            return Number(chapter) * 100 + Number(v);
        });
        expect(places).toEqual([...places].sort((a, b) => a - b));
    });

    for (let level = 0; level < 12; level++) {
        test(`board ${level + 1} can be brought down to one jar in the centre`, async ({ page }) => {
            await open(page);
            const way = await wayThrough(page, level);
            const end = await page.evaluate(([n, jumps]) => {
                const b = newBoard(n);
                const legal = jumps.every(([from, to]) => makeJump(b, from, to));
                return { legal, left: jarsLeft(b), centre: b.jars[CENTRE] };
            }, [level, way]);
            expect(end).toEqual({ legal: true, left: 1, centre: true });
        });
    }
});

test.describe('the solver', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('its weights are sound: no jump can raise a total', async ({ page }) => {
        const bad = await page.evaluate(() => WEIGHTS.flatMap((w) =>
            JUMPS.filter(({ from, over, to }) => w[to] > w[from] + w[over])));
        expect(bad).toEqual([]);
    });

    test('agrees with a plain search on small positions, lost or not', async ({ page }) => {
        const got = await page.evaluate(() => {
            // Every order of play, with none of the solver's shortcuts.
            const plain = (b, seen = new Set()) => {
                if (jarsLeft(b) === 1) return b.jars[CENTRE];
                const key = b.jars.map(Number).join('');
                if (seen.has(key)) return false;
                seen.add(key);
                return allJumps(b).some(({ from, to }) => {
                    makeJump(b, from, to);
                    const ok = plain(b, seen);
                    takeBack(b);
                    return ok;
                });
            };
            let seed = 5;
            const random = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
            const tally = { yes: 0, no: 0, wrong: 0 };
            for (let i = 0; i < 300; i++) {
                const b = newBoard(i % 12);
                while (jarsLeft(b) > 9) {
                    const jumps = allJumps(b);
                    if (!jumps.length) break;
                    const { from, to } = jumps[random(jumps.length)];
                    makeJump(b, from, to);
                }
                if (jarsLeft(b) > 9) continue;
                b.jumps = [];       // so that the search cannot look further back
                const search = seek(b);
                let step = search.next();
                while (!step.done) step = search.next();
                const found = step.value.way !== null;
                const truth = plain(b);
                tally[truth ? 'yes' : 'no']++;
                if (found !== truth) tally.wrong++;
            }
            return tally;
        });
        expect(got.wrong).toBe(0);
        expect(got.yes).toBeGreaterThan(10);
        expect(got.no).toBeGreaterThan(10);
    });

    test('from a lost position it says how many jumps to take back', async ({ page }) => {
        const got = await page.evaluate(() => {
            const b = newBoard(0);
            while (allJumps(b).length) {     // the first jump that comes, until stuck
                const { from, to } = allJumps(b)[0];
                makeJump(b, from, to);
            }
            const left = jarsLeft(b);
            const run = (x) => { const s = seek(x); let r = s.next(); while (!r.done) r = s.next(); return r.value; };
            const { back } = run(b);
            for (let i = 0; i < back; i++) takeBack(b);
            return { left, back, after: run(b).back };
        });
        expect(got.left).toBeGreaterThan(1);
        expect(got.back).toBeGreaterThan(0);
        expect(got.after).toBe(0);
    });

    test('hands control back often, so the page never freezes', async ({ page }) => {
        const longest = await page.evaluate(() => {
            const b = newBoard(11);
            // An awkward opening, lost early: a long search.
            for (let i = 0; i < 8; i++) { const j = allJumps(b).at(-1); makeJump(b, j.from, j.to); }
            const search = seek(b);
            let worst = 0;
            for (let i = 0; i < 100; i++) {
                const t = performance.now();
                if (search.next().done) break;
                worst = Math.max(worst, performance.now() - t);
            }
            return worst;
        });
        expect(longest).toBeLessThan(100);
    });
});

test.describe('what is saved', () => {
    test('scores keep the top five, best first, the quicker of two equals ahead', async ({ page }) => {
        await open(page);
        const got = await page.evaluate(() => {
            const places = [['A', 100, 9000], ['B', 300, 9000], ['C', 300, 5000], ['D', 50, 1], ['E', 60, 1], ['F', 70, 1], ['G', 10, 1], ['H', 0, 1]]
                .map((s) => addScore(...s));
            return { places, names: loadScores().map((s) => s.name) };
        });
        expect(got.places).toEqual([0, 0, 0, 3, 3, 3, -1, -1]);
        expect(got.names).toEqual(['C', 'B', 'A', 'F', 'E']);
    });

    test('names are trimmed, cut to 12 letters, and never empty', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => ['  Ruth   Ann ', 'Mephibosheth the son', '   ', '🏺'.repeat(20)].map(cleanName)))
            .toEqual(['Ruth Ann', 'Mephibosheth', 'Pilgrim', '🏺'.repeat(12)]);
    });

    for (const [what, value] of [
        ['nonsense', '{{{'], ['the wrong type', '7'], ['bad rows', JSON.stringify([null, { name: 1 }, { name: 'X', score: -4, ms: 0 }, { name: 'Y', score: 'lots', ms: 1 }])],
    ]) {
        test(`${what} in the scores is ignored`, async ({ page }) => {
            await open(page, { 'peg-solitaire-scores': value });
            expect(await page.evaluate(() => loadScores())).toEqual([]);
        });
    }

    test('the old best of the single board carries over to the whole camp', async ({ page }) => {
        await open(page, { 'peg-solitaire-best': '27' });
        expect(await page.evaluate(() => bests[12])).toEqual({ left: 5, centre: false });
        expect(await page.evaluate(() => progress)).toBe(1);
    });

    test('someone who had solved the old board finds every board open', async ({ page }) => {
        await open(page, { 'peg-solitaire-best': '31' });
        expect(await page.evaluate(() => progress)).toBe(12);
    });

    for (const [what, run] of [
        ['an illegal jump', { level: 0, points: 0, ms: 0, over: false, board: { jumps: [[0, 1]], back: 0, hints: 0 } }],
        ['jumps that are not jumps', { level: 0, points: 0, ms: 0, over: false, board: { jumps: 'abc', back: 0, hints: 0 } }],
        ['a bad count', { level: 0, points: 0, ms: 0, over: false, board: { jumps: [], back: -3, hints: 0 } }],
    ]) {
        test(`a journey with ${what} keeps its place but deals the board again`, async ({ page }) => {
            await open(page, { 'peg-solitaire-run': run });
            expect(await page.evaluate(() => { const r = loadRun(); return [r.level, r.board]; })).toEqual([0, null]);
        });
    }

    for (const [what, run] of [
        ['too many points', { level: 1, points: 99999, ms: 0, over: false, board: null }],
        ['a board that does not exist', { level: 12, points: 0, ms: 0, over: false, board: null }],
        ['no time', { level: 1, points: 10, ms: null, over: false, board: null }],
    ]) {
        test(`a journey with ${what} is thrown away`, async ({ page }) => {
            await open(page, { 'peg-solitaire-run': run });
            expect(await page.evaluate(() => loadRun())).toBeNull();
        });
    }
});
