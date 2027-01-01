// Menus, high scores, saving, keys, pausing and fitting the window.
const { test, expect } = require('@playwright/test');
const { open, start, land, finish, SETTLE } = require('./helpers');

const list = (...scores) => JSON.stringify(scores.map(([name, score, place = 1]) => ({ name, score, place })));
const FULL = list(['Ann', 500], ['Ben', 400], ['Cat', 300], ['Dan', 200], ['Eve', 100]);
const rows = (page) => page.locator('#scores tbody tr');
const stateOf = (page) => page.evaluate(() => state);

test.describe('the menu', () => {
    test('has the name, the verse, Start and High scores', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Stork in the Heaven');
        await expect(page.locator('#overlay-title')).toHaveText('Stork in the Heaven');
        await expect(page.locator('#overlay-verse')).toContainText('Jeremiah\u00a08:7');
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
        await expect(page.locator('#btn-scores')).toBeVisible();
        await expect(page.locator('#picker')).toBeHidden();
    });

    for (const key of ['Space', 'Enter', 'ArrowUp', 'w']) {
        test(`${key} starts`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            expect(await stateOf(page)).toBe('playing');
            await expect(page.locator('#overlay')).not.toBeVisible();
        });
    }

    test('Start starts', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        expect(await stateOf(page)).toBe('playing');
    });

    test('any place reached can be chosen, by button or arrow key', async ({ page }) => {
        await open(page, { 'lunar-lander-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. Arnon');
        await page.locator('#btn-next').click({ force: true }); // greyed out: no more to choose
        await expect(page.locator('#pick-name')).toHaveText('3. Arnon');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('1. Elim');
        await expect(page.locator('#overlay-sub')).toContainText('Exodus\u00a015:27');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });
});

test.describe('high scores', () => {
    test('are empty at first, and say so', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Stork in the Heaven');
    });

    test('a top five score is signed, listed and still there after a reload', async ({ page }) => {
        await open(page, { 'lunar-lander-scores': FULL });
        await start(page, 1);
        await finish(page, 350);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth wasd');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).nth(2)).toHaveText('3Ruth wasd3501');
        await expect(rows(page).nth(2)).toHaveClass(/mine/);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).nth(2)).toContainText('Ruth');
        await expect(page.locator('#scores')).not.toContainText('Eve');
    });

    test('a score below the five is not asked for a name', async ({ page }) => {
        await open(page, { 'lunar-lander-scores': FULL });
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
    });

    test('nothing is listed for no points', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('the last name is offered again, and a blank one becomes Friend', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 50);
        await page.locator('#name-form button').click();
        await expect(rows(page).first()).toContainText('Friend');
        await page.locator('#btn-start').click();
        await finish(page, 60);
        await page.locator('#name-input').fill('  Mary   Ann  ');
        await page.keyboard.press('Enter');
        await expect(rows(page).first()).toContainText('Mary Ann');
        await page.locator('#btn-start').click();
        await finish(page, 70);
        await expect(page.locator('#name-input')).toHaveValue('Mary Ann');
    });

    test('a name is shown as text, cut to twelve letters', async ({ page }) => {
        await open(page, { 'lunar-lander-scores': list(['<b>bold</b> and more', 90]) });
        await page.locator('#btn-scores').click();
        await expect(rows(page).first().locator('td').nth(1)).toHaveText('<b>bold</b>');
    });

    for (const bad of ['not json', '{"a":1}', '[null,{"name":3,"score":5},{"name":"X","score":-1,"place":1},{"name":"Y","score":9,"place":99}]']) {
        test(`a damaged list is left out: ${bad.slice(0, 12)}`, async ({ page }) => {
            await open(page, { 'lunar-lander-scores': bad, 'lunar-lander-reached': '99', 'lunar-lander-best': 'x' });
            await page.locator('#btn-scores').click();
            await expect(rows(page)).toHaveCount(0);
            await expect(page.locator('#overlay-goal')).toBeHidden();
            await expect(page.locator('#best')).toHaveText('0');
            expect(await page.evaluate(() => reached)).toBe(1);
        });
    }

    test('the old best is kept, and shown beside the list', async ({ page }) => {
        await open(page, { 'lunar-lander-best': '640' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-goal')).toContainText('640');
        await expect(page.locator('#best')).toHaveText('0'); // it was scored by other rules
    });

    test('a score nobody signed, or a game left halfway, is kept', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 80);
        await page.locator('#btn-home').click();
        await page.locator('#btn-start').click();
        await page.evaluate(() => { score = 120; });
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(2);
        await expect(rows(page).first()).toContainText('120');
    });

    test('the game plays when the browser blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await start(page);
        await finish(page, 50);
        await page.keyboard.type('Eli');
        await page.keyboard.press('Enter');
        await expect(rows(page).first()).toContainText('Eli');
        expect(errors).toEqual([]);
    });
});

test.describe('keys', () => {
    const held = (page) => page.evaluate(() => { readInput(); return [stork.beating, leaning]; });

    for (const [key, want] of [['ArrowUp', [true, 0]], ['w', [true, 0]], ['Space', [true, 0]], ['ArrowLeft', [false, -1]], ['a', [false, -1]], ['ArrowRight', [false, 1]], ['d', [false, 1]]]) {
        test(`${key} works while it is held`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.keyboard.down(key);
            expect(await held(page)).toEqual(want);
            await page.keyboard.up(key);
            expect(await held(page)).toEqual([false, 0]);
        });
    }

    test('letting go of Shift first does not leave a key stuck', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('Shift');
        await page.keyboard.down('W');
        await page.keyboard.up('Shift');
        await page.keyboard.up('w');
        expect(await held(page)).toEqual([false, 0]);
    });

    test('leaving the window pauses, and lets go of every key', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowUp');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await stateOf(page)).toBe('paused');
        expect(await held(page)).toEqual([false, 0]);
    });

    test('P pauses and goes on after a short count, and nothing moves between', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        const r = await page.evaluate(() => { const { y } = stork; step(500); return stork.y === y; });
        expect(r).toBe(true);
        await page.keyboard.press('p');
        expect(await page.evaluate(() => {
            const { y } = stork;
            step(READY_MS - 1);
            const still = stork.y === y;
            step(200);
            return [state, still, stork.y > y];
        })).toEqual(['playing', true, true]);
    });

    test('P does nothing on the menu', async ({ page }) => {
        await open(page);
        await page.keyboard.press('p');
        expect(await stateOf(page)).toBe('idle');
    });

    test('R starts again when paused, never in flight, and Ctrl+R is left to the browser', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 55; });
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, score])).toEqual(['playing', 55]);
        await page.keyboard.press('p');
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => score)).toBe(55);
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, score, level])).toEqual(['playing', 0, 1]);
    });

    test('keys still held or pressed from flying do not skip the result', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => endGame(false));
        await page.keyboard.press('ArrowUp'); // a fresh press, a moment too late
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // the keyboard repeating
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        expect(await stateOf(page)).toBe('over');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('playing');
    });
});

test.describe('during play', () => {
    test('what a screen reader is told is in whole sentences', async ({ page }) => {
        await open(page);
        await start(page, 3);
        await finish(page, 40);
        await expect(page.locator('#live')).toHaveText('Game Over. 40 pts. You reached Arnon, place 3 of 12.');
    });

    test('the figures say whether she is ready to land, and not by colour alone', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { Object.assign(stork, { vy: 0.03, vx: -0.05, angle: 0.5, strength: 420 }); updateHud(); });
        await expect(page.locator('#down')).toHaveText('30 ✓');
        await expect(page.locator('#across')).toHaveText('50 ✕');
        await expect(page.locator('#lean')).toHaveText('29° ✕');
        await expect(page.locator('#strength')).toHaveText('42%');
    });

    test('a figure just over what is allowed is never shown as allowed', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { Object.assign(stork, { vy: 0.0601, vx: 0.0301, angle: 0.2501 }); updateHud(); });
        await expect(page.locator('#down')).toHaveText('61 ✕');
        await expect(page.locator('#across')).toHaveText('31 ✕');
        await expect(page.locator('#lean')).toHaveText('15° ✕');
    });
});

test.describe('between places', () => {
    test('the card has the points, the verse and what comes next, and Space goes on', async ({ page }) => {
        await open(page);
        await start(page);
        await land(page);
        await expect(page.locator('#overlay-title')).toHaveText('Home at Elim');
        await expect(page.locator('#overlay-sub')).toContainText('Exodus\u00a015:27');
        await expect(page.locator('#overlay-goal')).toContainText('strength');
        await expect(page.locator('#btn-start')).toHaveText('On to Ezion-geber');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('a landing counts at once, though the page closes before its card', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { land(field.stands[0]); });
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. Ezion-geber');
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(1);
    });

    test('what another tab has opened since is not lost', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { localStorage.setItem('lunar-lander-reached', '5'); });
        await land(page);
        expect(await page.evaluate(() => [localStorage.getItem('lunar-lander-reached'), reached])).toEqual(['5', 5]);
    });

    test('coming home to Lebanon is signed with place 12, and play again begins at the first', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await land(page);
        await expect(page.locator('#overlay-sub')).toContainText('the fir trees are her house');
        await page.waitForTimeout(SETTLE);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page).first().locator('td').last()).toHaveText('12');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => level)).toBe(1);
    });

    test('after a loss, the same place again', async ({ page }) => {
        await open(page, { 'lunar-lander-reached': '4' });
        await start(page, 4);
        await finish(page, 0);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, tries])).toEqual(['playing', 4, 3]);
    });
});

test.describe('the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [500, 900], [1024, 400]]) {
        test(`the whole sky shows at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const b = await page.locator('#canvas').boundingBox();
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.y).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width).toBeLessThanOrEqual(width);
            expect(b.y + b.height).toBeLessThanOrEqual(height);
            expect(b.width / b.height).toBeCloseTo(1.2, 1);
            expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight])).toEqual([true, true]);
            expect(Math.max(b.width / width, b.height / height)).toBeGreaterThan(0.6);
        });
    }

    test('every place is painted, either way round, and nothing throws', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        const colours = await page.evaluate(() => PLACES.flatMap((_, i) => [false, true].map((flip) => {
            startGame(i + 1);
            openPlace(i + 1, flip);
            step(READY_MS + 200);
            draw();
            const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            const seen = new Set();
            for (let p = 0; p < d.length; p += 404) seen.add((d[p] << 16) | (d[p + 1] << 8) | d[p + 2]);
            return seen.size;
        })));
        expect(colours).toHaveLength(24);
        for (const c of colours) expect(c).toBeGreaterThan(20);
        expect(errors).toEqual([]);
    });
});
