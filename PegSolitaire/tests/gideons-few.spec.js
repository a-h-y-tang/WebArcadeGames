// Gideon's Few played in the browser with mouse and keyboard.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, wayThrough, hole, jumpAll, setJars } = require('./helpers');

test.describe.configure({ mode: 'parallel' });

const begin = (page) => page.getByRole('button', { name: 'Begin the journey' }).click();
const practise = (page, level) => page.evaluate((n) => startPractice(n), level);
const ALL_OPEN = { 'peg-solitaire-progress': '12' };

test.describe('the menu', () => {
    test('has the title, a verse, and ways to play', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle("Gideon's Few");
        await expect(page.locator('#overlay-title')).toHaveText("Gideon's Few");
        await expect(page.locator('#overlay-verse')).toContainText('Judges 7:2');
        await expect(page.getByRole('button', { name: 'Begin the journey' })).toBeFocused();
        await expect(page.getByRole('button', { name: 'Boards' })).toBeVisible();
    });

    test('high scores open from the menu, even with none yet', async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#overlay-sub')).toContainText('No journeys yet');
        await page.getByRole('button', { name: 'Menu' }).click();
        await expect(page.locator('#overlay-title')).toHaveText("Gideon's Few");
    });

    test('only boards reached can be practised', async ({ page }) => {
        await open(page, { 'peg-solitaire-progress': '3', 'peg-solitaire-bests': { 1: { left: 1, centre: true }, 2: { left: 1, centre: false }, 3: { left: 4, centre: false } } });
        await page.getByRole('button', { name: 'Boards' }).click();
        const boards = page.locator('#level-select button');
        await expect(boards).toHaveCount(12);
        await expect(page.locator('#level-select button:disabled')).toHaveCount(9);
        await expect(boards.nth(0)).toContainText('centre');
        await expect(boards.nth(1)).toContainText('one left');
        await expect(boards.nth(2)).toContainText('4 left');
        await boards.nth(2).click();
        await expect(page.locator('#board-name')).toHaveText('The Oak in Ophrah');
    });
});

test.describe('jumping', () => {
    test('click a jar, then a marked hole', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await hole(page, 1, 3).click();
        await expect(hole(page, 1, 3)).toHaveClass(/picked/);
        await expect(page.locator('.hole.target')).toHaveCount(1);
        await hole(page, 3, 3).click();
        await expect(page.locator('#jars')).toHaveText('31');
        await expect(hole(page, 3, 3)).toHaveClass(/full/);
        await expect(hole(page, 2, 3)).not.toHaveClass(/full/);
        await expect(page.locator('.picked, .target')).toHaveCount(0);
    });

    test('drag a jar into the hole', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await hole(page, 1, 3).dragTo(hole(page, 3, 3));
        await expect(page.locator('#jars')).toHaveText('31');
        await expect(page.locator('.picked')).toHaveCount(0);
    });

    test('a jar dropped somewhere else goes back and stays picked', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await hole(page, 1, 3).dragTo(hole(page, 4, 4));
        await expect(page.locator('#jars')).toHaveText('32');
        await expect(hole(page, 1, 3)).toHaveClass(/full picked/);
        expect(await hole(page, 1, 3).locator('.jar').evaluate((e) => e.style.transform)).toBe('');
    });

    test('a jar that cannot jump says so and keeps the one picked', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await hole(page, 1, 3).click();
        await hole(page, 0, 3).click();
        await expect(page.locator('#status')).toContainText('nowhere to jump');
        await expect(hole(page, 1, 3)).toHaveClass(/picked/);
    });

    test('clicking the picked jar again puts it down', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await hole(page, 1, 3).click();
        await hole(page, 1, 3).click();
        await expect(page.locator('.picked')).toHaveCount(0);
    });

    test('a whole board with the keyboard alone', async ({ page }) => {
        await open(page);
        const way = await wayThrough(page, 0);
        const cells = await page.evaluate(() => HOLES);
        await page.keyboard.press('Enter');     // Begin the journey
        await expect(page.locator('#overlay')).toBeHidden();
        const walk = async ([r, c]) => {
            // Along the middle row or column first: the corners have no holes.
            const now = async () => page.evaluate(() => HOLES[cursor]);
            const go = async (key, n) => { for (let i = 0; i < n; i++) await page.keyboard.press(key); };
            const [r0, c0] = await now();
            await go(r0 > 3 ? 'ArrowUp' : 'ArrowDown', Math.abs(r0 - 3));
            await go(c0 > c ? 'ArrowLeft' : 'ArrowRight', Math.abs(c0 - c));
            await go(r > 3 ? 'ArrowDown' : 'ArrowUp', Math.abs(r - 3));
            expect(await now()).toEqual([r, c]);
        };
        for (const [from, to] of way) {
            await walk(cells[from]);
            await page.keyboard.press('Enter');
            await walk(cells[to]);
            await page.keyboard.press('Space');
        }
        await expect(page.locator('#overlay-title')).toHaveText('One jar left!');
    });

    test('arrows stop at the edge of the cross', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await hole(page, 2, 1).focus();
        await page.keyboard.press('ArrowUp');
        await expect(hole(page, 2, 1)).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(hole(page, 2, 2)).toBeFocused();
    });
});

test.describe('taking back and hints', () => {
    test('the button and the U key take back a jump', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await expect(page.locator('#btn-undo')).toBeDisabled();
        const way = await wayThrough(page, 11);
        await jumpAll(page, way.slice(0, 2));
        await page.locator('#btn-undo').click();
        await expect(page.locator('#jars')).toHaveText('31');
        await page.keyboard.press('u');
        await expect(page.locator('#jars')).toHaveText('32');
        await expect(page.locator('#back')).toHaveText('2');
    });

    test('hints, followed from the start, clear the whole camp', async ({ page }) => {
        test.setTimeout(30_000);
        await open(page);
        await practise(page, 11);
        for (let left = 32; left > 1; left--) {
            await expect(page.locator('#jars')).toHaveText(String(left));
            await page.locator('#btn-hint').click();
            await expect(page.locator('.hinted')).toHaveCount(1);
            await page.locator('.hinted').click();
        }
        await expect(page.locator('#overlay-title')).toHaveText('One jar left!');
        await expect(page.locator('#overlay-sub')).toContainText('centre');
    });

    test('on a lost board a hint says how far to go back, and is free', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await page.evaluate(() => {
            while (allJumps(board).length) { const { from, to } = allJumps(board)[0]; pick(from); pick(to); }
        });
        await expect(page.locator('#status')).toContainText('No jumps left');
        await expect(page.locator('#btn-undo')).toHaveClass(/primary/);
        await page.keyboard.press('h');
        await expect(page.locator('#status')).toContainText(/Take back \d jumps?/);
        expect(await page.evaluate(() => board.hints)).toBe(0);
        const back = Number(/Take back (\d)/.exec(await page.locator('#status').textContent())[1]);
        for (let i = 0; i < back; i++) await page.locator('#btn-undo').click();
        await page.locator('#btn-hint').click();
        await expect(page.locator('.hinted')).toHaveCount(1);
        expect(await page.evaluate(() => board.hints)).toBe(1);
    });

    test('a hint marks one hole only, and Enter then makes the jump', async ({ page }) => {
        await open(page);
        await practise(page, 7);    // the first jar to move here could go two ways
        await page.keyboard.press('h');
        await expect(page.locator('.hinted')).toHaveCount(1);
        await expect(page.locator('.target')).toHaveCount(1);
        await expect(page.locator('.hinted')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('#jars')).toHaveText('19');
    });

    test('messages keep to one line on a narrow phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await open(page);
        await practise(page, 0);
        const said = await page.evaluate(() => {
            const heights = [];
            const note = () => heights.push([$('status').textContent, $('status').offsetHeight]);
            pick(holeAt(1, 3)); note();                     // nowhere to go
            pick(holeAt(2, 2)); note();                     // picked
            pick(holeAt(0, 2)); note();                     // out of reach
            hintFound({ back: 12, way: [] }); note();
            hintFound({ back: 0, way: null }); note();
            hintFound({ back: 3, way: null }); note();
            while (allJumps(board).length) { const { from, to } = allJumps(board)[0]; jump(from, to); }
            note();
            return heights;
        });
        for (const [text, height] of said) expect(height, text).toBe(24);
    });

    test('hints still work on the next board after one finished with hints', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await begin(page);
        for (let left = 6; left > 1; left--) {
            await expect(page.locator('#jars')).toHaveText(String(left));
            await page.locator('#btn-hint').click();
            await page.locator('.hinted').click();
        }
        await page.getByRole('button', { name: 'Next board' }).click();
        await page.locator('#btn-hint').click();
        await page.locator('.hinted').click();
        await expect(page.locator('#jars')).toHaveText('8');
        expect(errors).toEqual([]);
    });

    test('hints from a board left part-way are not used on another', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await page.locator('#btn-hint').click();
        await page.locator('.hinted').click();
        await practise(page, 3);
        await page.locator('#btn-hint').click();
        await page.locator('.hinted').click();
        await expect(page.locator('#jars')).toHaveText('13');
    });

    test('a hint paid for is still free after leaving and coming back', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.locator('#btn-hint').click();
        await expect(page.locator('.hinted')).toHaveCount(1);
        await page.reload();
        await page.getByRole('button', { name: 'Continue the journey' }).click();
        await page.locator('#btn-hint').click();
        await expect(page.locator('.hinted')).toHaveCount(1);
        await expect(page.locator('#hints')).toHaveText('1');
        await page.locator('.hinted').click();
        await page.locator('#btn-hint').click();
        await expect(page.locator('#hints')).toHaveText('2');
    });

    test('pausing a search on a stuck board keeps the right message', async ({ page }) => {
        await open(page);
        await practise(page, 0);
        await page.evaluate(() => {
            while (allJumps(board).length) { const { from, to } = allJumps(board)[0]; jump(from, to); }
            askHint();
            pause();
            resume();
        });
        await expect(page.locator('#status')).toHaveText('No jumps left. Take some back.');
    });

    test('asking twice for the same hint is counted once', async ({ page }) => {
        await open(page);
        await practise(page, 2);
        await page.locator('#btn-hint').click();
        await expect(page.locator('.hinted')).toHaveCount(1);
        await page.locator('#btn-hint').click();
        await expect(page.locator('.hinted')).toHaveCount(1);
        expect(await page.evaluate(() => board.hints)).toBe(1);
    });

    test('a hint still being looked for is dropped when the board changes', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await page.evaluate(() => { askHint(); pick(holeAt(1, 3)); pick(CENTRE); });
        await page.waitForTimeout(400);
        await expect(page.locator('.hinted')).toHaveCount(0);
        await expect(page.locator('#btn-hint')).toBeEnabled();
        expect(await page.evaluate(() => board.hints)).toBe(0);
    });
});

test.describe('finishing a board', () => {
    test('one jar off the centre clears the board without the bonus', async ({ page }) => {
        await open(page);
        await begin(page);
        await setJars(page, [[2, 3], [1, 3]]);
        await hole(page, 2, 3).click();
        await hole(page, 0, 3).click();
        await expect(page.locator('#overlay-title')).toHaveText('One jar left!');
        await expect(page.locator('#overlay-points')).toContainText('+100 points');
    });

    test('stranded jars do not end the board, and the fewest left is remembered', async ({ page }) => {
        await open(page, ALL_OPEN);
        await practise(page, 11);
        await setJars(page, [[0, 2], [6, 4], [3, 2], [3, 3]]);
        await hole(page, 3, 3).click();
        await hole(page, 3, 1).click();
        await expect(page.locator('#status')).toContainText('No jumps left');
        await expect(page.locator('#overlay')).toBeHidden();
        await page.reload();
        await page.getByRole('button', { name: 'Boards' }).click();
        await expect(page.locator('#level-select button').nth(11)).toContainText('3 left');
    });

    test('a worse result does not replace a better one', async ({ page }) => {
        await open(page, { ...ALL_OPEN, 'peg-solitaire-bests': { 12: { left: 2, centre: false } } });
        await practise(page, 11);
        await setJars(page, [[0, 2], [6, 4], [3, 2], [3, 3]]);
        await hole(page, 3, 3).click();
        await hole(page, 3, 1).click();
        expect(await page.evaluate(() => loadBests()[12].left)).toBe(2);
    });

    test('practice offers the next board, and none after the last', async ({ page }) => {
        await open(page);
        const first = await wayThrough(page, 0);
        await practise(page, 0);
        await jumpAll(page, first);
        await page.getByRole('button', { name: 'Next board' }).click();
        await expect(page.locator('#level')).toHaveText('2/12');
        const last = await wayThrough(page, 11);
        await practise(page, 11);
        await jumpAll(page, last);
        await expect(page.locator('#overlay-title')).toHaveText('One jar left!');
        await expect(page.getByRole('button', { name: 'Next board' })).toBeHidden();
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
    });

    test('Start again puts the jars back and counts what was undone', async ({ page }) => {
        await open(page);
        await begin(page);
        await jumpAll(page, (await wayThrough(page, 0)).slice(0, 3));
        await page.locator('#btn-pause').click();
        await page.getByRole('button', { name: 'Start again' }).click();
        await expect(page.locator('#jars')).toHaveText('6');
        await expect(page.locator('#back')).toHaveText('3');
    });

    test('hiding the page pauses the game', async ({ page }) => {
        await open(page);
        await practise(page, 1);
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
    });
});

test.describe('the journey', () => {
    test('all twelve boards, a name, and a place in the list', async ({ page }) => {
        test.setTimeout(40_000);
        await open(page);
        await begin(page);
        for (let level = 0; level < 12; level++) {
            await expect(page.locator('#level')).toHaveText(`${level + 1}/12`);
            await jumpAll(page, await wayThrough(page, level));
            await expect(page.locator('#overlay-title')).toHaveText(level < 11 ? 'One jar left!' : 'The few are chosen!');
            await page.locator('#btn-next').click();
        }
        // 191 jars sent home at 20 each, and twelve centres at 100.
        await expect(page.locator('#overlay-sub')).toContainText('5,020 points from 12 boards');
        await page.getByLabel('Your name').fill('Phurah');
        await page.getByRole('button', { name: 'Save' }).click();
        const mine = page.locator('#scores tr.mine');
        await expect(mine).toContainText('Phurah');
        await expect(mine).toContainText('5,020');
        await page.reload();
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('Phurah');
    });

    test('closing the page keeps the board, the jumps and the points', async ({ page }) => {
        await open(page, { 'peg-solitaire-run': { level: 1, points: 200, ms: 61000, over: false, board: null } });
        await page.getByRole('button', { name: 'Continue the journey' }).click();
        await jumpAll(page, (await wayThrough(page, 1)).slice(0, 3));
        await page.locator('#btn-undo').click();
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        await expect(page.locator('#overlay-sub')).toContainText('board 2 of 12, with 200 points');
        await page.getByRole('button', { name: 'Continue the journey' }).click();
        await expect(page.locator('#jars')).toHaveText('7');
        await expect(page.locator('#back')).toHaveText('1');
        await expect(page.locator('#time')).toHaveText(/^1:0/);
        await page.locator('#btn-undo').click();
        await expect(page.locator('#jars')).toHaveText('8');
    });

    test('can be ended early, after asking, and signed', async ({ page }) => {
        await open(page, { 'peg-solitaire-run': { level: 2, points: 300, ms: 5000, over: false, board: null } });
        await page.getByRole('button', { name: 'End the journey' }).click();
        await expect(page.locator('#overlay-title')).toHaveText('End the journey?');
        await page.getByRole('button', { name: 'End the journey' }).click();
        await page.getByLabel('Your name').fill('Joash');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tr.mine')).toContainText('300');
        await page.getByRole('button', { name: 'Menu' }).click();
        await expect(page.getByRole('button', { name: 'Begin the journey' })).toBeVisible();
    });

    test('a score outside the top five is not asked for a name', async ({ page }) => {
        const five = [900, 800, 700, 600, 500].map((score) => ({ name: 'Purah', score, ms: 1000 }));
        await open(page, { 'peg-solitaire-scores': five, 'peg-solitaire-run': { level: 1, points: 200, ms: 5000, over: true, board: null } });
        await page.getByRole('button', { name: 'Sign your score' }).click();
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#overlay-sub')).toContainText('Not among the top five');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('a finished journey waits to be signed, and its name is remembered', async ({ page }) => {
        await open(page, { 'peg-solitaire-name': 'Asher', 'peg-solitaire-run': { level: 1, points: 200, ms: 5000, over: true, board: null } });
        await page.getByRole('button', { name: 'Sign your score' }).click();
        await expect(page.getByLabel('Your name')).toHaveValue('Asher');
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page, { 'peg-solitaire-scores': [{ name: '<b>x</b>', score: 5, ms: 1 }] });
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#scores')).toContainText('<b>x</b>');
    });

    test('a held key still types in the name', async ({ page }) => {
        await open(page, { 'peg-solitaire-run': { level: 1, points: 200, ms: 5000, over: true, board: null } });
        await page.getByRole('button', { name: 'Sign your score' }).click();
        await page.getByLabel('Your name').fill('a');
        for (let i = 0; i < 3; i++) await page.keyboard.down('Space');
        await page.keyboard.up('Space');
        await expect(page.getByLabel('Your name')).toHaveValue('a   ');
    });

    test('practice never touches a journey in hand', async ({ page }) => {
        const run = { id: 'x', saves: 3, level: 1, points: 200, ms: 5000, over: false, board: null };
        await open(page, { 'peg-solitaire-run': run });
        await practise(page, 0);
        await jumpAll(page, await wayThrough(page, 0));
        await expect(page.locator('#overlay-title')).toHaveText('One jar left!');
        await expect(page.locator('#overlay-points')).toBeHidden();
        expect(await page.evaluate(() => loadRun())).toEqual(run);
    });
});

test.describe('two tabs', () => {
    /** Two tabs, both on the same journey at board 1. */
    async function openTwo(page, context) {
        await open(page);
        await begin(page);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.evaluate(() => onJourney());
        return other;
    }

    test('a tab left behind cannot roll the journey back', async ({ page, context }) => {
        const other = await openTwo(page, context);
        const way = await wayThrough(page, 0);
        await jumpAll(other, way);
        const ahead = await other.evaluate(() => loadRun());
        expect(ahead.level).toBe(1);
        await jumpAll(page, way.slice(0, 1));
        await expect(page.locator('#overlay-title')).toHaveText("Gideon's Few");
        await expect(page.locator('#overlay-sub')).toContainText('another tab');
        expect(await page.evaluate(() => loadRun())).toEqual(ahead);
        await page.getByRole('button', { name: 'Continue the journey' }).click();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('best results and open boards from both tabs are kept', async ({ page, context }) => {
        await open(page);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        for (const level of [0, 1]) {
            await practise(other, level);
            await jumpAll(other, await wayThrough(other, level));
        }
        await practise(page, 0);
        await jumpAll(page, await wayThrough(page, 0));
        expect(await page.evaluate(() => { const b = loadBests(); return [Object.keys(b), loadProgress(b)]; })).toEqual([['1', '2'], 3]);
    });

    test('one journey is signed once, and a newer one is left alone', async ({ page, context }) => {
        const done = { id: 'old', saves: 9, level: 12, points: 4000, ms: 5000, over: true, board: null };
        await open(page, { 'peg-solitaire-run': done });
        const other = await context.newPage();
        await other.goto(GAME_URL);
        for (const tab of [page, other]) await tab.getByRole('button', { name: 'Sign your score' }).click();
        await other.getByRole('button', { name: 'Save' }).click();
        await other.evaluate(() => onJourney());
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(page.locator('#overlay-title')).toHaveText('High scores');
        expect(await page.evaluate(() => [loadScores().length, loadRun().level, loadRun().over])).toEqual([1, 0, false]);
    });

    test('a finished journey left on screen does not delete a new one', async ({ page, context }) => {
        const five = Array.from({ length: 5 }, () => ({ name: 'Purah', score: 5020, ms: 1000 }));
        await open(page, { 'peg-solitaire-scores': five, 'peg-solitaire-run': { id: 'old', saves: 9, level: 11, points: 100, ms: 5000, over: false, board: null } });
        await page.getByRole('button', { name: 'Continue the journey' }).click();
        await jumpAll(page, await wayThrough(page, 11));
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.evaluate(() => { onJourney(); onJourney(); });      // put away, then begin
        await page.locator('#btn-next').click();
        await expect(page.locator('#overlay-sub')).toContainText('Not among the top five');
        expect(await page.evaluate(() => loadRun())).toMatchObject({ level: 0, over: false });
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
        await jumpAll(page, await wayThrough(page, 0));
        await expect(page.locator('#overlay-title')).toHaveText('One jar left!');
        await page.evaluate(() => addScore('Joash', 50, 1));
        expect(await page.evaluate(() => loadScores())).toHaveLength(1);
        expect(errors).toEqual([]);
    });

    for (const [width, height] of [[320, 568], [667, 375], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
        test(`everything fits ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await practise(page, 11);
            const boxes = await page.evaluate(() => [...document.querySelectorAll('.hole, #btn-undo, #btn-hint, #btn-pause, #status')].map((e) => {
                const b = e.getBoundingClientRect();
                return { what: e.id || e.dataset.at, left: b.left, top: b.top, right: b.right, bottom: b.bottom, size: Math.min(b.width, b.height) };
            }));
            for (const b of boxes) {
                expect(b.left, b.what).toBeGreaterThanOrEqual(0);
                expect(b.top, b.what).toBeGreaterThanOrEqual(0);
                expect(b.right, b.what).toBeLessThanOrEqual(width);
                expect(b.bottom, b.what).toBeLessThanOrEqual(height);
            }
            const holes = boxes.filter((b) => /,/.test(b.what));
            expect(Math.min(...holes.map((b) => b.size))).toBeGreaterThanOrEqual(38);
        });
    }

    test('a hole is described to a screen reader', async ({ page }) => {
        await open(page);
        await practise(page, 11);
        await expect(hole(page, 1, 3)).toHaveAttribute('aria-label', 'Row 2, column 4, jar');
        await expect(hole(page, 3, 3)).toHaveAttribute('aria-label', 'Row 4, column 4, empty');
        await hole(page, 1, 3).click();
        await expect(hole(page, 3, 3)).toHaveAttribute('aria-label', 'Row 4, column 4, empty, can jump here');
    });
});
