// The whole game: room to room, the saves, the menu, the top five and the window.
const { test, expect } = require('@playwright/test');
const { CARD, open, start, rowsOf, finishRoom } = require('./helpers');

const get = (page, expression) => page.evaluate(expression);
const saved = (page, key) => page.evaluate((k) => localStorage.getItem(`ark-loading-${k}`), key);
const SCORES = 'ark-loading-scores';
const GAME = 'ark-loading-game';
const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `P${i + 1}`, score, room: 5 }));

/** Ends a game with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { startGame(5); score = n; endGame(); }, points);
    await page.waitForTimeout(CARD);
}

test.describe('From room to room', () => {
    test('loading a room leads to the next and opens it on the menu', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
        await start(page, 1);
        await finishRoom(page);
        await page.waitForTimeout(CARD);
        await page.keyboard.press('Space');
        expect(await get(page, '[level, score, state]')).toEqual([2, 100, 'playing']);
        expect(await saved(page, 'reached')).toBe('2');
        await page.reload();
        await expect(page.locator('#picker')).toBeVisible();
    });

    test('the twelfth room ends the game', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await finishRoom(page);
        expect(await get(page, 'state')).toBe('over');
        await expect(page.locator('#overlay-title')).toHaveText('The ark is loaded');
        await expect(page.locator('#name-form')).toBeVisible();
        await page.waitForTimeout(CARD);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        expect(await saved(page, 'game')).toBeNull();
        await page.reload();
        expect(JSON.parse(await saved(page, 'scores'))).toEqual([{ name: 'Ruth', score: 1200, room: 12 }]);
    });

    test('a score is safe from the moment the game ends, before its card comes up', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await finishRoom(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Start');
        expect(JSON.parse(await saved(page, 'scores'))).toEqual([{ name: 'Friend', score: 1200, room: 12 }]);
        expect(await saved(page, 'game')).toBeNull();
    });

    test('a room opened in another tab stays open', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await page.evaluate(() => localStorage.setItem('ark-loading-reached', '7'));
        await finishRoom(page);
        expect(await saved(page, 'reached')).toBe('7');
    });

    test('a loaded room can be done again, for its points once only', async ({ page }) => {
        await open(page);
        await start(page, 2);
        await page.keyboard.press('h');
        await finishRoom(page);
        await page.waitForTimeout(CARD);
        const first = await get(page, 'score');
        expect(first).toBeLessThan(200);
        await page.locator('#btn-again').click();
        expect(await get(page, '[level, score, moves, state]')).toEqual([2, 0, 0, 'playing']);
        await finishRoom(page);
        expect(await get(page, 'score')).toBe(200);
        await page.waitForTimeout(CARD);
        await page.keyboard.press('r');
        expect(await get(page, '[level, score, state]')).toEqual([2, 0, 'playing']);
    });

    test('a late press on Reset does not throw away a room just loaded', async ({ page }) => {
        await open(page);
        await start(page, 2);
        await finishRoom(page);
        await page.evaluate(() => byId('btn-reset').click());
        await page.keyboard.press('r');
        expect(await get(page, '[level, score, state]')).toEqual([2, 200, 'cleared']);
    });

    test('N asks before it leaves a room for the next, which then pays nothing', async ({ page }) => {
        await open(page);
        await start(page, 3);
        await page.keyboard.press('n');
        await expect(page.locator('#overlay-title')).toHaveText('Leave this room?');
        await page.waitForTimeout(CARD);
        await page.locator('#btn-back').click();
        expect(await get(page, '[level, state]')).toEqual([3, 'playing']);
        await page.keyboard.press('n');
        await page.waitForTimeout(CARD);
        await page.keyboard.press('Space');
        expect(await get(page, '[level, score, state]')).toEqual([4, 0, 'playing']);
        expect(await saved(page, 'reached')).toBe('4');
    });

    test('there is nothing after the last room to leave it for', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await page.keyboard.press('n');
        expect(await get(page, 'state')).toBe('playing');
        await page.keyboard.press('p');
        await expect(page.locator('#btn-skip')).toBeHidden();
    });

    test('the arrows on the menu choose among the rooms reached', async ({ page }) => {
        await open(page, { 'ark-loading-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. The Window');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toHaveText('3. The Window');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Space');
        expect(await get(page, 'level')).toBe(2);
    });
});

test.describe('A game left halfway', () => {
    test('is still there after a reload, step for step, undo and all', async ({ page }) => {
        await open(page);
        await start(page, 6);
        await page.evaluate(() => { score = 250; });
        for (const key of ['h', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(key);
        const before = await rowsOf(page);
        const figures = await get(page, '[level, score, moves]');
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await rowsOf(page)).toEqual(before);
        expect(await get(page, '[level, score, moves]')).toEqual(figures);
        for (let i = 0; i < 6; i++) await page.keyboard.press('u');
        expect(await rowsOf(page)).toEqual(await get(page, 'ROOMS[5].plan'));
        expect(await get(page, 'moves')).toBe(5);
    });

    test('goes on with the next room if one was just loaded', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await finishRoom(page);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await get(page, '[level, score, state]')).toEqual([2, 100, 'playing']);
    });

    test('can be left for the menu and taken up again', async ({ page }) => {
        await open(page);
        await start(page, 6);
        await page.keyboard.press('ArrowUp');
        const before = await rowsOf(page);
        await page.locator('#btn-pause').click();
        await page.waitForTimeout(CARD);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Ark Loading');
        // The second tap of a double tap lands on whatever button has come up there.
        await page.evaluate(() => { for (const id of ['btn-new', 'btn-scores', 'btn-start']) byId(id).click(); });
        expect(await get(page, 'state')).toBe('idle');
        await page.waitForTimeout(CARD);
        await page.locator('#btn-start').click();
        expect(await rowsOf(page)).toEqual(before);
    });

    test('is not lost from the scores when a new one starts', async ({ page }) => {
        await open(page, { [GAME]: { room: 4, score: 555 }, 'ark-loading-reached': '4', 'ark-loading-name': 'Ruth' });
        await page.locator('#btn-new').click();
        expect(await get(page, '[level, score, state]')).toEqual([4, 0, 'playing']);
        expect(JSON.parse(await saved(page, 'scores'))).toEqual([{ name: 'Ruth', score: 555, room: 4 }]);
    });

    test('is entered once, though the menu is open in two tabs', async ({ page }) => {
        await open(page, { [GAME]: { room: 5, score: 900 }, 'ark-loading-reached': '5' });
        const other = await page.context().newPage();
        await other.goto(page.url());
        await other.locator('#btn-new').click();
        await page.locator('#btn-new').click();
        expect(JSON.parse(await saved(page, 'scores'))).toHaveLength(1);
    });

    const base = { room: 1, score: 0, spent: 0 };
    for (const [what, value] of [
        ['cut short', '{"room":6,"sc'],
        ['for a room that is not there', { ...base, room: 40 }],
        ['with an impossible score', { ...base, score: 1e9 }],
    ]) {
        test(`a save ${what} is ignored`, async ({ page }) => {
            await open(page, { [GAME]: value });
            await expect(page.locator('#btn-start')).toHaveText('Start');
        });
    }
    for (const [what, value] of [
        ['through a wall', { ...base, path: 'ruuu' }],
        ['with letters that are no way', { ...base, path: 'r?x' }],
        ['that is not text', { ...base, path: [1, 2] }],
        ['that has already loaded the room', { ...base, path: 'rrr' }],
        ['with no count of what was spent', { ...base, spent: 'x', path: 'r' }],
    ]) {
        test(`a path ${what} is set out afresh`, async ({ page }) => {
            await open(page, { [GAME]: value });
            await page.locator('#btn-start').click();
            expect(await get(page, '[state, level, moves]')).toEqual(['playing', 1, 0]);
            expect(await rowsOf(page)).toEqual(await get(page, 'ROOMS[0].plan'));
        });
    }
});

test.describe('The top five', () => {
    test('a high score asks for a name, and is on the list from the menu', async ({ page }) => {
        await open(page);
        await finish(page, 640);
        await page.locator('#name-input').fill('  Ruth   of Moab the gleaner ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine td')).toHaveText(['1', 'Ruth of Moab', '640', '5']);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores tbody')).toContainText('Ruth of Moab');
    });

    test('keeps five, in order, and an equal score goes below', async ({ page }) => {
        await open(page, { [SCORES]: five });
        await finish(page, 800);
        await page.locator('#name-input').fill('Boaz');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody td:nth-child(2)')).toHaveText(['P1', 'P2', 'Boaz', 'P3', 'P4']);
    });

    test('a score below the list is not asked for a name', async ({ page }) => {
        await open(page, { [SCORES]: five });
        await finish(page, 500);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('a score left unsigned is kept under the last name', async ({ page }) => {
        await open(page, { 'ark-loading-name': 'Naomi' });
        await finish(page, 300);
        await page.locator('#btn-home').click();
        expect(JSON.parse(await saved(page, 'scores'))[0]).toEqual({ name: 'Naomi', score: 300, room: 5 });
    });

    test('closing the page on the name box keeps the score too', async ({ page }) => {
        await open(page);
        await finish(page, 300);
        await page.reload();
        expect(JSON.parse(await saved(page, 'scores'))[0].score).toBe(300);
    });

    test('typing a name does not walk Noah or press buttons', async ({ page }) => {
        await open(page);
        await finish(page, 300);
        await page.locator('#name-input').pressSequentially('nap whr');
        await expect(page.locator('#name-input')).toHaveValue('nap whr');
        expect(await get(page, 'state')).toBe('over');
    });

    test('keys left over from play stay out of the name', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startGame(3); score = 300; endGame(); });
        await page.keyboard.type('dd');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.waitForTimeout(CARD);
        await page.keyboard.type('Dan');
        await expect(page.locator('#name-input')).toHaveValue('Dan');
    });

    test('names are text, never markup', async ({ page }) => {
        await open(page, { [SCORES]: [{ name: '<img src=x>', score: 5, room: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores img')).toHaveCount(0);
        await expect(page.locator('#scores tbody')).toContainText('<img src=x>');
    });

    test('damaged scores are dropped and the rest kept', async ({ page }) => {
        await open(page, { [SCORES]: [null, { name: 4 }, { name: 'A', score: -1, room: 1 }, { name: 'B', score: 5, room: 99 }, { name: 'Ok', score: 7, room: 2 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });

    test('the game plays on when the browser blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await finish(page, 640);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody')).toContainText('Ruth');
    });

    test('the records of the first version still count, unless they cannot be true', async ({ page }) => {
        await open(page, { 'sokoban.best.3': '17', 'sokoban.best.4': '2', 'ark-loading-fewest': '[9,' });
        await start(page, 4);
        await expect(page.locator('#best')).toHaveText('17');
        await start(page, 5);
        await expect(page.locator('#best')).toHaveText('–');
        await start(page, 4);
        await finishRoom(page);
        expect(JSON.parse(await saved(page, 'fewest'))[3]).toBe(13);
    });
});

test.describe('Fitting the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [500, 400], [1000, 380], [240, 400]]) {
        test(`every room fits ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            for (const n of [1, 7, 12]) {
                await start(page, n);
                await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
                const box = await page.locator('#game').boundingBox();
                expect(box.x, `room ${n}`).toBeGreaterThanOrEqual(0);
                expect(box.y, `room ${n}`).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width, `room ${n}`).toBeLessThanOrEqual(width);
                expect(box.y + box.height, `room ${n}`).toBeLessThanOrEqual(height);
                const board = await page.locator('#canvas').boundingBox();
                expect(Math.max(board.width / width, board.height / height), `room ${n}`).toBeGreaterThan(0.4);
            }
        });
    }
});
