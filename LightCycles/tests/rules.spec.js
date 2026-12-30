// The rules of play: ploughing, turning, stopping, rounds, points and time.
const { test, expect } = require('@playwright/test');
const { open, start } = require('./helpers');

test.describe('ploughing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('the teams start at opposite sides, facing each other', async ({ page }) => {
        expect(await page.evaluate(() => teams.map((t) => [t.x, t.y, t.dir === DIRS.right, t.dir === DIRS.left])))
            .toEqual([[5, 15, true, false], [24, 15, false, true]]);
    });

    test('each stride moves both teams one square and leaves a furrow', async ({ page }) => {
        const r = await page.evaluate(() => {
            stride();
            return [teams[0].x, teams[1].x, ground[15][5], ground[15][6], ground[15][24], ground[15][23], ground[14][5]];
        });
        expect(r).toEqual([6, 23, 1, 1, 2, 2, 0]);
    });

    test('step() takes one stride for each pace of time, however it is cut up', async ({ page }) => {
        const r = await page.evaluate(() => {
            const pace = field().pace;
            step(pace - 1);
            const before = teams[0].x;
            step(1);
            const after = teams[0].x;
            step(pace * 2);
            return [before, after, teams[0].x];
        });
        expect(r).toEqual([5, 6, 8]);
    });

    test('a team turns, and cannot turn back', async ({ page }) => {
        const r = await page.evaluate(() => {
            const at = () => [teams[0].x, teams[0].y];
            steer(DIRS.left); stride(); const back = at();
            steer(DIRS.up); stride(); const up = at();
            steer(DIRS.down); stride(); const down = at();
            return { back, up, down };
        });
        expect(r).toEqual({ back: [6, 15], up: [6, 14], down: [6, 13] });
    });

    test('two quick turns within one stride are both made, one after the other', async ({ page }) => {
        const r = await page.evaluate(() => {
            steer(DIRS.up); steer(DIRS.left); // once this was a turn back into the furrow
            stride(); const first = [teams[0].x, teams[0].y];
            stride(); return [first, [teams[0].x, teams[0].y], teams[0].going];
        });
        expect(r).toEqual([[5, 14], [4, 14], true]);
    });

    test('pressing the other way before the stride puts a wrong turn right', async ({ page }) => {
        const r = await page.evaluate(() => {
            steer(DIRS.up); steer(DIRS.down); const one = turns.map((d) => d === DIRS.down);
            steer(DIRS.left); steer(DIRS.right); // the second of two, as well
            stride(); stride();
            return [one, teams[0].x, teams[0].y];
        });
        expect(r).toEqual([[true], 6, 16]);
    });

    test('no more than two turns wait, so that old presses do not steer later', async ({ page }) => {
        const n = await page.evaluate(() => { [DIRS.up, DIRS.left, DIRS.down, DIRS.right].forEach(steer); return turns.length; });
        expect(n).toBe(2);
    });
});

test.describe('stopping', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });
    const result = (page) => page.evaluate(() => { stride(); return [teams.map((t) => t.going), phase, rounds.yours, rounds.theirs]; });

    test('the edge of the field stops a team, and the neighbour has the round', async ({ page }) => {
        await page.evaluate(() => { Object.assign(teams[0], { x: 0, y: 3, dir: DIRS.left }); });
        expect(await result(page)).toEqual([[false, true], 'done', 0, 1]);
    });

    test('so does your own furrow', async ({ page }) => {
        await page.evaluate(() => { ground[15][6] = 1; });
        expect(await result(page)).toEqual([[false, true], 'done', 0, 1]);
    });

    test('so does your neighbour’s', async ({ page }) => {
        await page.evaluate(() => { ground[15][6] = 2; });
        expect(await result(page)).toEqual([[false, true], 'done', 0, 1]);
    });

    test('so does a stone', async ({ page }) => {
        await page.evaluate(() => { ground[15][6] = BLOCK; });
        expect(await result(page)).toEqual([[false, true], 'done', 0, 1]);
    });

    test('when the neighbour is stopped the round is yours', async ({ page }) => {
        await page.evaluate(() => { ground[15][23] = 1; });
        expect(await result(page)).toEqual([[true, false], 'done', 1, 0]);
    });

    test('teams that make for the same square both stop, and nobody has the round', async ({ page }) => {
        await page.evaluate(() => { teams[0].x = 10; teams[1].x = 12; });
        expect(await result(page)).toEqual([[false, false], 'done', 0, 0]);
        expect(await page.evaluate(() => score)).toBe(0);
    });

    test('teams face to face with nothing between them both stop', async ({ page }) => {
        await page.evaluate(() => { teams[0].x = 10; teams[1].x = 11; ground[15][10] = 1; ground[15][11] = 2; });
        expect(await result(page)).toEqual([[false, false], 'done', 0, 0]);
    });

    test('with two neighbours, the round goes on until both are stopped', async ({ page }) => {
        const r = await page.evaluate(() => {
            const n = FIELDS.findIndex((f) => f.neighbours === 2) + 1;
            startGame(n); phase = 'go';
            const [, a, b] = teams;
            ground[a.y][a.x - 1] = BLOCK;
            stride(); const first = [phase, a.going, b.going];
            ground[b.y][b.x - 1] = BLOCK;
            stride(); return [first, phase, rounds.yours];
        });
        expect(r).toEqual([['go', false, true], 'done', 1]);
    });
});

test.describe('rounds and points', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('a round won is worth 100 and a point for each square you ploughed', async ({ page }) => {
        const r = await page.evaluate(() => { stride(); stride(); ground[15][21] = 1; stride(); return [score, rounds.yours]; });
        expect(r).toEqual([100 + 4, 1]);
    });

    test('a round lost is worth nothing', async ({ page }) => {
        expect(await page.evaluate(() => { stride(); ground[15][7] = 2; stride(); return score; })).toBe(0);
    });

    test('after a round there is a look at it, a count, and a fresh field', async ({ page }) => {
        const r = await page.evaluate(() => {
            ground[15][23] = 1; stride();
            step(DONE_MS - 1); const held = phase;
            step(1); const fresh = [phase, teams[0].x, teams[1].going, ground[15][23], rounds.yours];
            step(READY_MS); return [held, fresh, phase];
        });
        expect(r).toEqual(['done', ['ready', 5, true, 0, 1], 'go']);
    });

    test('a turn pressed during the count is made with the first stride', async ({ page }) => {
        const r = await page.evaluate(() => { newRound(); steer(DIRS.up); step(READY_MS + field().pace); return [teams[0].x, teams[0].y]; });
        expect(r).toEqual([5, 14]);
    });

    test('a turn pressed after a round is over does not carry into the next', async ({ page }) => {
        const r = await page.evaluate(() => { ground[15][23] = 1; stride(); steer(DIRS.up); step(DONE_MS); return turns.length; });
        expect(r).toBe(0);
    });

    test('three rounds win the field and open the next', async ({ page }) => {
        const r = await page.evaluate(() => {
            rounds.yours = 2; rounds.theirs = 1; ground[15][23] = 1; stride(); step(DONE_MS);
            return [state, score, reached, localStorage.getItem('light-cycles-reached')];
        });
        expect(r).toEqual(['cleared', 102, 2, '2']);
    });

    test('a field won without losing a round is worth 150 more', async ({ page }) => {
        const r = await page.evaluate(() => { rounds.yours = 2; ground[15][23] = 1; stride(); step(DONE_MS); return score; });
        expect(r).toBe(102 + 150);
    });

    test('a point for the neighbours at three ends the game', async ({ page }) => {
        const r = await page.evaluate(() => { rounds.theirs = 2; ground[15][6] = 2; stride(); step(DONE_MS); return [state, won]; });
        expect(r).toEqual(['over', false]);
    });

    test('the next field keeps the score and starts the rounds again', async ({ page }) => {
        const r = await page.evaluate(() => { score = 500; rounds.yours = 2; ground[15][23] = 1; stride(); step(DONE_MS); const s = score; nextField(); return [score === s, level, rounds.yours, rounds.theirs, phase]; });
        expect(r).toEqual([true, 2, 0, 0, 'ready']);
    });

    test('the twelfth field wins the game', async ({ page }) => {
        await start(page, 12);
        const r = await page.evaluate(() => {
            rounds.yours = 2;
            for (const t of teams.slice(1)) ground[t.y + t.dir.dy][t.x + t.dir.dx] = BLOCK;
            stride(); step(DONE_MS); return [state, won];
        });
        expect(r).toEqual(['over', true]);
    });

    test('the longest run of rounds won is kept, across fields, and a loss ends the run', async ({ page }) => {
        const r = await page.evaluate(() => {
            const win = () => { newRound(); phase = 'go'; ground[15][23] = 1; stride(); };
            const lose = () => { newRound(); phase = 'go'; ground[15][6] = 2; stride(); };
            const draw = () => { newRound(); phase = 'go'; ground[15][6] = 2; ground[15][23] = 1; stride(); };
            win(); win(); draw(); win(); lose(); win();
            return [run, bestRun, localStorage.getItem('light-cycles-best')];
        });
        expect(r).toEqual([1, 3, '3']);
    });
});

test.describe('the neighbours', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('turn away from the edge, a furrow and a stone', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1); phase = 'go';
            const [, it] = teams;
            Object.assign(it, { x: 0, y: 10, dir: DIRS.left });
            const edge = think(it) !== DIRS.left;
            Object.assign(it, { x: 20, y: 10, dir: DIRS.left });
            ground[10][19] = 1; const furrow = think(it) !== DIRS.left;
            ground[10][19] = BLOCK; const stone = think(it) !== DIRS.left;
            return [edge, furrow, stone];
        });
        expect(r).toEqual([true, true, true]);
    });

    test('a careful one turns to where there is more room', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1); phase = 'go'; Object.assign(field(), { care: 1, stray: 0 });
            const [, it] = teams;
            Object.assign(it, { x: 20, y: 5, dir: DIRS.left });
            for (let x = 0; x < COLS; x++) if (x !== 20) ground[5][x] = BLOCK; // a wall, with the team in the gap
            ground[5][20] = 2;
            return think(it) === DIRS.down; // 24 rows below, 5 above
        });
        expect(r).toBe(true);
    });

    test('go straight on when there is nowhere to go', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1);
            const [, it] = teams;
            for (const [dx, dy] of [[-1, 0], [0, 1], [0, -1]]) ground[it.y + dy][it.x + dx] = BLOCK;
            return think(it) === it.dir;
        });
        expect(r).toBe(true);
    });

    test('plough the same way for the same seed, and not for another', async ({ page }) => {
        const r = await page.evaluate(() => {
            const go = (s) => { seedRng(s); startGame(6); phase = 'go'; for (let i = 0; i < 25 && phase === 'go'; i++) stride(); return JSON.stringify(teams.slice(1).map((t) => t.path)); };
            return [go(1) === go(1), new Set([1, 2, 3, 4, 5, 6].map(go)).size > 1];
        });
        expect(r).toEqual([true, true]);
    });
});
