// The rules of play: laying lines, turning, stopping, open sides, rounds, points and time.
const { test, expect } = require('@playwright/test');
const { open, start } = require('./helpers');

test.describe('laying a line', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('the two start at opposite sides, facing each other', async ({ page }) => {
        expect(await page.evaluate(() => walkers.map((t) => [t.x, t.y, t.dir === DIRS.right, t.dir === DIRS.left])))
            .toEqual([[5, 20, true, false], [34, 20, false, true]]);
    });

    test('each stride moves both one square and leaves a line', async ({ page }) => {
        const r = await page.evaluate(() => {
            stride();
            return [you().x, rival().x, ground[20][5], ground[20][6], ground[20][34], ground[20][33], ground[19][5]];
        });
        expect(r).toEqual([6, 33, 1, 1, 2, 2, 0]);
    });

    test('step() takes one stride for each pace of time, however it is cut up', async ({ page }) => {
        const r = await page.evaluate(() => {
            const { pace } = place();
            step(pace - 1);
            const before = you().x;
            step(1);
            const after = you().x;
            step(pace * 2);
            return [before, after, you().x];
        });
        expect(r).toEqual([5, 6, 8]);
    });

    test('you turn, and cannot turn back', async ({ page }) => {
        const r = await page.evaluate(() => {
            const after = (d) => { steer(DIRS[d]); stride(); return [you().x, you().y]; };
            return [after('left'), after('up'), after('down')];
        });
        expect(r).toEqual([[6, 20], [6, 19], [6, 18]]);
    });

    test('two quick turns within one stride are both made, one after the other', async ({ page }) => {
        const r = await page.evaluate(() => {
            steer(DIRS.up); steer(DIRS.left); // in the first game the second press replaced the first and was lost
            stride(); const first = [you().x, you().y];
            stride(); return [first, [you().x, you().y], you().going];
        });
        expect(r).toEqual([[5, 19], [4, 19], true]);
    });

    test('pressing the other way before the stride puts a wrong turn right', async ({ page }) => {
        const r = await page.evaluate(() => {
            steer(DIRS.up); steer(DIRS.down); const one = turns.map((d) => d === DIRS.down);
            steer(DIRS.left); steer(DIRS.right); // the second of two, as well
            stride(); stride();
            return [one, you().x, you().y];
        });
        expect(r).toEqual([[true], 6, 21]);
    });

    test('no more than two turns wait, so that old presses do not steer later', async ({ page }) => {
        expect(await page.evaluate(() => { [DIRS.up, DIRS.left, DIRS.down, DIRS.right].forEach(steer); return turns.length; })).toBe(2);
    });
});

test.describe('stopping', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });
    const result = (page) => page.evaluate(() => { stride(); return [walkers.map((t) => t.going), phase, rounds.yours, rounds.theirs]; });

    for (const [edge, x, y] of [['left', 0, 3], ['right', 39, 3], ['up', 3, 0], ['down', 3, 39]]) {
        test(`the ${edge} edge stops you, and the neighbour has the round`, async ({ page }) => {
            await page.evaluate(([d, col, row]) => { Object.assign(you(), { x: col, y: row, dir: DIRS[d] }); }, [edge, x, y]);
            expect(await result(page)).toEqual([[false, true], 'done', 0, 1]);
        });
    }

    for (const [what, mark] of [['your own line', 1], ['your neighbour’s line', 2], ['a stone', 9]]) {
        test(`so does ${what}`, async ({ page }) => {
            await page.evaluate((m) => { ground[20][6] = m; }, mark);
            expect(await result(page)).toEqual([[false, true], 'done', 0, 1]);
        });
    }

    test('when the neighbour is stopped the round is yours', async ({ page }) => {
        await page.evaluate(() => { ground[20][33] = 1; });
        expect(await result(page)).toEqual([[true, false], 'done', 1, 0]);
    });

    test('making for the same square stops both, and nobody has the round', async ({ page }) => {
        await page.evaluate(() => { you().x = 10; rival().x = 12; });
        expect(await result(page)).toEqual([[false, false], 'done', 0, 0]);
        expect(await page.evaluate(() => score)).toBe(0);
    });

    test('face to face with nothing between stops both', async ({ page }) => {
        await page.evaluate(() => { you().x = 10; rival().x = 11; ground[20][10] = 1; ground[20][11] = 2; });
        expect(await result(page)).toEqual([[false, false], 'done', 0, 0]);
    });
});

test.describe('open sides', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { place().sides = [10, 12]; place().ends = [18, 21]; });
    });
    const go = (page, x, y, d) => page.evaluate(([col, row, dir]) => {
        Object.assign(you(), { x: col, y: row, dir: DIRS[dir] });
        stride();
        return [you().x, you().y, you().going];
    }, [x, y, d]);

    for (const [d, from, to] of [
        ['left', [0, 11], [39, 11]], ['right', [39, 10], [0, 10]],
        ['up', [18, 0], [18, 39]], ['down', [21, 39], [21, 0]],
    ]) {
        test(`going out ${d} brings you in at the other side`, async ({ page }) => {
            expect(await go(page, ...from, d)).toEqual([...to, true]);
        });
    }

    test('the edge beside the opening still stops you', async ({ page }) => {
        expect(await go(page, 0, 13, 'left')).toEqual([0, 13, false]);
    });

    test('a line just inside the far side stops you as you come in', async ({ page }) => {
        await page.evaluate(() => { ground[11][39] = 2; });
        expect(await go(page, 0, 11, 'left')).toEqual([0, 11, false]);
    });

    test('the neighbour counts the ground through the opening as room', async ({ page }) => {
        const r = await page.evaluate(() => {
            // Shut in by the left edge: a wall down column 2, open only at the edge.
            for (let y = 0; y < ROWS; y++) ground[y][2] = BLOCK;
            Object.assign(rival(), { x: 1, y: 11, dir: DIRS.up });
            ground[11][1] = 2;
            const open = roomFor(rival(), DIRS.left);
            place().sides = place().ends = null;
            return [open > 500, roomFor(rival(), DIRS.left) < 100];
        });
        expect(r).toEqual([true, true]);
    });
});

test.describe('rounds and points', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('a round won is worth 100 and a point for each square of your line', async ({ page }) => {
        const r = await page.evaluate(() => { stride(); stride(); ground[20][31] = 1; stride(); return [score, rounds.yours]; });
        expect(r).toEqual([100 + 4, 1]);
    });

    test('a round lost is worth nothing', async ({ page }) => {
        expect(await page.evaluate(() => { stride(); ground[20][7] = 2; stride(); return score; })).toBe(0);
    });

    test('after a round there is a look at it, a count, and fresh ground', async ({ page }) => {
        const r = await page.evaluate(() => {
            ground[20][33] = 1; stride();
            step(DONE_MS - 1); const held = phase;
            step(1); const fresh = [phase, you().x, rival().going, ground[20][33], rounds.yours];
            step(READY_MS); return [held, fresh, phase];
        });
        expect(r).toEqual(['done', ['ready', 5, true, 0, 1], 'go']);
    });

    test('a turn pressed during the count is made with the first stride', async ({ page }) => {
        const r = await page.evaluate(() => { newRound(); steer(DIRS.up); step(READY_MS + place().pace); return [you().x, you().y]; });
        expect(r).toEqual([5, 19]);
    });

    test('a turn pressed after a round is over does not carry into the next', async ({ page }) => {
        expect(await page.evaluate(() => { ground[20][33] = 1; stride(); steer(DIRS.up); step(DONE_MS); return turns.length; })).toBe(0);
    });

    test('three rounds win the place and open the next', async ({ page }) => {
        const r = await page.evaluate(() => {
            rounds.yours = 2; rounds.theirs = 1; ground[20][33] = 1; stride(); step(DONE_MS);
            return [state, score, reached, localStorage.getItem('tron-reached')];
        });
        expect(r).toEqual(['cleared', 102, 2, '2']);
    });

    test('a place won without losing a round is worth 150 more', async ({ page }) => {
        expect(await page.evaluate(() => { rounds.yours = 2; ground[20][33] = 1; stride(); step(DONE_MS); return score; })).toBe(102 + 150);
    });

    test('three rounds to the neighbour end the game', async ({ page }) => {
        const r = await page.evaluate(() => { rounds.theirs = 2; ground[20][6] = 2; stride(); step(DONE_MS); return [state, won]; });
        expect(r).toEqual(['over', false]);
    });

    test('the next place keeps the score and starts the rounds again', async ({ page }) => {
        const r = await page.evaluate(() => {
            score = 500; rounds.yours = 2; ground[20][33] = 1; stride(); step(DONE_MS); nextPlace();
            return [score, level, rounds.yours, rounds.theirs, phase];
        });
        expect(r).toEqual([500 + 252, 2, 0, 0, 'ready']);
    });

    test('the twelfth place wins the game', async ({ page }) => {
        await start(page, 12);
        const r = await page.evaluate(() => { rounds.yours = 2; ground[20][33] = 1; stride(); step(DONE_MS); return [state, won]; });
        expect(r).toEqual(['over', true]);
    });

    test('the most rounds won in one game is kept, and a new game counts again', async ({ page }) => {
        const r = await page.evaluate(() => {
            const play = (x) => { newRound(); phase = 'go'; ground[20][x] = BLOCK; stride(); };
            play(33); play(6); play(33);
            const first = [roundsWon, mostRounds, localStorage.getItem('tron-best')];
            startGame(1); play(33);
            return [first, roundsWon, mostRounds];
        });
        expect(r).toEqual([[2, 2, '2'], 1, 2]);
    });
});

test.describe('the neighbour', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('turns away from the edge, a line and a stone', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1); phase = 'go';
            const turnsAway = () => think(rival()) !== DIRS.left;
            Object.assign(rival(), { x: 0, y: 10, dir: DIRS.left });
            const edge = turnsAway();
            rival().x = 20;
            ground[10][19] = 1; const line = turnsAway();
            ground[10][19] = BLOCK; const stone = turnsAway();
            return [edge, line, stone];
        });
        expect(r).toEqual([true, true, true]);
    });

    test('when careful, turns to where there is more room', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1); phase = 'go'; Object.assign(place(), { care: 1, stray: 0 });
            Object.assign(rival(), { x: 20, y: 5, dir: DIRS.left });
            for (let x = 0; x < COLS; x++) ground[5][x] = BLOCK; // a wall, with the neighbour in it
            return think(rival()) === DIRS.down; // 34 rows below, 5 above
        });
        expect(r).toBe(true);
    });

    test('goes straight on when there is nowhere to go', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1);
            for (const [dx, dy] of [[-1, 0], [0, 1], [0, -1]]) ground[rival().y + dy][rival().x + dx] = BLOCK;
            return think(rival()) === DIRS.left;
        });
        expect(r).toBe(true);
    });

    test('goes the same way for the same seed, and not for another', async ({ page }) => {
        const r = await page.evaluate(() => {
            const go = (s) => { seedRng(s); startGame(6); phase = 'go'; for (let i = 0; i < 25 && phase === 'go'; i++) stride(); return JSON.stringify(rival().path); };
            return [go(1) === go(1), new Set([1, 2, 3, 4, 5, 6].map(go)).size > 1];
        });
        expect(r).toEqual([true, true]);
    });
});
