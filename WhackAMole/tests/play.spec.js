// Playing with the mouse and the keys, and the cards between.
const { test, expect } = require('@playwright/test');
const { open, begin, bring, wait, clear, lose, cleftAt, settle, stored, KEYS, five } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const rows = (page) => page.locator('#scores tbody tr');

test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('play', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('the menu names the game and starts it', async ({ page }) => {
        await expect(page).toHaveTitle('Conies in the Rocks');
        await expect(title(page)).toHaveText('Conies in the Rocks');
        await page.getByRole('button', { name: 'Start' }).click();
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#rock')).toHaveText('1/12');
        await expect(page.locator('#fed')).toHaveText('0/16');
        await expect(page.locator('#time')).toHaveText('30');
    });

    test('Space starts it, and conies come by themselves', async ({ page }) => {
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay')).toBeHidden();
        await wait(page, 1.5);
        expect(await page.evaluate(() => run.clefts.some((c) => c.state === 'up'))).toBe(true);
    });

    test('the clock runs by itself', async ({ page }) => {
        await page.evaluate(() => { autoRun = true; });
        await page.keyboard.press('Space');
        await expect(page.locator('#time')).toHaveText('28', { timeout: 5000 });
    });

    test('pressing the mouse on a cony feeds it at once', async ({ page }) => {
        await begin(page);
        await bring(page, 5);
        await page.mouse.move(...await cleftAt(page, 5));
        await page.mouse.down();
        await expect(page.locator('#score')).toHaveText('10');
        await expect(page.locator('#fed')).toHaveText('1/16');
        await page.mouse.up();
        await expect(page.locator('#score')).toHaveText('10');
    });

    test('a press near the cleft is near enough, and the next cleft is not', async ({ page }) => {
        await begin(page, 11);
        await bring(page, 1);
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.click(box.x + box.width * 0.36, box.y + box.height * 0.2);
        await expect(page.locator('#score')).toHaveText('0');
        await page.mouse.click(box.x + box.width * 0.05, box.y + box.height * 0.12);
        await expect(page.locator('#score')).toHaveText('10');
    });

    test('the right button feeds nobody', async ({ page }) => {
        await begin(page);
        await bring(page, 5);
        await page.mouse.click(...await cleftAt(page, 5), { button: 'right' });
        await expect(page.locator('#score')).toHaveText('0');
    });

    test('the keys 1 to 9 feed their own clefts', async ({ page }) => {
        await begin(page, 11);
        await bring(page, 1, 2, 3, 4, 5, 6, 7, 8, 9);
        for (let k = 1; k <= 9; k++) {
            await page.keyboard.press(String(k));
            await expect(page.locator('#score')).toHaveText(String(k * 10));
        }
    });

    test('the number row works where it types other signs, and so does the number pad', async ({ page }) => {
        await begin(page, 11);
        await bring(page, 2, 5);
        const press = (key, code) => page.evaluate((k) => document.body.dispatchEvent(new KeyboardEvent('keydown', { ...k, bubbles: true })), { key, code });
        await press('é', 'Digit2'); // a French keyboard
        await expect(page.locator('#score')).toHaveText('10');
        await press('Clear', 'Numpad5'); // Num Lock is off
        await expect(page.locator('#score')).toHaveText('20');
    });

    test('holding a key down does not feed whoever comes next', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('5');
        await bring(page, 5);
        await page.keyboard.down('5');
        await expect(page.locator('#score')).toHaveText('0');
    });

    test('a browser shortcut is left alone', async ({ page }) => {
        await begin(page);
        await bring(page, 5);
        await page.keyboard.press('Control+5');
        await page.keyboard.press('Control+p');
        await expect(page.locator('#score')).toHaveText('0');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('P pauses, hides the conies and stops the clock; P goes on', async ({ page }) => {
        await begin(page);
        await bring(page, 5);
        await page.evaluate(() => { autoRun = true; });
        await page.keyboard.press('p');
        await expect(title(page)).toHaveText('Paused');
        expect(await page.evaluate(() => coniesShown())).toBe(false);
        const left = await page.evaluate(() => run.left);
        await page.keyboard.press('5');
        await page.waitForTimeout(200);
        expect(await page.evaluate(() => run.left)).toBe(left);
        await expect(page.locator('#score')).toHaveText('0');
        await page.keyboard.press('p');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => coniesShown())).toBe(true);
    });

    test('leaving the window pauses', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(title(page)).toHaveText('Paused');
    });

    test('meeting the goal shows on the figures', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { run.fed = ROCKS[0].goal - 1; updateHud(); });
        await expect(page.locator('#fed')).not.toHaveClass(/met/);
        await bring(page, 5);
        await page.keyboard.press('5');
        await expect(page.locator('#fed')).toHaveClass(/met/);
    });
});

test.describe('the journey', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a cleared rock leads to the next with the score kept', async ({ page }) => {
        await begin(page);
        await clear(page, 250);
        await expect(title(page)).toHaveText('Mount Carmel');
        await expect(page.locator('#overlay-verse')).toContainText('1\u00a0Kings\u00a018:42');
        await settle(page);
        await page.getByRole('button', { name: 'On to rock 2' }).click();
        await expect(page.locator('#rock')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText('250');
        await expect(page.locator('#fed')).toHaveText('0/18');
    });

    test('presses left over from play do not skip the card', async ({ page }) => {
        await begin(page);
        await clear(page, 250);
        await page.keyboard.press('Space');
        await page.locator('#btn-start').click();
        await expect(title(page)).toHaveText('Mount Carmel');
    });

    test('a goal missed ends it, and it can be tried again from there', async ({ page }) => {
        await begin(page, 2);
        await lose(page, 90);
        await expect(title(page)).toHaveText('Time is up');
        await expect(page.locator('#overlay-sub')).toContainText('0 of 21');
        await settle(page);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(page.locator('#rock')).toHaveText('3/12');
        await expect(page.locator('#score')).toHaveText('0');
    });

    test('the twelfth rock ends the journey', async ({ page }) => {
        await begin(page, 11);
        await clear(page, 5000);
        await expect(title(page)).toHaveText('All are fed!');
        await expect(page.locator('#overlay-verse')).toContainText('satisfiest the desire of every living thing');
        expect(await stored(page, KEYS.save)).toBeNull();
    });

    test('a rock that has been reached can be chosen, and no other', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. The Rock Etam');
        await page.locator('#btn-forward').click({ force: true }); // it says it is disabled, and is
        await expect(page.locator('#pick-name')).toHaveText('3. The Rock Etam');
        await page.locator('#btn-back').click();
        await page.getByRole('button', { name: 'Start' }).click();
        await expect(page.locator('#rock')).toHaveText('2/12');
    });

    test('a journey goes on after the page is closed, from the start of its rock', async ({ page }) => {
        await begin(page);
        await clear(page, 250);
        await settle(page);
        await page.locator('#btn-start').click();
        await bring(page, 5);
        await page.keyboard.press('5');
        await page.keyboard.press('p');
        await page.reload();
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.locator('#rock')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText('250');
    });

    test('a journey left for a new one still counts', async ({ page }) => {
        await begin(page);
        await clear(page, 250);
        await page.reload();
        await page.getByRole('button', { name: 'New game' }).click();
        await expect(page.locator('#score')).toHaveText('0');
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Friend', score: 250, rock: 2 }]);
    });
});

test.describe('high scores', () => {
    test('can be seen from the menu, even when there are none', async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.getByRole('button', { name: 'Menu' }).click();
        await expect(title(page)).toHaveText('Conies in the Rocks');
    });

    test('a top five score is signed, kept and remembered', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 750);
        await settle(page);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        await page.reload();
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(rows(page).nth(2)).toContainText('Ruth');
        await expect(rows(page).nth(2)).toContainText('750');
        expect(await page.evaluate(() => loadName())).toBe('Ruth');
    });

    test('a score below the five asks for no name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 400);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
    });

    test('closing the page at the name box loses nothing', async ({ page }) => {
        await open(page, { [KEYS.name]: 'Ann' });
        await begin(page);
        await lose(page, 130);
        await page.reload();
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Ann', score: 130, rock: 1 }]);
    });

    test('a number key held from play does not get into the name', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.down('5');
        await lose(page, 130);
        await settle(page);
        await page.keyboard.down('5');
        await expect(page.locator('#name-input')).toHaveValue('');
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 10, rock: 1 }] });
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(rows(page).first()).toContainText('<b>x</b>');
    });

    test('the card fits a short window, or scrolls', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await page.setViewportSize({ width: 700, height: 300 });
        await begin(page);
        await lose(page, 950);
        await settle(page);
        await page.locator('#btn-home').scrollIntoViewIfNeeded();
        await expect(page.locator('#btn-home')).toBeInViewport();
        await page.locator('#overlay-title').scrollIntoViewIfNeeded();
        await expect(page.locator('#overlay-title')).toBeInViewport();
    });
});

test('the board fits windows of every shape, and is sharp', async ({ page }) => {
    await open(page);
    await begin(page);
    for (const [width, height] of [[1280, 720], [1920, 1080], [700, 900], [360, 640], [900, 400]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(100);
        const at = `${width}×${height}`;
        const box = await page.locator('#game').boundingBox();
        expect(box.y, at).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, at).toBeLessThanOrEqual(height);
        expect(box.x + box.width, at).toBeLessThanOrEqual(width);
        const [css, real, ratio] = await page.evaluate(() => [canvas.offsetWidth, canvas.width, devicePixelRatio]);
        expect(real, at).toBe(Math.round(css * Math.min(3, ratio)));
    }
});
