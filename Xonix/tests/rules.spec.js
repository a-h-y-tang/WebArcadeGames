// The rules, one tick at a time, with the clock stopped.
const { test, expect } = require('@playwright/test');
const { open, read, startFrozen, ticks, scene, picture, clearCoast } = require('./helpers');

const wave = (page) => read(page, () => { const { x, y, dx, dy } = waves[0]; return { x, y, dx, dy }; });

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the first coast is the game as it always was', () => {
    test('40 by 30 cells, a border of land, three waves, three lives, 75%', async ({ page }) => {
        await startFrozen(page);
        const rows = await picture(page);
        expect(rows).toHaveLength(30);
        expect(rows[0]).toBe('#'.repeat(40));
        expect(rows[29]).toBe('#'.repeat(40));
        for (const row of rows.slice(1, 29)) expect(row).toBe(`#${'.'.repeat(38)}#`);
        expect(await read(page, () => [player.x, player.y, lives, TARGET_PERCENT, TICK])).toEqual([20, 0, 3, 75, 0.085]);
        expect(await read(page, () => waves.map((w) => [w.x, w.y, w.dx, w.dy])))
            .toEqual([[10, 10, 1, 1], [24, 8, -1, 1], [30, 20, 1, -1]]);
    });
});

test.describe('building a bank', () => {
    const POND = ['##P##', '#...#', '#...#', '#...#', '#####'];

    test('a step off the land starts a bank', async ({ page }) => {
        await scene(page, POND);
        await read(page, () => movePlayer(0, 1));
        expect(await picture(page)).toEqual(['#####', '#.T.#', '#...#', '#...#', '#####']);
        expect(await read(page, () => [drawing, lives])).toEqual([true, 3]);
    });

    test('walking on land builds nothing, and the board has an edge', async ({ page }) => {
        await scene(page, POND);
        await read(page, () => { movePlayer(1, 0); movePlayer(0, -1); });
        expect(await read(page, () => [player.x, player.y, drawing])).toEqual([3, 0, false]);
    });

    test('crossing your own bank costs a life, and the bank washes away', async ({ page }) => {
        await scene(page, POND);
        await read(page, () => { for (const [x, y] of [[0, 1], [0, 1], [1, 0], [0, -1], [-1, 0]]) movePlayer(x, y); });
        expect(await read(page, () => [lives, drawing, player.x, player.y])).toEqual([2, false, 2, 0]);
        expect((await picture(page)).join('')).not.toContain('T');
        await expect(page.locator('#caption')).toContainText(/own bank/i);
    });

    test('walking into a wave costs a life', async ({ page }) => {
        await scene(page, ['##P##', '#.w.#', '#...#', '#####']);
        await read(page, () => movePlayer(0, 1));
        expect(await read(page, () => lives)).toBe(2);
        await expect(page.locator('#caption')).toContainText(/wave/i);
    });
});

test.describe('closing a bank', () => {
    const SPLIT = ['#######', '#w.T..#', '#..T..#', '#..T..#', '#######'];

    test('the side with no wave becomes land', async ({ page }) => {
        await scene(page, SPLIT);
        await read(page, () => closeBank());
        expect(await picture(page)).toEqual(['#######', '#..####', '#..####', '#..####', '#######']);
    });

    test('every cell claimed is a point, the bank’s own among them', async ({ page }) => {
        await scene(page, SPLIT);
        await read(page, () => closeBank());
        expect(await read(page, () => [score, claimedPercent()])).toEqual([9, 60]);
        await expect(page.locator('#claimed')).toHaveText('60%');
    });

    test('with a wave on both sides only the bank is claimed', async ({ page }) => {
        await scene(page, ['#######', '#w.T.w#', '#..T..#', '#######']);
        await read(page, () => closeBank());
        expect(await picture(page)).toEqual(['#######', '#..#..#', '#..#..#', '#######']);
        expect(await read(page, () => score)).toBe(2);
    });

    test('an island closes a bank like any other land', async ({ page }) => {
        await scene(page, ['##P####', '#.....#', '#.###.#', '#w....#', '#######']);
        await read(page, () => { movePlayer(0, 1); movePlayer(0, 1); });
        expect(await read(page, () => [drawing, score, lives])).toEqual([false, 1, 3]);
    });

    test('74.9% is not enough, and is not shown as 75%', async ({ page }) => {
        await startFrozen(page);
        await read(page, () => { claimed = Math.ceil(seaCells * 0.75) - 1; updateHud(); });
        await expect(page.locator('#claimed')).toHaveText('74%');
        expect(await read(page, () => coastIsClear())).toBe(false);
        expect(await read(page, () => { claimed += 1; return coastIsClear(); })).toBe(true);
    });
});

test.describe('waves', () => {
    test('run slantwise and turn back at a shore', async ({ page }) => {
        await scene(page, ['####', '#.w#', '#..#', '####']);
        await ticks(page);
        expect(await wave(page)).toEqual({ x: 1, y: 2, dx: -1, dy: 1 });
    });

    test('turn back at a headland’s corner; they used to stop dead there', async ({ page }) => {
        await scene(page, ['######', '#....#', '#.w..#', '#..###', '#..###', '######']);
        await ticks(page);
        expect(await wave(page)).toEqual({ x: 1, y: 1, dx: -1, dy: -1 });
    });

    test('run along a channel one cell wide; they used to stop dead there', async ({ page }) => {
        await scene(page, ['###', '#w#', '#.#', '#.#', '###']);
        const seen = [];
        for (let i = 0; i < 5; i++) { await ticks(page); seen.push((await wave(page)).y); }
        expect(seen).toEqual([2, 3, 2, 1, 2]);
    });

    test('never come ashore and never stand still, on any coast, half claimed', async ({ page }) => {
        const faults = await read(page, () => {
            const out = [];
            for (let n = 1; n <= COASTS.length; n++) {
                startGame(n);
                for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) {
                    if ((x * 7 + y * 13) % 29 === 0 && !waves.some((w) => w.x === x && w.y === y)) grid[y][x] = TILE.LAND;
                }
                for (let t = 0; t < 2000; t++) for (const w of waves) {
                    const [x, y] = [w.x, w.y];
                    moveWave(w);
                    if (grid[w.y][w.x] !== TILE.SEA) out.push(`ashore on ${n}`);
                    if (w.x === x && w.y === y) out.push(`still on ${n}`);
                }
            }
            return [...new Set(out)];
        });
        expect(faults).toEqual([]);
    });

    test('a wave that meets the bank breaks it', async ({ page }) => {
        await scene(page, ['######', '#w...#', '#.T..#', '#.T..#', '######']);
        await ticks(page);
        expect(await read(page, () => lives)).toBe(2);
        expect((await picture(page)).join('')).not.toContain('T');
    });

    test('the end of a bank is no safer than its middle; waves used to bounce off it', async ({ page }) => {
        await scene(page, ['######', '#wT..#', '#....#', '#....#', '######']);
        await ticks(page);
        expect(await read(page, () => lives)).toBe(2);
    });
});

test.describe('steering', () => {
    test('one press keeps the builder walking', async ({ page }) => {
        await startFrozen(page);
        await page.keyboard.press('ArrowRight');
        await ticks(page, 4);
        expect(await read(page, () => [player.x, player.y])).toEqual([24, 0]);
    });

    for (const [keys, way] of [[['ArrowDown', 'KeyS'], [20, 2]], [['ArrowLeft', 'KeyA'], [18, 0]], [['ArrowRight', 'KeyD'], [22, 0]]]) {
        for (const key of keys) {
            test(`${key} steers`, async ({ page }) => {
                await startFrozen(page);
                await page.keyboard.press(key);
                await ticks(page, 2);
                expect(await read(page, () => [player.x, player.y])).toEqual(way);
            });
        }
    }

    test('two quick turns are both taken, one a step', async ({ page }) => {
        await startFrozen(page);
        await page.keyboard.press('ArrowDown');
        await ticks(page, 3);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowUp');
        await ticks(page, 2);
        expect(await read(page, () => [player.x, player.y, lives])).toEqual([21, 2, 3]);
    });

    test('pressing straight back along the bank is ignored, not fatal', async ({ page }) => {
        await startFrozen(page);
        await page.keyboard.press('ArrowDown');
        await ticks(page, 3);
        await page.keyboard.press('ArrowUp');
        await ticks(page, 1);
        expect(await read(page, () => [player.y, lives])).toEqual([4, 3]);
    });

    test('the first step out can still be taken back', async ({ page }) => {
        await startFrozen(page);
        await page.keyboard.press('ArrowDown');
        await ticks(page, 1);
        await page.keyboard.press('ArrowUp');
        await ticks(page, 1);
        expect(await read(page, () => [player.y, lives, drawing])).toEqual([0, 3, false]);
    });

    test('after a life is lost the builder stands at the start until steered', async ({ page }) => {
        await startFrozen(page);
        await page.keyboard.down('ArrowDown');
        await ticks(page, 3);
        await read(page, () => loseLife('wave'));
        await page.keyboard.down('ArrowDown'); // the keyboard's own repeat
        await ticks(page, 3);
        expect(await read(page, () => [player.x, player.y])).toEqual([20, 0]);
    });
});

test.describe('the journey', () => {
    test('clearing a coast gives back a life, but never a fourth', async ({ page }) => {
        await startFrozen(page);
        await read(page, () => { lives = 1; });
        await clearCoast(page);
        expect(await read(page, () => [state, lives])).toEqual(['cleared', 2]);
        await read(page, () => { nextCoast(); lives = 3; });
        await clearCoast(page);
        expect(await read(page, () => [coast, lives])).toEqual([2, 3]);
    });

    test('the third life lost ends the game', async ({ page }) => {
        await startFrozen(page);
        await read(page, () => { loseLife('wave'); loseLife('wave'); });
        expect(await read(page, () => state)).toBe('running');
        await read(page, () => loseLife('wave'));
        expect(await read(page, () => [state, lives])).toEqual(['over', 0]);
    });
});
