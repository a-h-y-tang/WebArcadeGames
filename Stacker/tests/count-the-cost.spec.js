// The game as it is played on a desktop, by keyboard and mouse.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open, begin, aim, lose, settle, stored } = require('./helpers');

const screenIs = (page, name) => expect.poll(() => page.evaluate(() => screen)).toBe(name);

test.describe('Count the Cost', () => {
    test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

    test.describe('menu', () => {
        test('names the game, the passage and how to play', async ({ page }) => {
            await open(page);
            await expect(page).toHaveTitle('Count the Cost');
            await expect(page.locator('h1')).toHaveText('Count the Cost');
            await expect(page.locator('#overlay')).toContainText('Luke 14:28');
            await expect(page.locator('#overlay-sub')).toContainText('drop');
            await expect(page.locator('#btn-start')).toHaveText('Start building');
            await expect(page.locator('#picker')).toBeHidden();
        });

        test('high scores are one press away, even before there are any', async ({ page }) => {
            await open(page);
            await page.locator('#btn-scores').click();
            await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
            await page.locator('#btn-home').click();
            await expect(page.locator('h1')).toHaveText('Count the Cost');
        });

        test('shows the top five and the best', async ({ page }) => {
            await open(page, { [KEYS.scores]: five });
            await expect(page.locator('#best')).toHaveText('900');
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
            await expect(page.locator('#scores tbody tr').first()).toHaveText(/1\s*Player 1\s*900\s*1/);
        });

        test('a best from before the points still counts, ten to a block', async ({ page }) => {
            await open(page, { [KEYS.oldBest]: '23' });
            await expect(page.locator('#best')).toHaveText('230');
        });

        test('a name is shown as text, never as markup', async ({ page }) => {
            await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 9, storey: 1 }] });
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores td').nth(1)).toHaveText('<b>x</b>');
        });

        test('a storey once reached can be started from', async ({ page }) => {
            await open(page, { [KEYS.reached]: '3' });
            await expect(page.locator('#pick-name')).toHaveText('3. The Storeroom');
            await expect(page.locator('#btn-forward')).toHaveAttribute('aria-disabled', 'true');
            await page.locator('#btn-forward').click({ force: true }); // it is off, and does nothing
            await page.locator('#btn-back').click();
            await expect(page.locator('#pick-name')).toHaveText('2. The Door');
            await page.locator('#btn-start').click();
            await expect(page.locator('#storey')).toHaveText('2/12');
            expect(await page.evaluate(() => run.stage)).toBe(1);
        });
    });

    test.describe('playing', () => {
        test('Space starts without dropping, then drops', async ({ page }) => {
            await open(page);
            await page.keyboard.press('Space');
            await screenIs(page, 'playing');
            await expect(page.locator('#overlay')).toBeHidden();
            expect(await page.evaluate(() => [run.lives, run.tower.length])).toEqual([3, 1]);
            await page.evaluate(() => { autoSlide = false; });
            await aim(page);
            await page.keyboard.press('Space');
            await expect(page.locator('#score')).toHaveText('15');
            await expect(page.locator('#courses')).toHaveText('1/4');
        });

        test('the block slides by itself', async ({ page }) => {
            await open(page);
            await page.locator('#btn-start').click();
            const x = await page.evaluate(() => run.active.x);
            await expect.poll(() => page.evaluate(() => run.active.x)).toBeGreaterThan(x + 10);
        });

        test('Enter, the down arrow and a click drop too; a right click does not', async ({ page }) => {
            await open(page);
            await begin(page);
            for (const key of ['Enter', 'ArrowDown']) {
                await aim(page);
                await page.keyboard.press(key);
            }
            await aim(page);
            await page.locator('#canvas').click();
            expect(await page.evaluate(() => run.tower.length)).toBe(4);
            await aim(page);
            await page.locator('#canvas').click({ button: 'right' });
            expect(await page.evaluate(() => run.tower.length)).toBe(4);
        });

        test('a key held down drops once', async ({ page }) => {
            await open(page);
            await begin(page);
            await aim(page);
            for (let i = 0; i < 5; i++) await page.keyboard.down('Space');
            await page.keyboard.up('Space');
            expect(await page.evaluate(() => [run.tower.length, run.lives])).toEqual([2, 3]);
        });

        test('the header and the live region follow the climb', async ({ page }) => {
            await open(page);
            await begin(page);
            for (let i = 0; i < 4; i++) { await aim(page); await page.keyboard.press('Space'); }
            await expect(page.locator('#storey')).toHaveText('2/12');
            await expect(page.locator('#storey-name')).toHaveText('The Door');
            await expect(page.locator('#live')).toContainText('The Door');
            expect(await stored(page, KEYS.reached)).toBe(2);
            await page.evaluate(() => { run.tower.at(-1).x = 0; });
            await aim(page, 279);
            await page.keyboard.press('Space');
            await expect(page.locator('#lives')).toHaveText('2');
        });
    });

    test.describe('pausing and coming back', () => {
        test('P, Escape and the button pause; the block waits where it was', async ({ page }) => {
            await open(page);
            await page.locator('#btn-start').click();
            for (const pause of [() => page.keyboard.press('p'), () => page.keyboard.press('Escape'), () => page.locator('#btn-pause').click()]) {
                await pause();
                await screenIs(page, 'paused');
                await expect(page.locator('h1')).toHaveText('Paused');
                const x = await page.evaluate(() => run.active.x);
                await page.waitForTimeout(100);
                expect(await page.evaluate(() => run.active.x)).toBe(x);
                await page.keyboard.press('p');
                await screenIs(page, 'playing');
            }
        });

        test('looking away pauses', async ({ page }) => {
            await open(page);
            await page.locator('#btn-start').click();
            await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            await screenIs(page, 'paused');
        });

        test('a closed page keeps the tower for next time', async ({ page }) => {
            await open(page);
            await begin(page);
            await aim(page, 30);
            await page.keyboard.press('Space');
            const before = await page.evaluate(() => JSON.stringify(run.tower));
            await page.reload();
            await expect(page.locator('#btn-continue')).toBeFocused();
            await page.locator('#btn-continue').click();
            await screenIs(page, 'playing');
            expect(await page.evaluate(() => JSON.stringify(run.tower))).toBe(before);
            await expect(page.locator('#score')).toHaveText('10');
        });

        test('a new tower keeps the score of the one left behind', async ({ page }) => {
            await open(page, { [KEYS.name]: 'Ezra' });
            await begin(page);
            await aim(page);
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            await page.locator('#btn-home').click();
            await page.locator('#btn-start').click();
            await expect(page.locator('#score')).toHaveText('0');
            expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Ezra', score: 15, storey: 1 }]);
        });
    });

    test.describe('the end of a run', () => {
        test('three misses end it, with a named place in the top five', async ({ page }) => {
            await open(page, { [KEYS.scores]: five });
            await begin(page);
            await page.evaluate(() => { run.score = 850; });
            await lose(page);
            await expect(page.locator('#overlay-score')).toHaveText('850 points');
            await settle(page);
            await expect(page.locator('#name-input')).toBeFocused();
            await page.keyboard.type('Ruth');
            await page.keyboard.press('Enter');
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores .mine')).toHaveText(/2\s*Ruth\s*850\s*1/);
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
            await page.reload();
            await expect(page.locator('#btn-continue')).toBeHidden();
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores')).toContainText('Ruth');
        });

        test('presses left over from play neither sign nor restart', async ({ page }) => {
            await open(page);
            await begin(page);
            await page.evaluate(() => { run.score = 50; });
            await lose(page);
            await page.keyboard.press('Space');
            await page.keyboard.press('Enter');
            await screenIs(page, 'over');
            await expect(page.locator('#name-form')).toBeVisible();
            await expect(page.locator('#name-input')).toHaveValue('');
        });

        test('a key still held long after the end does not sign', async ({ page }) => {
            await open(page);
            await begin(page);
            await page.evaluate(() => { run.score = 50; });
            await lose(page);
            await page.keyboard.down('Enter');
            await settle(page);
            await page.keyboard.down('Enter'); // the same press, repeating
            await expect(page.locator('#name-form')).toBeVisible();
        });

        test('a name typed but not saved still signs when the player moves on', async ({ page }) => {
            await open(page);
            await begin(page);
            await page.evaluate(() => { run.score = 50; });
            await lose(page);
            await settle(page);
            await page.keyboard.type('Ruth');
            await page.locator('#btn-start').click();
            expect((await stored(page, KEYS.scores))[0].name).toBe('Ruth');
        });

        test('an unsigned score is kept, and the last name is offered', async ({ page }) => {
            await open(page, { [KEYS.name]: 'Ezra' });
            await begin(page);
            await page.evaluate(() => { run.score = 50; });
            await lose(page);
            await expect(page.locator('#name-input')).toHaveValue('Ezra');
            await page.reload();
            expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Ezra', score: 50, storey: 1 }]);
        });

        test('no name is asked for outside the top five', async ({ page }) => {
            await open(page, { [KEYS.scores]: five });
            await begin(page);
            await lose(page);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        });

        test('Build again starts on the storey the tower stopped at', async ({ page }) => {
            await open(page, { [KEYS.reached]: '4' });
            await begin(page, 3);
            await lose(page);
            await settle(page);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [run.stage, run.lives, run.score])).toEqual([3, 3, 0]);
        });

        test('the last course finishes the tower', async ({ page }) => {
            await open(page);
            await begin(page, 11);
            for (let i = 0; i < 8; i++) { await aim(page); await page.keyboard.press('Space'); }
            await screenIs(page, 'won');
            await expect(page.locator('h1')).toHaveText('The tower is finished!');
            await expect(page.locator('#overlay-sub')).toContainText('Proverbs 18:10');
            expect(await stored(page, KEYS.save)).toBeNull();
        });
    });

    test('fills any window without scrolling, and the walls stay in view', async ({ page }) => {
        await open(page);
        await begin(page);
        for (const [width, height] of [[1280, 720], [1920, 1080], [900, 420], [320, 480], [600, 1200]]) {
            await page.setViewportSize({ width, height });
            await expect.poll(() => page.evaluate(() => Math.abs(canvas.width - canvas.clientWidth * devicePixelRatio) <= 1)).toBe(true);
            const r = await page.evaluate(() => ({
                sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                box: canvas.getBoundingClientRect().toJSON(), v: { ...view },
            }));
            const at = `${width}×${height}`;
            expect(r.sw, at).toBeLessThanOrEqual(width);
            expect(r.sh, at).toBeLessThanOrEqual(height);
            expect(r.box.bottom, at).toBeLessThanOrEqual(height);
            expect(r.v.left, at).toBeGreaterThanOrEqual(0);
            expect(r.v.left * 2 + 480, at).toBeCloseTo(r.v.width, 3);
            expect(r.v.height, at).toBeGreaterThanOrEqual(399);
        }
    });
});
