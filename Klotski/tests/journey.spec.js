// The whole journey: stall to stall, the saves, the menu and the top five.
const { test, expect } = require('@playwright/test');
const { CARD, open, start, rowsOf, finishStall } = require('./helpers');

const get = (page, name) => page.evaluate(name);
const saved = (page, key) => page.evaluate((k) => localStorage.getItem(`klotski-${k}`), key);
const SCORES = 'klotski-scores';
const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `P${i + 1}`, score, stall: 3 }));

/** Ends a journey with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { startJourney(3); score = n; endJourney(); }, points);
    await page.waitForTimeout(CARD);
}

test.describe('From stall to stall', () => {
    test('finishing a stall leads to the next and opens it on the menu', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
        await start(page, 1);
        await finishStall(page);
        await page.waitForTimeout(CARD);
        await page.keyboard.press('Space');
        expect(await get(page, 'level')).toBe(2);
        expect(await get(page, 'score')).toBe(100);
        expect(await saved(page, 'reached')).toBe('2');
        await page.reload();
        await expect(page.locator('#picker')).toBeVisible();
    });

    test('the twelfth stall ends the journey', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await finishStall(page);
        expect(await get(page, 'state')).toBe('over');
        await expect(page.locator('#overlay-title')).toHaveText('The journey is done');
        await expect(page.locator('#name-form')).toBeVisible();
        await page.waitForTimeout(CARD);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        expect(await saved(page, 'journey')).toBeNull();
        await page.reload();
        expect(JSON.parse(await saved(page, 'scores'))).toHaveLength(1);
    });

    test('a score is safe from the moment the journey ends, before its card comes up', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await finishStall(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Start');
        const [first, ...rest] = JSON.parse(await saved(page, 'scores'));
        expect([first.name, first.stall, rest.length]).toEqual(['Friend', 12, 0]);
        await expect(page.locator('#best')).toHaveText(String(first.score));
        expect(await saved(page, 'journey')).toBeNull();
    });

    test('a stall opened in another tab stays open', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await page.evaluate(() => localStorage.setItem('klotski-reached', '7'));
        await finishStall(page);
        expect(await saved(page, 'reached')).toBe('7');
    });

    test('the arrowsOf on the menu choose among the stalls reached', async ({ page }) => {
        await open(page, { 'klotski-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. Rebekah’s Well');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toHaveText('3. Rebekah’s Well');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Space');
        expect(await get(page, 'level')).toBe(2);
    });
});

test.describe('A journey left halfway', () => {
    test('is still there after a reload, piece for piece', async ({ page }) => {
        await open(page);
        await start(page, 6, ['.OO.', '.OO.', '....', 'a...', '..bb']);
        await page.evaluate(() => { score = 250; });
        await page.evaluate(() => { askHint(); slidePiece('a', 'up'); });
        const before = await rowsOf(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await rowsOf(page)).toEqual(before);
        expect(await page.evaluate(() => [level, score, moves])).toEqual([6, 250, 4]);
    });

    test('goes on with the next stall if one was just finished', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await finishStall(page);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [level, score, state])).toEqual([2, 100, 'playing']);
    });

    test('can be left for the menu and taken up again', async ({ page }) => {
        await open(page);
        await start(page, 6);
        const before = await rowsOf(page);
        await page.locator('#btn-pause').click();
        await page.waitForTimeout(CARD);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Led to Water');
        // The second tap of a double tap lands on whatever button has come up there.
        await page.evaluate(() => { for (const id of ['btn-new', 'btn-scores', 'btn-start']) byId(id).click(); });
        expect(await get(page, 'state')).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('Led to Water');
        await page.waitForTimeout(CARD);
        await page.locator('#btn-start').click();
        expect(await rowsOf(page)).toEqual(before);
    });

    test('is not lost from the scores when a new one starts', async ({ page }) => {
        await open(page, {
            'klotski-journey': { stall: 4, score: 555 },
            'klotski-reached': '4',
            'klotski-name': 'Ruth',
        });
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => [level, score, state])).toEqual([4, 0, 'playing']);
        expect(JSON.parse(await saved(page, 'scores'))).toEqual([{ name: 'Ruth', score: 555, stall: 4 }]);
    });

    test('is entered once, though the menu is open in two tabs', async ({ page }) => {
        await open(page, { 'klotski-journey': { stall: 5, score: 900 }, 'klotski-reached': '5' });
        const other = await page.context().newPage();
        await other.goto(page.url());
        await other.locator('#btn-new').click();
        await page.locator('#btn-new').click();
        expect(JSON.parse(await saved(page, 'scores'))).toHaveLength(1);
    });

    const plan = 'aOObcOOdc..deggf#..#'; // stall 6
    const base = { stall: 6, score: 100, moves: 3 };
    for (const [what, value] of [
        ['cut short', '{"stall":6,"sc'],
        ['for a stall that is not there', { ...base, stall: 40 }],
        ['with an impossible score', { ...base, score: 1e9 }],
    ]) {
        test(`a save ${what} is ignored`, async ({ page }) => {
            await open(page, { 'klotski-journey': value });
            await expect(page.locator('#btn-start')).toHaveText('Start');
        });
    }
    for (const [what, value] of [
        ['with a piece missing', { ...base, board: plan.replace('e', '.') }],
        ['with a piece in two halves', { ...base, board: 'aOObcOOd..cdeggf#c.#' }],
        ['with a post moved', { ...base, board: 'aOObcOOdc..deggf.##.' }],
        ['that is not text', { ...base, board: [1, 2] }],
        ['already finished', { ...base, board: 'a..bc..dcggdeOOf#OO#' }],
        ['with no count of moves', { ...base, moves: 'x', board: plan }],
    ]) {
        test(`a board ${what} is set out afresh`, async ({ page }) => {
            await open(page, { 'klotski-journey': value });
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [state, level, score, moves, board])).toEqual(['playing', 6, 100, 0, plan]);
        });
    }
});

test.describe('The top five', () => {
    test('a high score asks for a name, and is on the list from the menu', async ({ page }) => {
        await open(page);
        await finish(page, 640);
        await page.locator('#name-input').fill('  Ruth   of Moab the gleaner ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine td')).toHaveText(['1', 'Ruth of Moab', '640', '3']);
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

    test('a lower score is not asked for a name', async ({ page }) => {
        await open(page, { [SCORES]: five });
        await finish(page, 500);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('a score left unsigned is kept under the last name', async ({ page }) => {
        await open(page, { 'klotski-name': 'Naomi' });
        await finish(page, 300);
        await page.locator('#btn-home').click();
        expect(JSON.parse(await saved(page, 'scores'))[0]).toEqual({ name: 'Naomi', score: 300, stall: 3 });
    });

    test('closing the page on the name box keeps the score too', async ({ page }) => {
        await open(page);
        await finish(page, 300);
        await page.reload();
        expect(JSON.parse(await saved(page, 'scores'))[0].score).toBe(300);
    });

    test('typing a name does not move pieces or press buttons', async ({ page }) => {
        await open(page);
        await finish(page, 300);
        await page.locator('#name-input').pressSequentially('nap whg');
        await expect(page.locator('#name-input')).toHaveValue('nap whg');
        expect(await get(page, 'state')).toBe('over');
    });

    test('keys left over from play stay out of the name', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startJourney(3); score = 300; endJourney(); });
        await page.keyboard.type('dd');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.waitForTimeout(CARD);
        await page.keyboard.type('Dan');
        await expect(page.locator('#name-input')).toHaveValue('Dan');
    });

    test('names are text, never markup', async ({ page }) => {
        await open(page, { [SCORES]: [{ name: '<img src=x>', score: 5, stall: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores img')).toHaveCount(0);
        await expect(page.locator('#scores tbody')).toContainText('<img src=x>');
    });

    test('damaged scores are dropped and the rest kept', async ({ page }) => {
        await open(page, { [SCORES]: [null, { name: 4 }, { name: 'A', score: -1, stall: 1 }, { name: 'B', score: 5, stall: 99 }, { name: 'Ok', score: 7, stall: 2 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });

    test('the game plays on when the browsOfer blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await finish(page, 640);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody')).toContainText('Ruth');
    });

    test('the record of the old game is left alone', async ({ page }) => {
        await open(page, { 'klotski-best': '88' });
        await expect(page.locator('#best')).toHaveText('0');
        expect(await saved(page, 'best')).toBe('88');
    });
});

test.describe('Fitting the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [500, 400], [1000, 380], [240, 400]]) {
        test(`every stall fits ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            for (const n of [1, 12]) {
                await start(page, n);
                await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
                const box = await page.locator('#game').boundingBox();
                expect(box.x, `stall ${n}`).toBeGreaterThanOrEqual(0);
                expect(box.y, `stall ${n}`).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width, `stall ${n}`).toBeLessThanOrEqual(width);
                expect(box.y + box.height, `stall ${n}`).toBeLessThanOrEqual(height);
                const board = await page.locator('#canvas').boundingBox();
                expect(Math.max(board.width / width, board.height / height), `stall ${n}`).toBeGreaterThan(0.4);
            }
        });
    }
});
