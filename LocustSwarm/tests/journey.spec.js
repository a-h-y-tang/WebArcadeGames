// The page around the game: menus, keys, mouse, high scores and the screen.
const { test, expect } = require('@playwright/test');
const { open, start, finish, SETTLE, GAME_URL } = require('./helpers');

const st = (page) => page.evaluate(() => state);
const rows = (page) => page.locator('#scores tbody tr').evaluateAll((trs) => trs.map((r) => [...r.cells].map((c) => c.textContent)));
const saved = (list) => ({ 'locustswarm-scores': JSON.stringify(list) });
const FIVE = [900, 800, 700, 600, 500].map((score, i) => ({ name: `P${i}`, score, field: i + 1 }));

test.describe('menu and keys', () => {
    test('opens on the menu, says what to do, and has no errors', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await expect(page).toHaveTitle('Locust Swarm');
        await expect(page.locator('#overlay-title')).toHaveText('Locust Swarm');
        await expect(page.locator('#overlay-help')).toContainText('Space');
        await expect(page.locator('#btn-scores')).toBeVisible();
        await expect(page.locator('#picker')).toBeHidden();
        expect(errors).toEqual([]);
    });

    test('Space starts, moves on to puffing, and P pauses and resumes', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        expect(await st(page)).toBe('running');
        expect(await page.evaluate(() => puffs.length)).toBe(0); // the press that starts is not a puff
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => puffs.length)).toBe(1);
        await page.keyboard.press('p');
        expect(await st(page)).toBe('paused');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.keyboard.press('P');
        expect(await st(page)).toBe('running');
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
    });

    test('arrows and A D both steer, and letting go of one of two still steers', async ({ page }) => {
        await open(page);
        await start(page);
        const way = () => page.evaluate(() => [keys.left, keys.right]);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('a');
        await page.keyboard.up('a');
        expect(await way()).toEqual([true, false]);
        await page.keyboard.up('ArrowLeft');
        await page.keyboard.down('D');
        expect(await way()).toEqual([false, true]);
        await page.keyboard.up('d'); // Shift let go in between
        expect(await way()).toEqual([false, false]);
    });

    test('leaving the window pauses and lets go of every key', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.keyboard.down('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.right, keys.fire])).toEqual(['paused', false, false]);
    });

    test('Enter in the middle of a field does nothing', async ({ page }) => {
        await open(page);
        await start(page, 7);
        await page.evaluate(() => { score = 1234; lives = 2; });
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['running', 7, 1234, 2]);
    });

    test('Space and the mouse can both hold the smoke, and letting go of one leaves the other', async ({ page }) => {
        await open(page);
        await start(page);
        const box = await page.locator('#canvas').boundingBox();
        const fire = () => page.evaluate(() => keys.fire);
        await page.mouse.move(box.x + 100, box.y + 300);
        await page.mouse.down();
        await page.keyboard.press('Space');
        expect(await fire()).toBe(true);
        await page.keyboard.down('Space');
        await page.mouse.up();
        expect(await fire()).toBe(true);
        await page.keyboard.up('Space');
        expect(await fire()).toBe(false);
    });

    test('a tap from before a pause does not puff after it', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.press('Space');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => {
            window.dispatchEvent(new Event('blur'));
            resumeGame();
            puffs = [];
            step(PUFF_GAP + 20);
            return puffs.length;
        })).toBe(0);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true })));
        expect(await st(page)).toBe('running');
    });

    test('a key held when the game ends does not start another', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => endGame());
        await page.keyboard.down('Space');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // still held: a repeat
        expect(await st(page)).toBe('over');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space');
        expect(await st(page)).toBe('running');
    });

    test('the mouse steers and puffs while its button is down', async ({ page }) => {
        await open(page);
        await start(page);
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.8);
        expect(await page.evaluate(() => aimX)).toBe(null);
        await page.mouse.down();
        expect(await page.evaluate(() => aimX)).toBeCloseTo(400, 0);
        await page.evaluate(() => step(1500));
        expect(await page.evaluate(() => pot.x + pot.w / 2)).toBeCloseTo(400, 0);
        expect(await page.evaluate(() => puffs.length)).toBeGreaterThan(0);
        await page.mouse.up();
        expect(await page.evaluate(() => [aimX, keys.fire])).toEqual([null, false]);
    });
});

test.describe('fields', () => {
    test('the card between fields leads on, and the field reached is kept', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { locusts.forEach((l) => { l.alive = false; }); step(16); });
        await expect(page.locator('#overlay-title')).toContainText('is saved');
        await expect(page.locator('#btn-start')).toContainText('Wheat');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
        await expect(page.locator('#level')).toHaveText('2/12');
        await page.reload();
        await expect(page.locator('#picker')).toBeVisible();
    });

    test('a field reached can be picked by button or arrow, and no further', async ({ page }) => {
        await open(page, { 'locustswarm-reached': '3' });
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });

    test('after a loss the same field is tried again, from nothing', async ({ page }) => {
        await open(page);
        await start(page, 5);
        await finish(page, 0);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['running', 5, 0, 3]);
    });

    test('the end of the last field is a win', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await page.evaluate(() => { locusts.forEach((l) => { l.alive = false; }); step(16); });
        await expect(page.locator('#overlay-title')).toHaveText('The harvest is home!');
        await expect(page.locator('#name-form')).toBeVisible();
    });
});

test.describe('high scores', () => {
    test('a top five score is signed, and is on the list from the menu, and after a reload', async ({ page }) => {
        await open(page, saved(FIVE));
        await start(page, 2);
        await finish(page, 750);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        const want = [['1', 'P0', '900', '1'], ['2', 'P1', '800', '2'], ['3', 'Ruth', '750', '2'], ['4', 'P2', '700', '3'], ['5', 'P3', '600', '4']];
        expect(await rows(page)).toEqual(want);
        await page.reload();
        await page.locator('#btn-scores').click();
        expect(await rows(page)).toEqual(want);
    });

    test('a score below the five is not asked for a name', async ({ page }) => {
        await open(page, saved(FIVE));
        await start(page);
        await finish(page, 500);
        await expect(page.locator('#name-form')).toBeHidden();
        expect((await rows(page)).length).toBe(5);
    });

    test('a score of nothing is never kept', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is trimmed, cut at twelve letters, and shown as text', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 10);
        await page.evaluate(() => { document.getElementById('name-input').value = '  <b>x</b>   and more  '; });
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b> and');
        await expect(page.locator('#scores tbody b')).toHaveCount(0);
    });

    test('no name is Friend, and the last name is offered next time', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 10);
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('Friend');
        await start(page);
        await finish(page, 20);
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.locator('#name-input').fill('Boaz');
        await page.keyboard.press('Enter');
        await start(page);
        await finish(page, 30);
        await expect(page.locator('#name-input')).toHaveValue('Boaz');
    });

    test('a score is kept if the player plays on, goes home or closes the page without signing', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 10);
        await page.locator('#btn-start').click();
        await page.evaluate(() => { score = 20; pauseGame(); });
        await page.locator('#btn-home').click();
        await start(page);
        await page.evaluate(() => { score = 30; });
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        await page.locator('#btn-scores').click();
        expect((await rows(page)).map((r) => r[2])).toEqual(['30', '20', '10']);
    });

    test('the old best score still counts', async ({ page }) => {
        await open(page, { 'space-invaders-best': '4321' });
        await expect(page.locator('#best')).toHaveText('4321');
        await start(page);
        await finish(page, 5000);
        expect(await page.evaluate(() => localStorage.getItem('space-invaders-best'))).toBe('5000');
        await expect(page.locator('#best')).toHaveText('5000');
    });

    test('a game in another tab is not undone', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { // saved by the other tab, after this one opened
            localStorage.setItem('locustswarm-reached', '7');
            localStorage.setItem('space-invaders-best', '9000');
            locusts.forEach((l) => { l.alive = false; });
            step(16);
        });
        expect(await page.evaluate(() => [localStorage.getItem('locustswarm-reached'), localStorage.getItem('space-invaders-best')])).toEqual(['7', '9000']);
        await expect(page.locator('#best')).toHaveText('9000');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const bad = [null, 7, { name: 'x' }, { name: 'x', score: -1, field: 1 }, { name: 'x', score: 5, field: 99 }, { name: 'Ok', score: 5, field: 1 }];
        await open(page, { ...saved(bad), 'locustswarm-reached': '99', 'space-invaders-best': 'NaN' });
        await expect(page.locator('#best')).toHaveText('5');
        await page.locator('#btn-scores').click();
        expect(await rows(page)).toEqual([['1', 'Ok', '5', '1']]);
        await page.evaluate(() => localStorage.setItem('locustswarm-scores', '{oops'));
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
    });

    test('plays on, and remembers, when the browser refuses to store', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } });
        });
        await open(page);
        await start(page);
        await finish(page, 40);
        await page.locator('#name-form button').click();
        expect((await rows(page)).length).toBe(1);
    });
});

test('the board is square and all on the screen at every size', async ({ page }) => {
    await open(page);
    await start(page);
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [1024, 1366], [500, 400]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        const box = await page.locator('#canvas').boundingBox();
        const at = `${width}×${height}`;
        expect(Math.abs(box.width - box.height), at).toBeLessThan(1);
        expect(box.y, at).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, at).toBeLessThanOrEqual(height);
        expect(box.width, at).toBeGreaterThan(Math.min(width, height) * 0.6);
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), at).toBeLessThanOrEqual(0);
    }
});
