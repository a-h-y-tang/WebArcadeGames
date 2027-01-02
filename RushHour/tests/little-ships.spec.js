// Little Ships played in the browser with mouse and keyboard.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, wayOut, ship, square, sailAll, setRows } = require('./helpers');

test.describe.configure({ mode: 'parallel' });

const begin = (page) => page.getByRole('button', { name: 'Begin the journey' }).click();
const practise = (page, level) => page.evaluate((n) => startPractice(n), level);
const TITLE = 'Little Ships';
// Room to try things: A goes across, B up and down, and X is one ship from the gate.
const ROOMY = ['......', '.AA...', 'XX..B.', '....B.', '......', '......'];
const at = (page, id) => page.evaluate((i) => { const { r, c } = board.ships.find((s) => s.id === i); return [r, c]; }, id);

test.describe('the menu', () => {
    test('has the title, a verse, and ways to play', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle(TITLE);
        await expect(page.locator('#overlay-title')).toHaveText(TITLE);
        await expect(page.locator('#overlay-verse')).toContainText('Mark 4:35');
        await expect(page.getByRole('button', { name: 'Begin the journey' })).toBeFocused();
        await expect(page.locator('body')).not.toContainText(/rush hour/i);
    });

    test('high scores open from the menu, even with none yet', async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#overlay-sub')).toContainText('No journeys yet');
        await page.getByRole('button', { name: 'Menu' }).click();
        await expect(page.locator('#overlay-title')).toHaveText(TITLE);
    });

    test('only harbours reached can be practised', async ({ page }) => {
        await open(page, { 'rushhour-progress': '3', 'rushhour-bests': { 1: 3, 2: 9 } });
        await page.getByRole('button', { name: 'Harbours' }).click();
        const harbours = page.locator('#level-select button');
        await expect(harbours).toHaveCount(12);
        await expect(page.locator('#level-select button:disabled')).toHaveCount(9);
        await expect(harbours.nth(0)).toHaveClass(/done/);          // at its aim
        await expect(harbours.nth(1)).not.toHaveClass(/done/);
        await expect(harbours.nth(1)).toContainText('best 9');
        await harbours.nth(2).click();
        await expect(page.locator('#board-name')).toHaveText('The Deep Water');
    });
});

test.describe('sailing', () => {
    test('a harbour opens by saying what to do', async ({ page }) => {
        await open(page);
        await begin(page);
        await expect(page.locator('#status')).toHaveText('Bring the white sail out by the gate.');
    });

    test('drag a ship: it follows the mouse, stops at other ships and lands on a square', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY);
        const box = await ship(page, 'X').boundingBox();
        const cell = box.width / 2;
        await page.mouse.move(box.x + 10, box.y + cell / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + 10 + cell * 0.7, box.y + cell / 2, { steps: 4 });
        expect((await ship(page, 'X').boundingBox()).x).toBeCloseTo(box.x + cell * 0.7, 0);
        await page.mouse.move(box.x + 10 + cell * 5, box.y + cell / 2, { steps: 4 });
        expect((await ship(page, 'X').boundingBox()).x).toBeCloseTo(box.x + cell * 2, 0);
        await page.mouse.up();
        expect(await at(page, 'X')).toEqual([2, 2]);
        await expect(page.locator('#moves')).toHaveText('1');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('a ship let go near where it began goes back, with no move counted', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY);
        const box = await ship(page, 'B').boundingBox();
        await page.mouse.move(box.x + 20, box.y + 20);
        await page.mouse.down();
        await page.mouse.move(box.x + 20, box.y + 20 + box.width * 0.4, { steps: 4 });
        await page.mouse.up();
        await expect(page.locator('#moves')).toHaveText('0');
        await expect.poll(async () => Math.round((await ship(page, 'B').boundingBox()).y - box.y)).toBe(0);
    });

    test('click a ship, then a marked square', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY);
        await ship(page, 'A').click();
        await expect(ship(page, 'A')).toHaveClass(/picked/);
        await expect(page.locator('.square.reach')).toHaveCount(4);
        await square(page, 1, 5).click();
        expect(await at(page, 'A')).toEqual([1, 4]);
        await square(page, 1, 1).click();
        expect(await at(page, 'A')).toEqual([1, 1]);
        await expect(page.locator('#moves')).toHaveText('0');       // back where it began
    });

    test('a click off the line of the ship says so', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY);
        await ship(page, 'A').click();
        await square(page, 5, 0).click();
        await expect(page.locator('#status')).toContainText('left and right');
        await ship(page, 'B').click();
        await square(page, 5, 0).click();
        await expect(page.locator('#status')).toContainText('up and down');
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('a whole harbour with the keyboard alone', async ({ page }) => {
        await open(page);
        const way = await wayOut(page, 0);
        await page.keyboard.press('Enter');     // Begin the journey
        await expect(ship(page, 'X')).toBeFocused();
        await expect(page.locator('.ship').first()).toHaveAttribute('data-id', 'X');
        for (const [id, by] of way) {
            // Tab goes round the ships from the lead ship on; Shift and Tab goes back.
            const order = await page.locator('.ship').evaluateAll((all) => all.map((e) => e.dataset.id));
            const steps = order.indexOf(id) - order.indexOf(await page.evaluate(() => picked));
            for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? 'Tab' : 'Shift+Tab');
            await expect(ship(page, id)).toBeFocused();
            const across = await page.evaluate((i) => board.ships.find((s) => s.id === i).across, id);
            const key = across ? (by > 0 ? 'ArrowRight' : 'ArrowLeft') : (by > 0 ? 'ArrowDown' : 'ArrowUp');
            for (let i = 0; i < Math.abs(by); i++) await page.keyboard.press(key);
        }
        await expect(page.locator('#overlay-title')).toHaveText('Out to sea!');
        await expect(page.locator('#overlay-sub')).toContainText('3 moves');    // squares are not moves
    });

    test('after each move the message says what room is left', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY);
        await ship(page, 'A').focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#status')).toHaveText('Room: 2 left, 2 right.');
        await ship(page, 'B').focus();
        await page.keyboard.press('ArrowDown');
        await expect(page.locator('#status')).toHaveText('Room: 3 up, 1 down.');
    });

    test('an arrow a ship cannot follow is explained', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY);
        await ship(page, 'B').focus();
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#status')).toContainText('up and down');
        await ship(page, 'X').focus();
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#status')).toContainText('No room');
    });

    test('messages keep to one line on a narrow phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await open(page);
        await practise(page, 0);
        const said = await page.evaluate(() => Object.values(MESSAGES).map((text) => {
            say(text);
            return [text, $('status').offsetHeight];
        }));
        expect(said.length).toBeGreaterThan(4);
        for (const [text, height] of said) expect(height, text).toBe(24);
    });
});

test.describe('taking back, starting over and hints', () => {
    test('take back by button and by key', async ({ page }) => {
        await open(page);
        await practise(page, 3);
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await sailAll(page, (await wayOut(page, 3)).slice(0, 2));
        await page.locator('#btn-undo').click();
        await expect(page.locator('#moves')).toHaveText('1');
        await page.keyboard.press('u');
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('start over by button and by key, and take that back', async ({ page }) => {
        await open(page);
        await practise(page, 3);
        await expect(page.locator('#btn-over')).toBeDisabled();
        await sailAll(page, (await wayOut(page, 3)).slice(0, 4));
        await page.locator('#btn-over').click();
        await expect(page.locator('#moves')).toHaveText('0');
        await page.locator('#btn-undo').click();
        await expect(page.locator('#moves')).toHaveText('4');
        await page.keyboard.press('r');
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('hints, followed from the start, meet the aim of the last harbour', async ({ page }) => {
        test.setTimeout(30_000);
        await open(page);
        await practise(page, 11);
        for (let made = 0; made < 33; made++) {
            await expect(page.locator('#moves')).toHaveText(String(made));
            await page.keyboard.press('h');
            await page.locator('.square.hinted').click();
        }
        await expect(page.locator('#overlay-title')).toHaveText('Out to sea!');
        await expect(page.locator('#overlay-sub')).toContainText('33 moves');
    });

    test('a hint is found quickly, even in the largest harbour', async ({ page }) => {
        await open(page);
        const slowest = await page.evaluate(() => Math.max(...HARBOURS.map((_, level) => {
            const { ships } = newBoard(level);
            const began = performance.now();
            shortestWay(ships);
            return performance.now() - began;
        })));
        expect(slowest).toBeLessThan(1000);     // far less on its own; the suite runs in parallel
    });

    test('asking twice counts once, even after leaving and coming back', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.locator('#btn-hint').click();
        await page.locator('#btn-hint').click();
        await expect(page.locator('#hints')).toHaveText('1');
        await page.reload();
        await page.getByRole('button', { name: 'Continue the journey' }).click();
        await page.locator('#btn-hint').click();
        await expect(page.locator('#hints')).toHaveText('1');
        await page.locator('.square.hinted').click();
        await expect(page.locator('.hinted')).toHaveCount(0);
        await page.locator('#btn-hint').click();
        await expect(page.locator('#hints')).toHaveText('2');
    });

    test('a hint says in words which way and how far', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY.map((row) => row.replace(/A/g, '.')));
        await page.keyboard.press('h');
        await expect(page.locator('#status')).toHaveText(/^Sail this ship (2 squares up|1 square down|2 squares down)\.$/);
        await setRows(page, ['......', '......', 'XX....', '......', '......', '......']);
        await page.keyboard.press('h');
        await expect(page.locator('#status')).toHaveText('Sail this ship 4 squares right.');
    });

    test('picking another ship puts the hint away', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await page.locator('#btn-hint').click();
        const hinted = await page.evaluate(() => picked);
        await ship(page, hinted === 'X' ? 'E' : 'X').click();
        await expect(page.locator('.hinted')).toHaveCount(0);
    });
});

test.describe('finishing a harbour', () => {
    test('meeting the aim pays in full, and going over pays less', async ({ page }) => {
        await open(page);
        await begin(page);
        await sailAll(page, await wayOut(page, 0));
        await expect(page.locator('#overlay-title')).toHaveText('Out to sea!');
        await expect(page.locator('#overlay-sub')).toContainText('the fewest there can be');
        await expect(page.locator('#overlay-points')).toContainText('+60 points');
        await page.getByRole('button', { name: 'Next harbour' }).click();
        const way = await wayOut(page, 1);
        await sailAll(page, [['E', -1], way[0], ['E', 1], ...way.slice(1)]);
        const moves = await page.evaluate(() => board.moves.length);
        expect(moves).toBeGreaterThan(5);
        await expect(page.locator('#overlay-sub')).toContainText('The aim is 5');
        await expect(page.locator('#overlay-points')).toContainText(`+${100 - 5 * (moves - 5)} points`);
    });

    test('the fewest moves are remembered, and a worse result does not replace them', async ({ page }) => {
        await open(page, { 'rushhour-bests': { 1: 4 } });
        const way = await wayOut(page, 0);
        await practise(page, 0);
        await sailAll(page, way);
        expect(await page.evaluate(() => loadBests())).toEqual({ 1: 3 });
        await practise(page, 0);
        await setRows(page, ROOMY);
        await sailAll(page, [['A', 1], ['B', 1], ['A', 1], ['B', 1], ['X', 4]]);
        expect(await page.evaluate(() => [board.moves.length, loadBests()])).toEqual([5, { 1: 3 }]);
    });

    test('nothing moves once the ship is out', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await sailAll(page, await wayOut(page, 0));
        await page.keyboard.press('u');
        await page.keyboard.press('r');
        await page.keyboard.press('h');
        expect(await page.evaluate(() => [state, board.moves.length, board.hints])).toEqual(['cleared', 3, 0]);
    });

    test('practice offers the next harbour, and none after the last', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await sailAll(page, await wayOut(page, 0));
        await page.getByRole('button', { name: 'Next harbour' }).click();
        await expect(page.locator('#level')).toHaveText('2/12');
        await practise(page, 11);
        await sailAll(page, await wayOut(page, 11));
        await expect(page.locator('#overlay-title')).toHaveText('Out to sea!');
        await expect(page.getByRole('button', { name: 'Next harbour' })).toBeHidden();
    });
});

test.describe('pausing', () => {
    test('P and Escape pause and resume, and the clock stops', async ({ page }) => {
        await open(page);
        await practise(page, 1);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        const before = await page.evaluate(() => boardMs);
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => boardMs)).toBe(before);
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
        await expect.poll(() => page.evaluate(() => boardMs)).toBeGreaterThan(before);
    });

    test('hiding the page pauses the game, and lets go of a ship being dragged', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY);
        const box = await ship(page, 'X').boundingBox();
        await page.mouse.move(box.x + 10, box.y + 20);
        await page.mouse.down();
        await page.mouse.move(box.x + 100, box.y + 20, { steps: 3 });
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.mouse.up();
        expect(await at(page, 'X')).toEqual([2, 0]);
        await expect(page.locator('.dragged')).toHaveCount(0);
    });
});

test.describe('the journey', () => {
    test('all twelve harbours, a name, and a place in the list', async ({ page }) => {
        test.setTimeout(45_000);
        await open(page);
        await begin(page);
        for (let level = 0; level < 12; level++) {
            await expect(page.locator('#level')).toHaveText(`${level + 1}/12`);
            await sailAll(page, await wayOut(page, level));
            await expect(page.locator('#overlay-title')).toHaveText(level < 11 ? 'Out to sea!' : 'The other side!');
            await page.locator('#btn-next').click();
        }
        // The twelve aims come to 187 moves, at 20 each.
        await expect(page.locator('#overlay-sub')).toContainText('3,740 points from 12 harbours');
        await page.getByLabel('Your name').fill('Andrew');
        await page.getByRole('button', { name: 'Save' }).click();
        const mine = page.locator('#scores tr.mine');
        await expect(mine).toContainText('Andrew');
        await expect(mine).toContainText('3,740');
        await page.reload();
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('Andrew');
    });

    test('closing the page keeps the ships, the moves and the points', async ({ page }) => {
        await open(page, { 'rushhour-run': { level: 1, points: 60, ms: 61000, over: false, board: null } });
        await page.getByRole('button', { name: 'Continue the journey' }).click();
        await sailAll(page, (await wayOut(page, 1)).slice(0, 3));
        const ships = await page.evaluate(() => board.ships);
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        await expect(page.locator('#overlay-sub')).toContainText('harbour 2 of 12, with 60 points');
        await page.getByRole('button', { name: 'Continue the journey' }).click();
        await expect(page.locator('#moves')).toHaveText('3');
        expect(await page.evaluate(() => board.ships)).toEqual(ships);
        await expect(page.locator('#time')).toHaveText(/^1:0/);
        await page.locator('#btn-undo').click();
        await expect(page.locator('#moves')).toHaveText('2');
    });

    test('can be ended early, after asking, and signed', async ({ page }) => {
        await open(page, { 'rushhour-run': { level: 2, points: 150, ms: 5000, over: false, board: null } });
        await page.getByRole('button', { name: 'End the journey' }).click();
        await expect(page.locator('#overlay-title')).toHaveText('End the journey?');
        await page.getByRole('button', { name: 'End the journey' }).click();
        await page.getByLabel('Your name').fill('James');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tr.mine')).toContainText('150');
        await page.getByRole('button', { name: 'Menu' }).click();
        await expect(page.getByRole('button', { name: 'Begin the journey' })).toBeVisible();
    });

    test('a score outside the top five is not asked for a name', async ({ page }) => {
        const five = [900, 800, 700, 600, 500].map((score) => ({ name: 'John', score, ms: 1000 }));
        await open(page, { 'rushhour-scores': five, 'rushhour-run': { level: 1, points: 60, ms: 5000, over: true, board: null } });
        await page.getByRole('button', { name: 'Sign your score' }).click();
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#overlay-sub')).toContainText('Not among the top five');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('the last name is remembered, and is shown as text, never as markup', async ({ page }) => {
        await open(page, { 'rushhour-name': '<b>x</b>', 'rushhour-run': { level: 1, points: 60, ms: 5000, over: true, board: null } });
        await page.getByRole('button', { name: 'Sign your score' }).click();
        await expect(page.getByLabel('Your name')).toHaveValue('<b>x</b>');
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(page.locator('#scores')).toContainText('<b>x</b>');
    });

    test('game keys type in the name field and do nothing else', async ({ page }) => {
        await open(page, { 'rushhour-run': { level: 1, points: 60, ms: 5000, over: true, board: null } });
        await page.getByRole('button', { name: 'Sign your score' }).click();
        await page.getByLabel('Your name').fill('');
        await page.keyboard.type('pur h');
        await expect(page.getByLabel('Your name')).toHaveValue('pur h');
    });

    test('practice never touches a journey in hand', async ({ page }) => {
        const run = { id: 'x', saves: 3, level: 1, points: 60, ms: 5000, over: false, board: null };
        await open(page, { 'rushhour-run': run });
        await practise(page, 0);
        await sailAll(page, await wayOut(page, 0));
        await expect(page.locator('#overlay-title')).toHaveText('Out to sea!');
        await expect(page.locator('#overlay-points')).toBeHidden();
        expect(await page.evaluate(() => loadRun())).toEqual(run);
    });
});

test.describe('two tabs', () => {
    test('a tab left behind cannot roll the journey back', async ({ page, context }) => {
        await open(page);
        await begin(page);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.evaluate(() => onJourney());
        const way = await wayOut(page, 0);
        await sailAll(other, way);
        const ahead = await other.evaluate(() => loadRun());
        expect(ahead.level).toBe(1);
        await sailAll(page, way.slice(0, 1));
        await expect(page.locator('#overlay-title')).toHaveText(TITLE);
        await expect(page.locator('#overlay-sub')).toContainText('another tab');
        expect(await page.evaluate(() => loadRun())).toEqual(ahead);
    });

    test('one journey is signed once, and a newer one is left alone', async ({ page, context }) => {
        const done = { id: 'old', saves: 9, level: 12, points: 3000, ms: 5000, over: true, board: null };
        await open(page, { 'rushhour-run': done });
        const other = await context.newPage();
        await other.goto(GAME_URL);
        for (const tab of [page, other]) await tab.getByRole('button', { name: 'Sign your score' }).click();
        await other.getByRole('button', { name: 'Save' }).click();
        await other.evaluate(() => onJourney());
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(page.locator('#overlay-title')).toHaveText('High scores');
        expect(await page.evaluate(() => [loadScores().length, loadRun().level, loadRun().over])).toEqual([1, 0, false]);
    });
});

test.describe('any browser, any window', () => {
    test('plays with storage blocked, and keeps scores while open', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
        });
        await page.goto(GAME_URL);
        await begin(page);
        await sailAll(page, await wayOut(page, 0));
        await expect(page.locator('#overlay-title')).toHaveText('Out to sea!');
        await page.evaluate(() => addScore('Philip', 50, 1));
        expect(await page.evaluate(() => loadScores())).toHaveLength(1);
        expect(errors).toEqual([]);
    });

    for (const [width, height] of [[320, 568], [667, 375], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
        test(`everything fits ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await practise(page, 11);
            const boxes = await page.evaluate(() => [...document.querySelectorAll('.ship, .square, #board, .tools button, #btn-pause, #status, .stat')].map((e) => {
                const b = e.getBoundingClientRect();
                return { what: e.id || e.className, left: b.left, top: b.top, right: b.right, bottom: b.bottom, size: Math.min(b.width, b.height) };
            }));
            for (const b of boxes) {
                expect(b.left, b.what).toBeGreaterThanOrEqual(0);
                expect(b.top, b.what).toBeGreaterThanOrEqual(0);
                expect(b.right, b.what).toBeLessThanOrEqual(width);
                expect(b.bottom, b.what).toBeLessThanOrEqual(height);
            }
            const squares = boxes.filter((b) => /square/.test(b.what));
            expect(Math.min(...squares.map((b) => b.size))).toBeGreaterThanOrEqual(44);
            // The board and the controls do not lie over one another.
            const overlap = await page.evaluate(() => {
                const a = $('board').getBoundingClientRect();
                return [...document.querySelectorAll('.tools button, #status, .stat, .subhead')].filter((e) => {
                    const b = e.getBoundingClientRect();
                    return b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top;
                }).length;
            });
            expect(overlap).toBe(0);
            // The gate is the gap in the wall at the end of the third row.
            const [gate, end, board] = await Promise.all(['#gate', '.square[data-at="2,5"]', '#board'].map((q) => page.locator(q).boundingBox()));
            expect(gate.y).toBeCloseTo(end.y, 0);
            expect(gate.height).toBeCloseTo(end.height, 0);
            expect(Math.abs(gate.x - (end.x + end.width))).toBeLessThan(2);
            expect(gate.x + gate.width).toBeCloseTo(board.x + board.width, 0);
            // Words on the buttons keep to one line.
            for (const button of await page.locator('.tools button').all()) expect((await button.boundingBox()).height).toBeLessThan(47);
        });
    }

    test('a ship is described to a screen reader', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await setRows(page, ROOMY);
        await expect(ship(page, 'X')).toHaveAttribute('aria-label', "The disciples' ship, row 3, columns 1 to 2. Room: 0 left, 2 right.");
        await expect(ship(page, 'B')).toHaveAttribute('aria-label', 'Ship B, column 5, rows 3 to 4. Room: 2 up, 2 down.');
    });
});
