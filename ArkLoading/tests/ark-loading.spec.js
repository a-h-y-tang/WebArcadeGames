// Playing a room: walking, pushing, undo, hints, points, keys and mouse.
const { test, expect } = require('@playwright/test');
const { CARD, open, start, rowsOf, cellAt, click, finishRoom } = require('./helpers');

const get = (page, expression) => page.evaluate(expression);
const LANE = ['########', '#@ $  .#', '#      #', '########'];
const TWO = ['########', '#@ $$ .#', '#     .#', '########'];

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('The title', () => {
    test('has the name, the goal and a way in', async ({ page }) => {
        await expect(page).toHaveTitle('Ark Loading');
        await expect(page.locator('#overlay-title')).toHaveText('Ark Loading');
        await expect(page.locator('#overlay-note')).toContainText('mark');
        await expect(page.locator('#btn-start')).toBeFocused();
        await page.keyboard.press('Space');
        expect(await get(page, 'state')).toBe('playing');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('an arrow key starts a first game, as it always did', async ({ page }) => {
        await page.keyboard.press('ArrowRight');
        expect(await get(page, '[state, level]')).toEqual(['playing', 1]);
    });

    test('Tab, Ctrl and letters do not start it', async ({ page }) => {
        for (const key of ['Tab', 'Control', 'x', 'r', 'u']) await page.keyboard.press(key);
        expect(await get(page, 'state')).toBe('idle');
    });
});

test.describe('Walking and pushing', () => {
    test('a step counts as a move, and a wall does not', async ({ page }) => {
        await start(page, 1, LANE);
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#moves')).toHaveText('0');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#moves')).toHaveText('1');
        expect((await rowsOf(page))[1]).toBe('# @$  .#');
    });

    for (const keys of [['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'], ['s', 'd', 'w', 'a'], ['S', 'D', 'W', 'A']]) {
        test(`${keys.join(' ')} walk round in a ring`, async ({ page }) => {
            await start(page, 1, LANE);
            for (const [i, at] of [[0, [1, 2]], [1, [2, 2]], [2, [2, 1]], [3, [1, 1]]]) {
                await page.keyboard.press(keys[i]);
                expect(await get(page, '[position.noah % room.w, Math.floor(position.noah / room.w)]')).toEqual(at);
            }
        });
    }

    test('a crate goes ahead of Noah, and loads the room on the last mark', async ({ page }) => {
        await start(page, 1, LANE);
        for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
        expect((await rowsOf(page))[1]).toBe('#   @$.#');
        expect(await get(page, 'state')).toBe('playing');
        await page.keyboard.press('ArrowRight');
        expect((await rowsOf(page))[1]).toBe('#    @*#');
        expect(await get(page, 'state')).toBe('cleared');
    });

    test('a crate will not go through a wall, nor push another crate', async ({ page }) => {
        await start(page, 1, TWO);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        expect((await rowsOf(page))[1]).toBe('# @$$ .#');
        await start(page, 1, ['#####', '#@$##', '#  .#', '#####']);
        await page.keyboard.press('ArrowRight');
        expect((await rowsOf(page))[1]).toBe('#@$##');
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('crates are only ever pushed, never pulled', async ({ page }) => {
        await start(page, 1, LANE);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowLeft');
        expect((await rowsOf(page))[1]).toBe('#@ $  .#');
    });
});

test.describe('The mouse', () => {
    test('a click on the floor walks there by the shortest way round', async ({ page }) => {
        await start(page, 1, LANE);
        await click(page, 5, 1);
        expect((await rowsOf(page))[1]).toBe('#  $ @.#');
        await expect(page.locator('#moves')).toHaveText('6');
    });

    test('a click on a crate walks up to it, and the next one pushes', async ({ page }) => {
        await start(page, 1, LANE);
        await click(page, 3, 1);
        expect((await rowsOf(page))[1]).toBe('# @$  .#');
        await click(page, 3, 1);
        expect((await rowsOf(page))[1]).toBe('#  @$ .#');
    });

    test('a click where Noah cannot get says so', async ({ page }) => {
        await start(page, 1, ['#######', '#@$ $ #', '#######'].map((row) => row.replace('$ $ #', '$ $.#')));
        await click(page, 3, 1);
        await expect(page.locator('#notice')).toContainText('no way');
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('a drag walks Noah along with the pointer', async ({ page }) => {
        await start(page, 1, LANE);
        const from = await cellAt(page, 1, 1);
        const down = await cellAt(page, 1, 2);
        const across = await cellAt(page, 4, 2);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(down.x, down.y, { steps: 8 });
        await page.mouse.move(across.x, across.y, { steps: 20 });
        await page.mouse.up();
        expect((await rowsOf(page))[2]).toBe('#   @  #');
    });

    test('a click on Noah or a wall does nothing', async ({ page }) => {
        await start(page, 1, LANE);
        await click(page, 1, 1);
        await click(page, 3, 0);
        await expect(page.locator('#moves')).toHaveText('0');
        await expect(page.locator('#notice')).toBeHidden();
    });
});

test.describe('Undo and reset', () => {
    test('undo takes back one step at a time, push and count together', async ({ page }) => {
        await start(page, 1, LANE);
        for (const key of ['ArrowRight', 'ArrowRight', 'u']) await page.keyboard.press(key);
        expect((await rowsOf(page))[1]).toBe('# @$  .#');
        await expect(page.locator('#moves')).toHaveText('1');
        await page.keyboard.press('z');
        await page.keyboard.press('z');
        expect((await rowsOf(page))[1]).toBe('#@ $  .#');
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('reset sets the room out again, and undo brings back what it gave up', async ({ page }) => {
        await start(page, 6);
        const fresh = await rowsOf(page);
        for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowDown']) await page.keyboard.press(key);
        const before = await rowsOf(page);
        const moves = await get(page, 'moves');
        await page.keyboard.press('r');
        await page.keyboard.press('r');
        expect(await rowsOf(page)).toEqual(fresh);
        await expect(page.locator('#moves')).toHaveText('0');
        await page.locator('#btn-undo').click();
        expect(await rowsOf(page)).toEqual(before);
        expect(await get(page, 'moves')).toBe(moves);
    });

    test('the undo button shows when there is nothing to take back', async ({ page }) => {
        await start(page, 1, LANE);
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'false');
    });
});

test.describe('Hints', () => {
    test('show the next push of the shortest way, for five moves, once', async ({ page }) => {
        await start(page, 1, LANE);
        await page.keyboard.press('h');
        expect(await get(page, '[hint.crate, hint.dir, moves]')).toEqual([11, 'right', 5]);
        await page.keyboard.press('h');
        expect(await get(page, 'moves')).toBe(5);
        await page.keyboard.press('ArrowRight');
        expect(await get(page, '!!hint')).toBe(true); // walking up to the crate
        await page.keyboard.press('ArrowRight');
        expect(await get(page, '[!!hint, moves]')).toEqual([false, 7]);
    });

    test('undo does not give back what a hint cost', async ({ page }) => {
        await start(page, 1, LANE);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('h');
        await page.keyboard.press('u');
        expect(await get(page, 'moves')).toBe(5);
        await page.keyboard.press('u');
        expect(await get(page, 'moves')).toBe(5);
    });

    test('a hint goes when another crate is pushed', async ({ page }) => {
        await start(page, 5);
        await page.keyboard.press('h');
        const other = await get(page, `(() => {
            const free = position.crates.filter((c) => c !== hint.crate);
            position = { noah: free[0] - 1, crates: position.crates };
            move('right');
            return !!hint;
        })()`);
        expect(other).toBe(false);
    });

    test('following hints loads every room', async ({ page }) => {
        const states = await page.evaluate(() => ROOMS.map((_, i) => {
            startGame(i + 1);
            for (let n = 0; n < 60 && state === 'playing'; n++) {
                askHint();
                const { crate, dir } = hint;
                const beside = crate - room.step[dir];
                for (const step of walkTo(room, position, (cell) => cell === beside)) move(step);
                move(dir);
            }
            return state;
        }));
        expect(states).toEqual([...Array(11).fill('cleared'), 'over']);
    });

    test('a room that cannot be finished costs nothing to ask about, and says how far to go back', async ({ page }) => {
        await start(page, 1, ['######', '#    #', '#@$. #', '#    #', '######']);
        for (const key of ['ArrowRight', 'u', 'ArrowDown', 'ArrowRight', 'ArrowUp']) await page.keyboard.press(key);
        expect((await rowsOf(page))[1]).toBe('# $  #'); // against the top wall for good
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('h');
        await expect(page.locator('#notice')).toContainText('Undo 2 moves');
        expect(await get(page, '[!!hint, moves]')).toEqual([false, 4]);
        await page.keyboard.press('u');
        await page.keyboard.press('u');
        await expect(page.locator('#notice')).toBeHidden();
        expect(await get(page, 'solve(room, position) !== null')).toBe(true);
    });
});

test.describe('Points', () => {
    test('the aim pays the whole, and more moves pay less, down to a quarter', async ({ page }) => {
        expect(await page.evaluate(() => [
            pointsFor(1, 3, 3), pointsFor(4, 26, 13), pointsFor(12, 970, 97), pointsFor(2, 1, 6),
        ])).toEqual([100, 200, 300, 200]);
    });

    test('a loaded room shows what it paid', async ({ page }) => {
        await start(page, 4);
        await finishRoom(page);
        await expect(page.locator('#score')).toHaveText('400');
        await expect(page.locator('#overlay-title')).toHaveText('The room is loaded');
        await expect(page.locator('#overlay-note')).toContainText('13 moves');
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 6:14');
    });

    test('the fewest moves for each room are kept, and never go up', async ({ page }) => {
        await start(page, 2);
        await expect(page.locator('#best')).toHaveText('–');
        await finishRoom(page);
        await start(page, 2);
        await expect(page.locator('#best')).toHaveText('6');
        await page.keyboard.press('h');
        await finishRoom(page);
        await start(page, 2);
        await expect(page.locator('#best')).toHaveText('6');
    });
});

test.describe('Keys and focus', () => {
    test('a paused room takes no moves', async ({ page }) => {
        await start(page, 1, LANE);
        await page.keyboard.press('p');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('u');
        await expect(page.locator('#moves')).toHaveText('0');
        await page.keyboard.press('p');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#moves')).toHaveText('1');
        await page.keyboard.press('Escape');
        expect(await get(page, 'state')).toBe('paused');
    });

    test('keys still held when the room is loaded do not run past its card', async ({ page }) => {
        await start(page, 1);
        await finishRoom(page);
        for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        expect(await get(page, '[state, level]')).toEqual(['cleared', 1]);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page, 1, LANE);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Control+z');
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('a clicked button gives the keys back to the game', async ({ page }) => {
        await start(page, 1, LANE);
        await page.keyboard.press('ArrowRight');
        await page.locator('#btn-reset').click();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('the buttons do what the keys do', async ({ page }) => {
        await start(page, 1, LANE);
        await page.locator('#btn-hint').click();
        expect(await get(page, '!!hint')).toBe(true);
        await page.locator('#btn-pause').click();
        expect(await get(page, 'state')).toBe('paused');
        await page.waitForTimeout(CARD);
        await page.locator('#btn-start').click();
        expect(await get(page, 'state')).toBe('playing');
    });

    test('the picture is drawn, and rests when nothing moves', async ({ page }) => {
        await start(page, 6);
        await expect.poll(() => get(page, 'dirty')).toBe(false);
        const colours = await page.evaluate(() => {
            const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const seen = new Set();
            for (let i = 0; i < data.length; i += 4 * 97) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
            return seen.size;
        });
        expect(colours).toBeGreaterThan(12);
    });
});
