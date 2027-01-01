// The boards themselves, and everything the browser remembers.
const { test, expect } = require('@playwright/test');
const { open, start, solve, countAnswers } = require('./helpers');

test.describe('the twelve places', () => {
    test('each is square, fully watered and gives every colour two springs', async ({ page }) => {
        await open(page);
        const places = await page.evaluate(() => PLACES.map((p) => ({ ...p, ...readPlace(p) })));
        expect(places).toHaveLength(12);
        expect(new Set(places.map((p) => p.name)).size).toBe(12);
        for (const { name, verse, ref, rows, size, streams } of places) {
            const grid = rows.split(' ');
            expect(verse && ref, name).toBeTruthy();
            expect(grid.every((line) => line.length === size), name).toBe(true);
            const squares = Object.values(streams).flat();
            expect(squares.length, name).toBe(size * size);
            expect(new Set(squares.map(String)).size, name).toBe(size * size);
            for (const [color, s] of Object.entries(streams)) {
                expect(grid[s[0][0]][s[0][1]], name).toBe(color);
                expect(grid[s.at(-1)[0]][s.at(-1)[1]], name).toBe(color);
                expect(s.length, `${name} ${color}`).toBeGreaterThanOrEqual(3);
            }
        }
    });

    test('each has exactly one answer', async ({ page }) => {
        await open(page);
        const boards = await page.evaluate(() => PLACES.map((p) => [p.name, p.rows]));
        for (const [name, rows] of boards) expect(countAnswers(rows.split(' ')), name).toBe(1);
        // And the counter can tell: the game's first board, before this version, had three.
        expect(countAnswers(['RG..G', '.Y..B', '.P...', '.P.Y.', '.RB..'])).toBe(3);
    });

    test('each can be cleared through the rules of the game', async ({ page }) => {
        await open(page);
        for (let n = 1; n <= 12; n++) {
            await start(page, n);
            await solve(page);
            expect(await page.evaluate(() => [state, pipePercent()])).toEqual([n < 12 ? 'cleared' : 'over', 100]);
        }
    });

    test('they never get smaller', async ({ page }) => {
        await open(page);
        const sizes = await page.evaluate(() => PLACES.map((p) => readPlace(p).size));
        expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    });
});

test.describe('high scores', () => {
    const five = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, place: 2 }));
    const finish = (page, points) => page.evaluate((n) => { startJourney(1); score = n; endJourney(); }, points);

    test('the menu opens the list, and says so when it is empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Streams in the Desert');
    });

    test('a top five score is signed, kept in order, and still there after a reload', async ({ page }) => {
        await open(page, { 'flow-scores': five });
        await finish(page, 350);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        await expect(page.locator('#name-form')).toBeHidden();
        await page.reload();
        await page.locator('#btn-scores').click();
        const rows = await page.locator('#scores tbody tr').allInnerTexts();
        expect(rows.map((r) => r.split(/\s+/)[1])).toEqual(['P0', 'P1', 'Ruth', 'P2', 'P3']);
    });

    test('a score below the five asks for no name', async ({ page }) => {
        await open(page, { 'flow-scores': five });
        await finish(page, 100); // an equal score does not push out the older one
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('the last name is offered again, and signs a score nobody signed', async ({ page }) => {
        await open(page, { 'flow-name': 'Boaz' });
        await finish(page, 350);
        await expect(page.locator('#name-input')).toHaveValue('Boaz');
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Boaz', score: 350, place: 1 }]);
    });

    test('a last stroke still in hand when the player leaves is not lost', async ({ page }) => {
        await open(page, { 'flow-name': 'Boaz' });
        await start(page, 12);
        await solve(page, 'R');
        const left = await page.evaluate(() => {
            const [first, ...rest] = answers.R;
            startPath(...first);
            rest.forEach((cell) => extendPath(...cell));
            goHome();
            return [screen, state, loadScores().map((s) => s.name)];
        });
        expect(left).toEqual(['menu', 'menu', ['Boaz']]);
    });

    test('drawing does not read the saved scores again at every square', async ({ page }) => {
        await open(page);
        await start(page);
        expect(await page.evaluate(() => {
            let reads = 0;
            const { get } = store;
            store.get = (key) => { reads++; return get(key); };
            startPath(0, 4);
            for (const c of [3, 2, 1]) extendPath(0, c);
            return reads;
        })).toBe(0);
    });

    test('names are shortened, and shown as text rather than as a page', async ({ page }) => {
        await open(page);
        await finish(page, 350);
        await page.evaluate(() => { document.getElementById('name-input').value = '<b>Methuselah the old</b>'; });
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>Methusela');
        await expect(page.locator('#scores b')).toHaveCount(0);
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        for (const bad of ['{', 'null', '-7', '[null,{"name":1},{"name":"A","score":-5,"place":1},{"name":"B","score":9,"place":99}]']) {
            await open(page, { 'flow-scores': bad, 'flow-journey': bad, 'flow-reached': bad, 'flow-best-1': bad });
            expect(await page.evaluate(() => [loadScores().length, reached, state])).toEqual([0, 1, 'menu']);
        }
        expect(errors).toEqual([]);
    });

    test('the game plays when the browser refuses storage', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await finish(page, 350);
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('a journey is kept', () => {
    test('streams, strokes, hints and score come back after a reload', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await solve(page);
        await page.locator('#btn-start').click();
        await page.evaluate(() => { giveHint(); });
        await solve(page, COLORS_LEFT);
        const look = () => page.evaluate(() => ({ place, score, moves, paths, hinted: [...hinted] }));
        const before = await look();
        expect(before.place).toBe(2);
        expect(before.moves).toBeGreaterThan(0);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await look()).toEqual(before);
    });

    test('a place just cleared is not paid for twice', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await solve(page);
        const paid = await page.evaluate(() => score);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [place, score, moves])).toEqual([2, paid, 0]);
    });

    test('an impossible save is not believed', async ({ page }) => {
        for (const save of [
            { place: 2, score: 999999, moves: 0, hinted: '', paths: {} },
            { place: 13, score: 0, moves: 0, hinted: '', paths: {} },
        ]) {
            await open(page, { 'flow-journey': save });
            await expect(page.locator('#btn-start')).toHaveText('Start Journey');
        }
        // Streams that break the rules are left out; the rest of the journey stands.
        await open(page, { 'flow-journey': { place: 1, score: 0, moves: 3, hinted: 'Z', paths: { R: [[0, 4], [3, 3]], G: [[9, 9]], Q: 4 } } });
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, filledCount(), moves])).toEqual(['playing', 0, 3]);
    });

    test('starting again keeps the score of the journey left behind', async ({ page }) => {
        await open(page, { 'flow-name': 'Naomi' });
        await start(page, 1);
        await solve(page);
        const paid = await page.evaluate(() => score);
        await page.locator('#btn-home').click();
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => [place, score])).toEqual([1, 0]);
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Naomi', score: paid, place: 2 }]);
    });

    test('a journey can be ended early and signed', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await expect(page.locator('#btn-end')).toBeHidden();
        await solve(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-form button').click();
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Start Journey');
    });
});

test.describe('places reached', () => {
    test('clearing a place opens the next one on the menu', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
        await start(page, 1);
        await solve(page);
        await page.locator('#btn-home').click();
        await expect(page.locator('#picker')).toBeVisible();
        await page.locator('#btn-next').click();
        await expect(page.locator('#pick-name')).toContainText('2. Rehoboth');
        await page.locator('#btn-next').click({ force: true }); // there is no further to go
        await expect(page.locator('#pick-name')).toContainText('2. Rehoboth');
        await page.locator('#btn-new').click();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('bests saved by the older game still count', async ({ page }) => {
        await open(page, { 'flow-best-1': '6', 'flow-best-2': '5' });
        expect(await page.evaluate(() => reached)).toBe(3);
        await expect(page.locator('#pick-best')).toHaveText('fewest strokes 6');
    });
});

// Every colour but the first two, for a board left half done.
const COLORS_LEFT = 'BYPCOKT';
