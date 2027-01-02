// The twelve camps and the mazes between them.
const { test, expect } = require('@playwright/test');
const { open, start } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve camps, each with a name of its own and a verse', async ({ page }) => {
    const stages = await page.evaluate(() => STAGES);
    expect(stages).toHaveLength(12);
    expect(new Set(stages.map((s) => s.name)).size).toBe(12);
    for (const s of stages) {
        expect(s.verse.length, s.name).toBeGreaterThan(10);
        expect(s.ref, s.name).toMatch(/^(Exodus|Numbers|Deuteronomy) \d+:\d+$/);
    }
});

test('the journey gets longer, and brings something new on the way', async ({ page }) => {
    const stages = await page.evaluate(() => STAGES);
    expect(stages[11].size).toBeGreaterThan(stages[0].size * 2);
    for (const kind of ['night', 'wells', 'standards']) {
        expect(stages[0][kind], kind).toBeFalsy();
        expect(stages.some((s) => s[kind]), kind).toBe(true);
    }
});

test('every cell of every maze can be reached, and walls agree from both sides', async ({ page }) => {
    const bad = await page.evaluate(() => {
        const faults = [];
        for (let n = 1; n <= STAGES.length; n++) {
            for (let i = 0; i < 25; i++) {
                loadStage(n);
                const found = distances(maze, player);
                if (found.flat().some((d) => d < 0)) faults.push(`${n}: cut off`);
                maze.forEach((row, y) => row.forEach((c, x) => {
                    if (c.walls[1] !== (x + 1 < COLS ? row[x + 1].walls[3] : true)) faults.push(`${n}: ${x},${y} east`);
                    if (c.walls[2] !== (y + 1 < ROWS ? maze[y + 1][x].walls[0] : true)) faults.push(`${n}: ${x},${y} south`);
                    if (x === 0 && !c.walls[3]) faults.push(`${n}: west edge`);
                    if (y === 0 && !c.walls[0]) faults.push(`${n}: north edge`);
                }));
            }
        }
        return faults;
    });
    expect(bad).toEqual([]);
});

test('everything promised is laid out, each in a cell of its own, clear of start and camp', async ({ page }) => {
    const bad = await page.evaluate(() => {
        const faults = [];
        STAGES.forEach((s, i) => {
            for (let k = 0; k < 25; k++) {
                loadStage(i + 1);
                const count = (kind) => things.filter((t) => t.kind === kind).length;
                if (count('bread') !== s.bread) faults.push(`${s.name} bread`);
                if (count('well') !== (s.wells || 0)) faults.push(`${s.name} wells`);
                if (count('standard') !== (s.standards ? 4 : 0)) faults.push(`${s.name} standards`);
                const cells = [player, exit, ...things].map((t) => `${t.x},${t.y}`);
                if (new Set(cells).size !== cells.length) faults.push(`${s.name} shares a cell`);
            }
        });
        return faults;
    });
    expect(bad).toEqual([]);
});

test('some later mazes have more than one way round; the first never does', async ({ page }) => {
    const openings = (n) => page.evaluate((c) => {
        loadStage(c);
        const open = maze.flat().reduce((sum, cell) => sum + cell.walls.filter((w) => !w).length, 0) / 2;
        return open - (COLS * ROWS - 1); // a perfect maze has exactly one opening fewer than cells
    }, n);
    expect(await openings(1)).toBe(0);
    expect(await openings(12)).toBeGreaterThan(0);
});

test('mazes differ from game to game', async ({ page }) => {
    const look = () => page.evaluate(() => { loadStage(1); return JSON.stringify(maze); });
    expect(await look()).not.toBe(await look());
});

test('the shortest route ends every stage, with time in hand', async ({ page }) => {
    for (let n = 1; n <= 12; n++) {
        await start(page, n);
        const r = await page.evaluate(() => {
            const route = solvePath();
            const needs = route.length * STEP;
            for (const way of route) movePlayer(way);
            return { state, won, needs, timeLimit };
        });
        expect(r.state, `camp ${n}`).toBe(n < 12 ? 'arrived' : 'over');
        expect(r.won).toBe(n === 12);
        expect(r.timeLimit, `camp ${n}`).toBeGreaterThan(r.needs * 2);
    }
});

test('someone trying passages without a plan gets there, flags aside', async ({ page }) => {
    // Explores depth first, going back at dead ends, at six cells a second. It cannot
    // see the maze from above, as a player can, so a player should do better.
    const rates = await page.evaluate(() => {
        const explore = () => {
            const visited = new Set();
            const back = [];
            let steps = 0;
            const id = (x, y) => y * COLS + x;
            while (state === 'playing') {
                visited.add(id(player.x, player.y));
                const ways = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].filter((w) => canMove(player, w)
                    && !visited.has(id(player.x + MOVES[w].dx, player.y + MOVES[w].dy)));
                const near = (w) => Math.abs(exit.x - player.x - MOVES[w].dx) + Math.abs(exit.y - player.y - MOVES[w].dy);
                ways.sort((a, b) => near(a) - near(b));
                if (ways.length) { back.push(ways[0]); movePlayer(ways[0]); }
                else if (back.length) movePlayer(OPPOSITE[back.pop()]);
                else visited.clear(); // been everywhere: the camp was passed before it opened
                steps++;
                if (steps / 6 > timeLeft) return false; // wells add to timeLeft, which is otherwise still
            }
            return true;
        };
        return STAGES.map((s, i) => {
            let made = 0;
            for (let k = 0; k < 60; k++) { startGame(i + 1); if (explore()) made++; }
            return made / 60;
        });
    });
    // Not the camps with flags: a player sees where those are, and this does not.
    const flags = await page.evaluate(() => STAGES.map((s) => Boolean(s.standards)));
    rates.forEach((r, i) => { if (!flags[i]) expect(r, `camp ${i + 1}`).toBeGreaterThan(0.85); });
});

test('the day is always long enough for the best route at a third of walking speed', async ({ page }) => {
    const short = await page.evaluate(() => {
        let worst = Infinity;
        for (let n = 1; n <= STAGES.length; n++) {
            for (let k = 0; k < 60; k++) {
                loadStage(n);
                worst = Math.min(worst, timeLimit - solvePath().length * STEP * 3);
            }
        }
        return worst;
    });
    expect(short).toBeGreaterThan(0);
});
