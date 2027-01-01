// The rules, asked of game.js, places.js and scores.js directly.
const { test, expect } = require('@playwright/test');
const { KEYS, open, setUp, line, five } = require('./helpers');

const get = (page, expression) => page.evaluate(expression);

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('places', () => {
    test('there are twelve, each with a name, a verse and a board of nine by seven', async ({ page }) => {
        const places = await get(page, 'PLACES');
        expect(places).toHaveLength(12);
        expect(new Set(places.map((p) => p.name)).size).toBe(12);
        for (const p of places) {
            expect(p.verse.length).toBeGreaterThan(20);
            expect(p.ref).toMatch(/^[1-3]?\s?[A-Z][a-z]+ \d+:\d+$/);
            expect(p.map).toHaveLength(7);
            for (const row of p.map) expect(row).toMatch(/^[.#p<>^v]{9}$/);
            expect(p.map.join('').match(/[<>^v]/g)).toHaveLength(1);
        }
    });

    test('they get longer and quicker', async ({ page }) => {
        const places = await get(page, 'PLACES');
        for (let i = 1; i < places.length; i++) {
            expect(places[i].target).toBeGreaterThan(places[i - 1].target);
            expect(places[i].pace).toBeLessThanOrEqual(places[i - 1].pace);
        }
        expect(places[0].target).toBe(8);
    });

    test('every one has room for a channel well past its target', async ({ page }) => {
        const longest = await page.evaluate(() => PLACES.map((_, n) => {
            newGame(n);
            // A depth-first walk that turns at random, tried until it is long enough.
            const goal = game.target + 6;
            let best = 0;
            for (let t = 0; t < 4000 && best < goal; t++) {
                const seen = new Set();
                let { row, col, dir } = game.source;
                for (;;) {
                    ({ row, col } = neighbour(row, col, dir));
                    if (!isFree(row, col) || seen.has(`${row},${col}`)) break;
                    seen.add(`${row},${col}`);
                    const ways = [N, E, S, W].filter((d) => {
                        const next = neighbour(row, col, d);
                        return d !== opposite(dir) && isFree(next.row, next.col) && !seen.has(`${next.row},${next.col}`);
                    });
                    if (!ways.length) break;
                    dir = ways[Math.floor(Math.random() * ways.length)];
                }
                best = Math.max(best, seen.size);
            }
            return best - goal;
        }));
        for (const spare of longest) expect(spare).toBeGreaterThanOrEqual(0);
    });
});

test.describe('laying pipe', () => {
    test('puts the first of the queue on the square, and the queue fills up again', async ({ page }) => {
        await setUp(page);
        const r = await page.evaluate(() => {
            const before = [...game.queue];
            const ok = layAt(2, 4);
            return { ok, before, after: [...game.queue], type: game.grid[2][4].type };
        });
        expect(r.ok).toBe(true);
        expect(r.type).toBe(r.before[0]);
        expect(r.after).toHaveLength(5);
        expect(r.after.slice(0, 4)).toEqual(r.before.slice(1));
    });

    test('is refused on a pipe, the rock, a stone and off the board, and costs nothing', async ({ page }) => {
        const r = await page.evaluate(() => {
            const n = PLACES.findIndex((p) => p.map.join('').includes('#'));
            newGame(n);
            const at = PLACES[n].map.join('').indexOf('#');
            const { row, col } = game.source;
            game.grid[0][0] = makePipe('h');
            const before = game.queue.join();
            return {
                tries: [layAt(0, 0), layAt(row, col), layAt(Math.floor(at / 9), at % 9), layAt(-1, 0), layAt(7, 0), layAt(0, 9)],
                same: game.queue.join() === before,
            };
        });
        expect(r.tries).toEqual([false, false, false, false, false, false]);
        expect(r.same).toBe(true);
    });

    test('goes on while the water runs, and stops with it', async ({ page }) => {
        await setUp(page, 0, line(1));
        expect(await page.evaluate(() => { release(); return layAt(0, 0); })).toBe(true);
        expect(await page.evaluate(() => { advance(60_000); return [game.phase, layAt(0, 1)]; })).toEqual(['spilled', false]);
    });

    test('every thirteen pieces hold two of each shape and one cross', async ({ page }) => {
        const counts = await page.evaluate(() => {
            newGame(0);
            const drawn = [...game.queue];
            while (drawn.length < 26) { game.grid[0][0] = null; layAt(0, 0); drawn.push(game.queue[4]); }
            return [drawn.slice(0, 13), drawn.slice(13)].map((bag) => bag.sort().join());
        });
        const bag = ['h', 'h', 'v', 'v', 'ne', 'ne', 'es', 'es', 'sw', 'sw', 'wn', 'wn', 'cross'].sort().join();
        expect(counts).toEqual([bag, bag]);
    });
});

test.describe('water', () => {
    test('waits for the countdown, then takes one pipe at a time', async ({ page }) => {
        await setUp(page, 0, line(8));
        const r = await page.evaluate(() => {
            const { wait, pace } = PLACES[0];
            const seen = [];
            const look = () => seen.push([game.phase, game.filled]);
            advance(wait - 1); look();
            advance(1); look();
            advance(pace); look();
            advance(pace); look();
            return seen;
        });
        expect(r).toEqual([['laying', 0], ['flowing', 0], ['flowing', 1], ['flowing', 2]]);
    });

    test('runs the same in one long step as in many short ones', async ({ page }) => {
        await setUp(page, 0, line(8));
        const r = await page.evaluate(() => {
            const pipes = game.grid;
            const total = PLACES[0].wait + PLACES[0].pace * 4.5;
            advance(total);
            const once = [game.filled, Math.round(game.head.progress * 100)];
            newGame(0);
            game.grid = pipes.map((row) => row.map((p) => p && makePipe(p.type)));
            for (let i = 0; i < 1000; i++) advance(total / 1000);
            return [once, [game.filled, Math.round(game.head.progress * 100)]];
        });
        expect(r[1]).toEqual(r[0]);
    });

    test('can be let out early, and then hurried', async ({ page }) => {
        await setUp(page, 0, line(8));
        const r = await page.evaluate(() => {
            release();
            const first = [game.phase, game.fast];
            advance(PLACES[0].pace);
            release();
            advance(PLACES[0].pace);
            return [first, game.fast, game.filled];
        });
        expect(r[0]).toEqual(['flowing', false]);
        expect(r[1]).toBe(true);
        expect(r[2]).toBeGreaterThan(4);
    });

    test('turns with the curves', async ({ page }) => {
        // Right, down, and back to the left.
        await setUp(page, 0, [[3, 1, 'h'], [3, 2, 'sw'], [4, 2, 'wn'], [4, 1, 'es'], [5, 1, 'ne'], [5, 2, 'h']]);
        expect(await page.evaluate(() => { release(); advance(60_000); return game.filled; })).toBe(6);
    });

    test('goes straight over a cross, and may cross it again the other way', async ({ page }) => {
        // A loop that comes back down through the cross at 3,2.
        const loop = [[3, 1, 'h'], [3, 2, 'cross'], [3, 3, 'wn'], [2, 3, 'sw'], [2, 2, 'es'], [4, 2, 'v']];
        await setUp(page, 0, loop);
        const r = await page.evaluate(() => { release(); advance(60_000); return [game.filled, game.grid[3][2].axes]; });
        expect(r).toEqual([7, { h: true, v: true }]);
    });

    for (const [what, pipes, filled] of [
        ['on an empty square', line(2), 2],
        ['at a pipe that does not meet it', [[3, 1, 'h'], [3, 2, 'v']], 1],
        ['at the edge of the board', [[3, 1, 'wn'], [2, 1, 'v'], [1, 1, 'v'], [0, 1, 'v']], 4],
        ['when it comes back to the rock', [[3, 1, 'wn'], [2, 1, 'sw'], [2, 0, 'es']], 3],
    ]) {
        test(`spills ${what}`, async ({ page }) => {
            await setUp(page, 0, pipes);
            const r = await page.evaluate(() => { release(); advance(60_000); return [game.phase, game.filled, !!game.spill]; });
            expect(r).toEqual(['spilled', filled, true]);
        });
    }
});

test.describe('points', () => {
    test('50 for each pipe up to the target, 100 for each past it, and 250 for the place', async ({ page }) => {
        const past = [...line(7), [3, 8, 'sw'], [4, 8, 'v'], [5, 8, 'v']];
        await setUp(page, 0, past);
        const r = await page.evaluate(() => { release(); advance(60_000); return [game.phase, game.filled, game.score, game.gained]; });
        expect(r).toEqual(['cleared', 10, 8 * 50 + 2 * 100 + 250, 850]);
    });

    test('the water runs on past the target, and a spill there costs nothing', async ({ page }) => {
        await setUp(page, 0, line(8));
        const r = await page.evaluate(() => {
            release();
            advance(PLACES[0].pace * 8);
            const met = [game.phase, game.filled];
            advance(60_000);
            return [met, game.phase, game.pots];
        });
        expect(r).toEqual([['flowing', 8], 'cleared', 3]);
    });

    test('200 for a palm tree watered, once', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            game.palms.add('3,2');
            for (const [row, col, type] of [[3, 1, 'h'], [3, 2, 'cross'], [3, 3, 'wn'], [2, 3, 'sw'], [2, 2, 'es'], [4, 2, 'v']]) game.grid[row][col] = makePipe(type);
            release();
            advance(60_000);
            return game.score;
        });
        expect(r).toBe(7 * 50 + 200);
    });
});

test.describe('waterpots', () => {
    test('a spill takes one, and the place starts over with the points it was come to with', async ({ page }) => {
        await setUp(page, 0, line(8));
        const r = await page.evaluate(() => {
            release(); advance(60_000);
            const first = game.score;
            goOn();
            game.grid[game.source.row + 0][game.source.col] = null;
            release(); advance(60_000);
            const spilled = [game.phase, game.pots, game.place];
            goOn();
            return { first, spilled, after: [game.phase, game.score, game.place, game.filled] };
        });
        expect(r.spilled).toEqual(['spilled', 2, 1]);
        expect(r.after).toEqual(['laying', r.first, 1, 0]);
    });

    test('points from a try that spilled do not add up', async ({ page }) => {
        await setUp(page, 0, line(4));
        const r = await page.evaluate(() => { release(); advance(60_000); const then = game.score; goOn(); return [then, game.score]; });
        expect(r).toEqual([200, 0]);
    });

    test('the game is over with the last one, and that try counts', async ({ page }) => {
        await setUp(page, 0, line(4));
        const r = await page.evaluate(() => { game.pots = 1; release(); advance(60_000); return [game.phase, game.won, game.score]; });
        expect(r).toEqual(['over', false, 200]);
    });

    test('the twelfth place wins, with 500 for each one left', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(11);
            game.target = 1;
            const next = neighbour(game.source.row, game.source.col, game.source.dir);
            game.grid[next.row][next.col] = makePipe('cross');
            game.palms.clear();
            game.pots = 2;
            release(); advance(60_000);
            return [game.phase, game.won, game.score];
        });
        expect(r).toEqual(['over', true, 50 + 250 + 1000]);
    });
});

test.describe('what the browser keeps', () => {
    test('a game comes back at the start of its place', async ({ page }) => {
        await setUp(page, 0, line(8));
        const score = await page.evaluate(() => { release(); advance(60_000); goOn(); game.pots = 2; saveGame(); layAt(0, 0); return game.score; });
        await page.reload();
        expect(await get(page, '[game.phase, game.place, game.score, game.pots]')).toEqual(['waiting', 1, score, 2]);
        expect(await get(page, 'goOn(), [game.phase, game.place, game.score, game.pots]')).toEqual(['laying', 1, score, 2]);
    });

    for (const [what, save] of [
        ['cut short', '{"place":'],
        ['not a game', '[1,2]'],
        ['a place that is not there', { place: 12, score: 0, pots: 3 }],
        ['pots it cannot have', { place: 1, score: 0, pots: 9 }],
        ['points that are no number', { place: 1, score: 'x', pots: 2 }],
    ]) {
        test(`a save that is ${what} is ignored`, async ({ page }) => {
            await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEYS.save, typeof save === 'string' ? save : JSON.stringify(save)]);
            await page.reload();
            expect(await get(page, 'game.phase')).toBe('idle');
        });
    }

    test('a place cleared opens the next', async ({ page }) => {
        expect(await get(page, 'loadReached()')).toBe(1);
        await setUp(page, 0, line(8));
        await page.evaluate(() => { release(); advance(60_000); });
        expect(await get(page, 'loadReached()')).toBe(2);
    });

    test('five scores are kept, best first, and an older one stays ahead of its equal', async ({ page }) => {
        const r = await page.evaluate((list) => {
            const places = list.map((s) => addScore(s.name, s.score, s.place));
            return { places, low: addScore('Low', 400, 1), equal: addScore('Equal', 700, 2), list: loadScores() };
        }, five);
        expect(r.places).toEqual([0, 1, 2, 3, 4]);
        expect(r.low).toBe(-1);
        expect(r.equal).toBe(3);
        expect(r.list.map((s) => s.name)).toEqual(['Player 1', 'Player 2', 'Player 3', 'Equal', 'Player 4']);
    });

    test('damaged scores are left out, and names are tidied', async ({ page }) => {
        const r = await page.evaluate((key) => {
            localStorage.setItem(key, JSON.stringify([null, { name: 'A', score: -1, place: 1 }, { name: 'B', score: 5, place: 13 }, { name: '  Good   one that is long ', score: 10, place: 1 }]));
            const kept = loadScores();
            localStorage.setItem(key, 'oops');
            return [kept, loadScores(), cleanName('   '), cleanName('👨👩👧👦🐑🐑🐑🐑🐑🐑🐑🐑🐑')];
        }, KEYS.scores);
        expect(r[0]).toEqual([{ name: 'Good one tha', score: 10, place: 1 }]);
        expect(r[1]).toEqual([]);
        expect(r[2]).toBe('Friend');
        expect([...r[3]]).toHaveLength(12);
    });
});
