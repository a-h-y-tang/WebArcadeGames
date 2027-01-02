// The rules, without the page: game.js, holes.js and scores.js.
const { test, expect } = require('@playwright/test');
const { KEYS, open, five } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('putting', () => {
    test('a putt counts one stroke and the ball rolls to a stop', async ({ page }) => {
        const r = await page.evaluate(() => {
            newRound();
            putt(-Math.PI / 2, 0.4);
            const rolling = game.phase;
            advance(5000);
            return { rolling, phase: game.phase, strokes: game.strokes, y: game.ball.y, x: game.ball.x, tee: HOLES[0].tee };
        });
        expect(r.rolling).toBe('rolling');
        expect(r.phase).toBe('aiming');
        expect(r.strokes).toBe(1);
        expect(r.x).toBeCloseTo(r.tee.x, 5);
        expect(r.tee.y - r.y).toBeGreaterThan(95); // 0.4² / (2 × 0.0008) = 100
        expect(r.tee.y - r.y).toBeLessThan(101);
    });

    test('there is no second putt while the ball rolls', async ({ page }) => {
        expect(await page.evaluate(() => { newRound(); putt(0, 0.3); putt(1, 0.3); return game.strokes; })).toBe(1);
    });

    test('power is kept within its limits', async ({ page }) => {
        const speeds = await page.evaluate(() => [99, 0].map((power) => {
            newRound();
            putt(0, power);
            return Math.hypot(game.ball.vx, game.ball.vy);
        }));
        expect(speeds[0]).toBeCloseTo(0.8, 5);
        expect(speeds[1]).toBeCloseTo(0.12, 5);
    });

    test('a slow screen and a fast one give the same roll', async ({ page }) => {
        const ends = await page.evaluate(() => [1, 7, 16.7, 50, 9000].map((ms) => {
            practise(2);
            putt(-1.1, 0.8);
            for (let t = 0; t < 9000; t += ms) advance(ms);
            return [game.ball.x, game.ball.y];
        }));
        for (const end of ends) expect(end).toEqual(ends[0]);
    });
});

test.describe('what the ball meets', () => {
    /** Sends a ball from (x, y) over a made-up hole. */
    const roll = (page, hole, x, y, angle, power, ms = 9000) => page.evaluate(([h, bx, by, a, p, t]) => {
        newRound();
        HOLES[0] = { tee: { x: bx, y: by }, cup: { x: 480, y: 20 }, par: 3, walls: [], rocks: [], sand: [], water: [], ...h };
        placeBall(bx, by);
        putt(a, p);
        let left = bx, right = bx;
        for (let i = 0; i < t / 4; i++) {
            advance(4);
            left = Math.min(left, game.ball.x);
            right = Math.max(right, game.ball.x);
        }
        return { ...game.ball, left, right, phase: game.phase, strokes: game.strokes, card: game.card };
    }, [hole, x, y, angle, power, ms]);

    test('the edge of the green sends it back', async ({ page }) => {
        const r = await roll(page, {}, 400, 250, 0, 0.6);
        expect(r.right).toBeLessThanOrEqual(494);
        expect(r.x).toBeLessThan(480);
    });

    test('a wall sends it back, even the thinnest at full power', async ({ page }) => {
        const r = await roll(page, { walls: [{ x: 300, y: 100, w: 14, h: 300 }] }, 250, 250, 0, 0.8);
        expect(r.right).toBeLessThanOrEqual(294.001);
        expect(r.x).toBeLessThan(250);
    });

    test('a rock sends it off at an angle', async ({ page }) => {
        const r = await roll(page, { rocks: [{ x: 300, y: 262, r: 20 }] }, 200, 250, 0, 0.6);
        expect(r.y).toBeLessThan(240);
    });

    test('sand slows it', async ({ page }) => {
        const free = await roll(page, {}, 100, 250, 0, 0.5);
        const sandy = await roll(page, { sand: [{ x: 120, y: 200, w: 200, h: 100 }] }, 100, 250, 0, 0.5);
        expect(sandy.x).toBeLessThan(free.x - 50);
        expect(sandy.x).toBeGreaterThan(120);
    });

    test('water costs a stroke and puts it back', async ({ page }) => {
        const r = await roll(page, { water: [{ x: 200, y: 200, w: 100, h: 100 }] }, 150, 250, 0, 0.6);
        expect(r).toMatchObject({ x: 150, y: 250, vx: 0, vy: 0, phase: 'aiming', strokes: 2 });
    });

    test('the cup takes it when it is slow, and not when it is fast', async ({ page }) => {
        const slow = await roll(page, { cup: { x: 300, y: 250 } }, 200, 250, 0, 0.45);
        expect(slow).toMatchObject({ phase: 'sunk', card: [1] });
        const fast = await roll(page, { cup: { x: 300, y: 250 } }, 200, 250, 0, 0.7);
        expect(fast).toMatchObject({ phase: 'aiming', strokes: 1 });
    });
});

test.describe('the round', () => {
    test('goes through twelve holes and adds up', async ({ page }) => {
        const r = await page.evaluate(() => {
            newRound();
            for (let i = 0; i < 12; i++) {
                game.strokes = i;
                const { cup } = HOLES[i];
                placeBall(cup.x + 15, cup.y);
                putt(Math.PI, 0.2);
                advance(3000);
                if (i < 11) nextHole();
            }
            nextHole(); // there is no thirteenth
            return { phase: game.phase, hole: game.hole, card: game.card, total: total() };
        });
        expect(r.phase).toBe('over');
        expect(r.hole).toBe(11);
        expect(r.card).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
        expect(r.total).toBe(78);
    });

    test('a round is kept as it was, and a putt cannot be taken back by closing the page', async ({ page }) => {
        await page.evaluate(() => { newRound(); putt(-1, 0.5); advance(200); });
        await page.reload();
        const r = await page.evaluate(() => {
            restoreRound();
            const { phase, strokes } = game;
            advance(9000);
            const end = { ...game.ball };
            newRound(); putt(-1, 0.5); advance(9000);
            return { phase, strokes, end, same: { ...game.ball } };
        });
        expect(r.phase).toBe('rolling');
        expect(r.strokes).toBe(1);
        expect(r.end).toEqual(r.same);
    });

    test('practice leaves the round in hand alone', async ({ page }) => {
        const r = await page.evaluate(() => {
            newRound(); putt(-1, 0.5); advance(9000);
            practise(6); putt(-1, 0.5); advance(9000);
            const during = game.hole;
            restoreRound();
            return { during, hole: game.hole, strokes: game.strokes, practice: game.practice };
        });
        expect(r).toEqual({ during: 6, hole: 0, strokes: 1, practice: false });
    });

    for (const [what, change] of [
        ['not JSON', '{'],
        ['no such hole', { hole: 12 }],
        ['a card that is too short', { hole: 3 }],
        ['a hole done in no strokes', { hole: 1, card: [0] }],
        ['a ball off the green', { ball: { x: 900, y: 10, vx: 0, vy: 0 } }],
        ['a ball without a place', { ball: null }],
        ['a ball that is too fast', { ball: { x: 90, y: 90, vx: 50, vy: 0 } }],
        ['an unknown phase', { phase: 'flying' }],
    ]) {
        test(`a saved round that makes no sense is ignored: ${what}`, async ({ page }) => {
            const r = await page.evaluate(([key, c]) => {
                newRound();
                const saved = JSON.parse(localStorage.getItem(key));
                localStorage.setItem(key, typeof c === 'string' ? c : JSON.stringify({ ...saved, ...c }));
                restoreRound();
                return game.phase;
            }, [KEYS.round, change]);
            expect(r).toBe('idle');
        });
    }
});

test.describe('the course', () => {
    test('has twelve holes, each with its own name and verse', async ({ page }) => {
        const holes = await page.evaluate(() => HOLES);
        expect(holes).toHaveLength(12);
        expect(new Set(holes.map((h) => h.name)).size).toBe(12);
        for (const h of holes) {
            expect(h.verse, h.name).toMatch(/\w/);
            expect(h.ref, h.name).toMatch(/^[\dA-Z].* \d+:\d+$/);
            expect(h.par).toBeGreaterThanOrEqual(2);
            expect(h.par).toBeLessThanOrEqual(5);
        }
    });

    // One line of play for each hole, as [angle, power], found by a search.
    const LINES = [
        [[4.7124, 0.8]],
        [[5.6549, 0.8], [4.5553, 0.46]],
        [[5.9167, 0.8], [4.2935, 0.664]],
        [[5.3931, 0.8], [4.8171, 0.664]],
        [[5.236, 0.8], [3.7699, 0.256]],
        [[4.7124, 0.8], [4.66, 0.732]],
        [[5.6549, 0.8], [3.7699, 0.664]],
        [[4.2412, 0.8], [0.3142, 0.732], [0.0524, 0.8]],
        [[1.0996, 0.732], [4.4506, 0.664], [5.6549, 0.8]],
        [[5.969, 0.732], [3.5081, 0.664], [6.0737, 0.596], [3.8223, 0.732]],
        [[5.7072, 0.8], [4.3982, 0.8]],
        [[4.9218, 0.8], [0.4712, 0.8], [0.733, 0.596]],
    ];

    test('every hole can be done in less than its par', async ({ page }) => {
        const r = await page.evaluate((lines) => lines.map((line, hole) => {
            practise(hole);
            for (const [angle, power] of line) { putt(angle, power); advance(9000); }
            return { name: HOLES[hole].name, phase: game.phase, under: HOLES[hole].par - game.strokes };
        }), LINES);
        for (const { name, phase, under } of r) {
            expect(phase, name).toBe('sunk');
            expect(under, name).toBeGreaterThan(0);
        }
    });

    test('no tee or cup lies on anything', async ({ page }) => {
        const bad = await page.evaluate(() => HOLES.flatMap((h) => [h.tee, h.cup].filter(({ x, y }) => {
            const margin = 12;
            const near = (r) => Math.hypot(x - Math.min(Math.max(x, r.x), r.x + r.w), y - Math.min(Math.max(y, r.y), r.y + r.h)) < margin;
            return [...h.walls, ...h.sand, ...h.water].some(near)
                || h.rocks.some((r) => Math.hypot(x - r.x, y - r.y) < r.r + margin)
                || Math.min(x, y, 500 - x, 500 - y) < margin;
        }).map(() => h.name)));
        expect(bad).toEqual([]);
    });
});

test.describe('the top five', () => {
    test('has the fewest strokes first, and the older first between equals', async ({ page }) => {
        const r = await page.evaluate(() => {
            const rows = [['A', 40], ['B', 36], ['C', 40], ['D', 50], ['E', 45], ['F', 40], ['G', 60]].map(([n, s]) => addScore(n, s));
            return { rows, names: loadScores().map((s) => s.name) };
        });
        expect(r.rows).toEqual([0, 0, 2, 3, 3, 3, -1]);
        expect(r.names).toEqual(['B', 'A', 'C', 'F', 'E']);
    });

    test('names are cleaned and cut at twelve letters', async ({ page }) => {
        expect(await page.evaluate(() => ['  Ruth   Ann ', '', null, 'x'.repeat(40)].map(cleanName)))
            .toEqual(['Ruth Ann', 'Friend', 'Friend', 'x'.repeat(12)]);
    });

    test('a damaged list loses only its bad rows', async ({ page }) => {
        const r = await page.evaluate(([key, good]) => {
            localStorage.setItem(key, 'nonsense');
            const none = loadScores();
            localStorage.setItem(key, JSON.stringify([null, 4, { name: 'x' }, { name: 'y', strokes: -3 }, { name: 'z', strokes: 11 }, good]));
            return { none, one: loadScores() };
        }, [KEYS.scores, five[0]]);
        expect(r).toEqual({ none: [], one: [five[0]] });
    });

    test('works for as long as the page is open when storage is blocked', async ({ page }) => {
        const names = await page.evaluate(() => {
            Storage.prototype.setItem = () => { throw new Error('full'); };
            addScore('Ruth', 40);
            return loadScores().map((s) => s.name);
        });
        expect(names).toEqual(['Ruth']);
    });
});
