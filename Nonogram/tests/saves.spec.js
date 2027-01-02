// What the browser remembers: pictures found, the journey in hand and the top five.
const { test, expect } = require('@playwright/test');
const { open, start, solve, board } = require('./helpers');

const SCORES = [900, 700, 500, 300, 100].map((score, i) => ({ name: `Friend ${i + 1}`, score, found: 5 - i }));
const rows = (page) => page.locator('#scores tbody tr');
const finish = (page, points) => page.evaluate((p) => { startJourney(1); paid[0] = p; endJourney(); }, points);

test.describe('the top five', () => {
    test('is opened from the menu, and says when it is empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Nonogram');
    });

    test('takes a name for a score that makes it, and remembers the name', async ({ page }) => {
        await open(page, { 'nonogram.scores': SCORES });
        await finish(page, 600);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth of Moab and more');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).nth(2)).toHaveText('3Ruth of Moab6001');
        await expect(rows(page).nth(2)).toHaveClass('mine');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).nth(2)).toContainText('Ruth of Moab');
        await finish(page, 650);
        await expect(page.locator('#name-input')).toHaveValue('Ruth of Moab');
    });

    test('a score below the five, equal to the last, or of nothing asks for no name', async ({ page }) => {
        await open(page, { 'nonogram.scores': SCORES });
        for (const points of [50, 100, 0]) {
            await finish(page, points);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(rows(page)).toHaveCount(5);
        }
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page);
        await finish(page, 50);
        await page.locator('#name-input').fill('<b>x</b>');
        await page.locator('#name-form button').click();
        await expect(rows(page).first()).toContainText('<b>x</b>');
    });

    test('a score nobody signs is kept', async ({ page }) => {
        await open(page);
        await finish(page, 50);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 50, found: 1 }]);
        await finish(page, 40);
        await page.reload();
        expect(await page.evaluate(() => loadScores().length)).toBe(2);
    });

    test('a journey can be ended early from the menu', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-end')).toBeHidden();
        await page.keyboard.press('Enter');
        await solve(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#overlay-title')).toHaveText('Journey’s end');
        await expect(page.locator('#overlay-score')).toHaveText('120 points');
        await expect(page.locator('#name-form')).toBeVisible();
    });
});

test.describe('the picker', () => {
    test('every picture is open, and its name is kept back until it is found', async ({ page }) => {
        await open(page);
        await expect(page.locator('#pick-name')).toHaveText('Picture 1');
        await expect(page.locator('#pick-note')).toHaveText('5×5, not yet found');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText('Picture 18');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('18/18');
    });

    test('shows a found picture with its name and best', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toHaveText('Picture 2');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText('1. Lamp');
        await expect(page.locator('#pick-note')).toHaveText('5×5, best 120');
        await expect(page.locator('#solved')).toHaveText('1/18');
    });

    test('goes to another picture in the middle of a journey', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => toggleFill(2));
        await page.keyboard.press('Escape');
        await page.locator('#btn-next').click();
        await expect(page.locator('#btn-start')).toHaveText('Go to picture 2');
        await page.locator('#btn-start').click();
        await page.keyboard.press('Escape');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-note')).toHaveText('5×5, begun');
        await page.locator('#btn-start').click();
        expect(await board(page)).toContain('#');
    });

    test('pictures found before this version are still found', async ({ page }) => {
        await open(page, { 'nonogram.solved': ['Lamp', 'The Ark', 'Nonsense'] });
        await expect(page.locator('#solved')).toHaveText('2/18');
        await expect(page.locator('#pick-name')).toHaveText('1. Lamp');
        await expect(page.locator('#pick-note')).toHaveText('5×5, found');
    });
});

test.describe('the journey', () => {
    test('comes back after a reload, every board of it', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.evaluate(() => { goToPicture(4); toggleFill(0); toggleCross(1); giveHint(); giveHint(); goToPicture(6); toggleFill(3); });
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [picture, score(), cells[3], slips])).toEqual([6, 120, 1, 1]);
        expect(await page.evaluate(() => { goToPicture(4); return [slips, hints, given.size > 0, cells[1]]; })).toEqual([1, 2, true, 2]);
    });

    test('left on the card between pictures goes on to the next', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.reload();
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [picture, score(), state])).toEqual([2, 120, 'playing']);
    });

    test('a broken or boastful save does no harm', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const saves = ['{', '7', 'null', '{"picture":99}', '{"picture":1,"paid":"x","boards":[]}',
            `{"picture":1,"boards":{"1":{"cells":"${[...'..#...#.#...#...###.#####'].map((c) => (c === '#' ? 1 : 0)).join('')}"}}}`,
            '{"picture":1,"paid":[999999,-4,"8"],"boards":{"1":{"cells":"zz"},"2":null,"3":{"cells":7,"given":[900,"a"],"slips":-1,"hints":1.5}}}'];
        for (const saved of saves) {
            await open(page, { 'nonogram.journey': saved, 'nonogram.scores': '[{"name":3},null]', 'nonogram.bests': '{}', 'nonogram.solved': '5' });
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => { goToPicture(3); goToPicture(1); return [state, score(), cells.length, slips, hints]; }), saved).toEqual(['playing', 0, 25, 0, 0]);
        }
        expect(errors).toEqual([]);
    });

    test('can be played with storage refused', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } }));
        await open(page);
        await start(page);
        await solve(page);
        await page.evaluate(() => endJourney());
        await page.locator('#name-input').fill('Dorcas');
        await page.keyboard.press('Enter');
        await expect(rows(page).first()).toContainText('Dorcas');
    });
});
