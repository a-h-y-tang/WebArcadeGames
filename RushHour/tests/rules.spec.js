// The rules, the harbours, the solver and saving, without playing.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });

const EMPTY = '......';

test.describe('ships', () => {
    test('rows of text become ships', async ({ page }) => {
        const ships = await page.evaluate(() => parseRows(['AAB...', '..B...', 'XXB...', '......', '......', '......']));
        expect(ships).toEqual([
            { id: 'A', r: 0, c: 0, len: 2, across: true },
            { id: 'B', r: 0, c: 2, len: 3, across: false },
            { id: 'X', r: 2, c: 0, len: 2, across: true },
        ]);
    });

    test('a ship can go as far as the next ship or the wall', async ({ page }) => {
        const room = await page.evaluate(() => {
            const ships = parseRows(['......', '.BB..C', 'XX...C', '......', '.D....', '.D....']);
            return Object.fromEntries(ships.map((s) => [s.id, roomFor(ships, s)]));
        });
        expect(room).toEqual({ B: [1, 2], C: [1, 3], X: [0, 3], D: [1, 0] });
    });

    test('a ship cannot jump another, leave the harbour, or stay still', async ({ page }) => {
        const result = await page.evaluate(() => {
            const board = newBoard(0);
            board.ships = parseRows(['......', '......', 'XXB...', '..B...', '......', '......']);
            const tries = [['X', 1], ['X', 4], ['X', -1], ['B', -3], ['B', 3], ['B', 0], ['B', 0.5], ['Z', 1], ['B', NaN]];
            return { made: tries.map(([id, by]) => slide(board, id, by)), moves: board.moves };
        });
        expect(result.made).toEqual(Array(9).fill(false));
        expect(result.moves).toEqual([]);
    });

    test('one ship going any distance is one move', async ({ page }) => {
        const counts = await page.evaluate((empty) => {
            const board = newBoard(0);
            board.ships = parseRows(['A.....', 'A.....', 'XX....', empty, empty, 'BB....']);
            const seen = [];
            const go = (id, by) => { slide(board, id, by); seen.push(board.moves.length); };
            go('B', 1); go('B', 1); go('B', 2);     // still the same move
            go('X', 1);
            go('B', -4);
            go('B', 4);                             // back where it was: no move at all
            return seen;
        }, EMPTY);
        expect(counts).toEqual([1, 1, 1, 2, 3, 2]);
    });

    test('taking back undoes a whole move, and a start over too', async ({ page }) => {
        const result = await page.evaluate(() => {
            const board = newBoard(1);
            const at = () => JSON.stringify(board.ships);
            const start = at();
            const [one, two] = shortestWay(board.ships);
            slide(board, one.id, one.by);
            const after = at();
            slide(board, two.id, two.by);
            takeBack(board);
            const first = at() === after;
            startOver(board);
            const over = at() === start && board.moves.length === 0;
            takeBack(board);
            const again = at() === after && board.moves.length === 1;
            takeBack(board);
            return { first, over, again, start: at() === start, nothing: takeBack(board) };
        });
        expect(result).toEqual({ first: true, over: true, again: true, start: true, nothing: false });
    });

    test('a move after starting over ends the chance to take the start back', async ({ page }) => {
        const left = await page.evaluate(() => {
            const board = newBoard(1);
            const [{ id, by }] = shortestWay(board.ships);
            slide(board, id, by);
            startOver(board);
            slide(board, id, by);
            takeBack(board);
            return takeBack(board);
        });
        expect(left).toBe(false);
    });

    test('the lead ship is out when it reaches the gate', async ({ page }) => {
        const out = await page.evaluate((e) => ['.XX...', '...XX.', '....XX'].map((row) => isOut(parseRows([e, e, row, e, e, e]))), EMPTY);
        expect(out).toEqual([false, false, true]);
    });
});

test.describe('the harbours', () => {
    test('there are twelve, each drawn properly, named, and with a verse', async ({ page }) => {
        const harbours = await page.evaluate(() => HARBOURS.map((h) => ({ ...h, ships: parseRows(h.rows) })));
        expect(harbours).toHaveLength(12);
        expect(new Set(harbours.map((h) => h.name)).size).toBe(12);
        expect(new Set(harbours.map((h) => h.rows.join())).size).toBe(12);
        for (const { name, ref, verse, rows, ships } of harbours) {
            expect(rows.map((r) => r.length), name).toEqual([6, 6, 6, 6, 6, 6]);
            expect(ref, name).toMatch(/^(Matthew|Mark|Luke|John) \d+:\d+$/);
            expect(verse.length, name).toBeGreaterThan(30);
            const lead = ships.find((s) => s.id === 'X');
            expect(lead, name).toMatchObject({ r: 2, len: 2, across: true });
            // Every letter is one straight, unbroken ship of two or three squares.
            const drawn = Array.from({ length: 6 }, () => Array(6).fill('.'));
            for (const s of ships) {
                expect([2, 3], name).toContain(s.len);
                for (let i = 0; i < s.len; i++) drawn[s.r + (s.across ? 0 : i)][s.c + (s.across ? i : 0)] = s.id;
            }
            expect(drawn.map((r) => r.join('')), name).toEqual(rows);
        }
    });

    test('each aim is exactly the fewest moves, and they get harder', async ({ page }) => {
        const found = await page.evaluate(() => HARBOURS.map(({ rows, aim }) => {
            // A plain search, written apart from the solver, to check it.
            const key = (ships) => ships.map((s) => (s.across ? s.c : s.r)).join('');
            let ring = [parseRows(rows)];
            const seen = new Set([key(ring[0])]);
            for (let depth = 0; ring.length; depth++) {
                if (ring.some(isOut)) return [aim, depth];
                const next = [];
                for (const ships of ring) {
                    for (const s of ships) {
                        const [back, on] = roomFor(ships, s);
                        for (let by = -back; by <= on; by++) {
                            const moved = ships.map((o) => (o !== s ? o : s.across ? { ...s, c: s.c + by } : { ...s, r: s.r + by }));
                            if (!seen.has(key(moved))) { seen.add(key(moved)); next.push(moved); }
                        }
                    }
                }
                ring = next;
            }
            return [aim, null];
        }));
        for (const [aim, fewest] of found) expect(fewest).toBe(aim);
        const aims = found.map(([aim]) => aim);
        expect(aims).toEqual([...aims].sort((a, b) => a - b));
    });
});

test.describe('the solver', () => {
    test('its way out is legal, and as short as the aim', async ({ page }) => {
        const results = await page.evaluate(() => HARBOURS.map(({ aim }, level) => {
            const board = newBoard(level);
            const way = shortestWay(board.ships);
            return { aim, length: way.length, legal: way.every(({ id, by }) => slide(board, id, by)), out: isOut(board.ships), moves: board.moves.length };
        }));
        for (const { aim, length, legal, out, moves } of results) expect({ length, legal, out, moves }).toEqual({ length: aim, legal: true, out: true, moves: aim });
    });

    test('it leaves the ships where they were, and knows when there is no way', async ({ page }) => {
        const result = await page.evaluate((e) => {
            const { ships } = newBoard(5);
            const before = JSON.stringify(ships);
            shortestWay(ships);
            return {
                same: JSON.stringify(ships) === before,
                none: shortestWay(parseRows([e, e, 'XX.AAA', e, e, e])),
                done: shortestWay(parseRows([e, e, '....XX', e, e, e])),
            };
        }, EMPTY);
        expect(result).toEqual({ same: true, none: null, done: [] });
    });
});

test.describe('the next move to hint at', () => {
    test('from any first nudge, following it still meets the aim, or takes the nudge back', async ({ page }) => {
        const totals = await page.evaluate(() => {
            const out = [];
            for (const level of [0, 1, 2, 3, 4]) {
                for (const { id } of newBoard(level).ships) {
                    for (const by of [-1, 1]) {
                        const board = newBoard(level);
                        if (!slide(board, id, by)) continue;
                        for (let i = 0; i < 60 && !isOut(board.ships); i++) {
                            const next = bestMove(board);
                            slide(board, next.id, next.by);
                        }
                        out.push([`${level + 1} ${id} ${by}`, isOut(board.ships), board.moves.length - HARBOURS[level].aim]);
                    }
                }
            }
            return out;
        });
        expect(totals.length).toBeGreaterThan(20);
        for (const [what, out, extra] of totals) expect([what, out, extra]).toEqual([what, true, 0]);
    });
});

test.describe('points', () => {
    test('20 for each move of the aim, less for extra moves and hints, never under half', async ({ page }) => {
        const points = await page.evaluate(() => {
            const at = (moves, hints) => harbourPoints({ level: 4, moves: Array(moves), hints });
            const { aim } = HARBOURS[4];
            return [aim, at(aim, 0), at(aim + 1, 0), at(aim, 2), at(aim + 2, 1), at(aim + 500, 9), mostPoints(4)];
        });
        expect(points).toEqual([11, 220, 215, 190, 195, 110, 220]);
    });
});

test.describe('saving', () => {
    const SCORES = 'rushhour-scores';

    test('scores keep the best five, quicker first between equals', async ({ page }) => {
        const list = await page.evaluate(() => {
            const places = [[300, 9], [500, 9], [300, 5], [100, 1], [400, 1], [200, 1], [50, 1]]
                .map(([score, ms], i) => addScore(`N${i}`, score, ms));
            return { places, list: loadScores().map((s) => s.name) };
        });
        expect(list.places).toEqual([0, 0, 1, 3, 1, 4, -1]);
        expect(list.list).toEqual(['N1', 'N4', 'N2', 'N0', 'N5']);
    });

    test('no points means no place', async ({ page }) => {
        expect(await page.evaluate(() => [rankOf(0, 1), addScore('A', 0, 1), loadScores().length])).toEqual([-1, -1, 0]);
    });

    test('names are tidied and cut to twelve letters', async ({ page }) => {
        const names = await page.evaluate(() => ['  Mary   Ann ', '', '   ', 'Nebuchadnezzar', '🐟'.repeat(20)].map(cleanName));
        expect(names).toEqual(['Mary Ann', 'Pilgrim', 'Pilgrim', 'Nebuchadnezz', '🐟'.repeat(12)]);
    });

    test('broken saves are ignored', async ({ page }) => {
        for (const bad of ['', 'null', '{', '5', '"x"', '[null,1,{"name":5}]', '{"level":99}', '[]']) {
            const read = await page.evaluate(([value, key]) => {
                for (const k of [key, 'rushhour-run', 'rushhour-bests', 'rushhour-progress']) localStorage.setItem(k, value);
                return [loadScores(), loadRun(), loadBests(), loadProgress(loadBests())];
            }, [bad, SCORES]);
            // "5" is a sound value for the harbours open, and for nothing else.
            expect(read, bad).toEqual([[], null, {}, bad === '5' ? 5 : 1]);
        }
    });

    test('a best result below the aim is not believed', async ({ page }) => {
        const bests = await page.evaluate(() => {
            localStorage.setItem('rushhour-bests', JSON.stringify({ 1: 2, 2: 5, 3: '8', 4: 40, 99: 3 }));
            return [loadBests(), loadProgress(loadBests())];
        });
        expect(bests).toEqual([{ 2: 5, 4: 40 }, 5]);
    });

    test('a journey comes back with its moves', async ({ page }) => {
        const { saved, read, run } = await page.evaluate(() => {
            const run = newRun();
            Object.assign(run, { level: 2, points: 100, ms: 5000, board: newBoard(2) });
            const [one, two] = shortestWay(run.board.ships);
            slide(run.board, one.id, one.by);
            slide(run.board, two.id, two.by);
            Object.assign(run.board, { hints: 1, paid: true });
            const saved = saveRun(run);
            return { saved, read: loadRun(), run };
        });
        expect(saved).toBe(true);
        expect(read).toEqual(run);
    });

    test('a journey with an impossible move, or too many points, is not believed', async ({ page }) => {
        const read = await page.evaluate(() => {
            const run = { id: 'a', saves: 1, level: 0, points: 0, ms: 5, over: false };
            const put = (value) => { localStorage.setItem('rushhour-run', JSON.stringify(value)); return loadRun(); };
            const board = (moves) => ({ moves, hints: 0, paid: false });
            return [
                put({ ...run, board: board([['X', 4]]) }).board,
                put({ ...run, board: board([['?', 1]]) }).board,
                put({ ...run, board: board('no') }).board,
                put({ ...run, points: 10 }),
                put({ ...run, level: 12 }),
                put({ ...run, level: 1, points: 61 }),
                put({ ...run, level: 1, points: 60 }).points,
            ];
        });
        expect(read).toEqual([null, null, null, null, null, null, 60]);
    });
});
