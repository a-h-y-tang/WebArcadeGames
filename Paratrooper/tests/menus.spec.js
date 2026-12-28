// Menus, high scores, saving, the mouse, pausing and fitting the window.
const { test, expect } = require('@playwright/test');
const { open, start, finish, SETTLE } = require('./helpers');

const list = (...scores) => JSON.stringify(scores.map(([name, score, field = 1]) => ({ name, score, field })));
const FULL = list(['Ann', 500], ['Ben', 400], ['Cat', 300], ['Dan', 200], ['Eve', 100]);
const rows = (page) => page.locator('#scores tbody tr');
const stateOf = (page) => page.evaluate(() => state);

test.describe('the menu', () => {
    test('has the name, the verse, Start and High scores', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Good Ground');
        await expect(page.locator('#overlay-title')).toHaveText('Good Ground');
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 26:12');
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
        await expect(page.locator('#btn-scores')).toBeVisible();
        await expect(page.locator('#picker')).toBeHidden();
    });

    for (const key of ['Space', 'Enter']) {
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

    test('any field reached can be chosen, by button or arrow key', async ({ page }) => {
        await open(page, { 'paratrooper-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. Goshen');
        await page.locator('#btn-next').click({ force: true }); // greyed out: no more to choose
        await expect(page.locator('#pick-name')).toHaveText('3. Goshen');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('2. Shechem');
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 33:19');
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
        await expect(page.locator('#overlay-title')).toHaveText('Good Ground');
    });

    test('a top five score is signed, listed and still there after a reload', async ({ page }) => {
        await open(page, { 'paratrooper-scores': FULL });
        await start(page, 1);
        await finish(page, 350);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).nth(2)).toHaveText('3Ruth3501');
        await expect(rows(page).nth(2)).toHaveClass(/mine/);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).nth(2)).toContainText('Ruth');
        await expect(page.locator('#scores')).not.toContainText('Eve');
    });

    test('a score below the five is not asked for a name', async ({ page }) => {
        await open(page, { 'paratrooper-scores': FULL });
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
        await page.waitForTimeout(SETTLE);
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
        await open(page, { 'paratrooper-scores': list(['<b>bold</b> and more', 90]) });
        await page.locator('#btn-scores').click();
        await expect(rows(page).first().locator('td').nth(1)).toHaveText('<b>bold</b>');
    });

    for (const bad of ['not json', '{"a":1}', '[null,{"name":3,"score":5},{"name":"X","score":-1,"field":1},{"name":"Y","score":9,"field":99}]']) {
        test(`a damaged list is left out: ${bad.slice(0, 12)}`, async ({ page }) => {
            await open(page, { 'paratrooper-scores': bad, 'paratrooper-reached': '99', 'paratrooper-best': 'x' });
            await page.locator('#btn-scores').click();
            await expect(rows(page)).toHaveCount(0);
            await expect(page.locator('#best')).toHaveText('0');
            expect(await page.evaluate(() => reached)).toBe(1);
        });
    }

    test('an old best score from Paratrooper still counts', async ({ page }) => {
        await open(page, { 'paratrooper-best': '640' });
        await expect(page.locator('#best')).toHaveText('640');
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
    test('P pauses and goes on, and nothing moves between', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.press('p');
        const moved = await page.evaluate(() => { addBird('crow', 'left'); const { x } = birds[0]; step(1); return birds[0].x !== x; });
        expect(moved).toBe(false);
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.keyboard.press('p');
        expect(await stateOf(page)).toBe('playing');
    });

    test('P does nothing on the menu', async ({ page }) => {
        await open(page);
        await page.keyboard.press('p');
        expect(await stateOf(page)).toBe('idle');
    });

    test('R starts the game over when it is paused, never in play, and Ctrl+R is left to the browser', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await page.evaluate(() => { score = 55; });
        await page.keyboard.press('r'); // it is next to the keys that turn the sling
        expect(await page.evaluate(() => [state, score])).toEqual(['playing', 55]);
        await page.keyboard.press('p');
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => score)).toBe(55);
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, score, level])).toEqual(['playing', 0, 1]);
    });

    test('a Space still held from the last stone does not skip the result', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('Space');
        await finish(page, 0);
        await page.keyboard.down('Space'); // the keyboard repeating
        expect(await stateOf(page)).toBe('over');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('playing');
    });

    test('a fresh press in the first moment after the end is ignored too', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { lives = 1; loseField(); });
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('over');
    });

    test('leaving the window pauses and lets go of the keys', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, sling.dir, sling.throwing])).toEqual(['paused', 0, false]);
    });
});

test.describe('the mouse', () => {
    // A point in the field, in the game's own units, as a place on the page.
    const at = async (page, x, y) => {
        const b = await page.locator('#canvas').boundingBox();
        const scale = b.width / (await page.evaluate(() => W));
        return [b.x + x * scale, b.y + y * scale];
    };

    test('a click swings the sling there and throws once', async ({ page }) => {
        await open(page);
        await start(page);
        await page.mouse.click(...await at(page, 480, 120));
        const r = await page.evaluate(() => {
            let n = 0;
            for (let i = 0; i < 60; i++) { const before = stones.length; step(1 / 60); if (stones.length > before) n++; }
            return { n, angle: sling.angle, want: Math.atan2(480 - TOWER_X, PIVOT_Y - 120) };
        });
        expect(r.n).toBe(1);
        expect(r.angle).toBeCloseTo(r.want, 1);
    });

    test('holding the button keeps throwing, and a key takes the aim back', async ({ page }) => {
        await open(page);
        await start(page);
        await page.mouse.move(...await at(page, 200, 100));
        await page.mouse.down();
        expect(await page.evaluate(() => { for (let i = 0; i < 50; i++) step(1 / 60); return stones.length; })).toBeGreaterThan(2);
        await page.mouse.up();
        await page.keyboard.down('ArrowRight');
        const moved = await page.evaluate(() => { const a = sling.angle; for (let i = 0; i < 10; i++) step(1 / 60); return sling.angle - a; });
        expect(moved).toBeGreaterThan(0);
    });

    test('a click low down stops at the horizon', async ({ page }) => {
        await open(page);
        await start(page);
        await page.mouse.click(...await at(page, 20, 440));
        const [a, max] = await page.evaluate(() => { for (let i = 0; i < 90; i++) step(1 / 60); return [sling.angle, MAX_ANGLE]; });
        expect(a).toBeCloseTo(-max, 1);
    });
});

test.describe('the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [500, 900], [1024, 400]]) {
        test(`the whole board shows at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const b = await page.locator('#canvas').boundingBox();
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.y).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width).toBeLessThanOrEqual(width);
            expect(b.y + b.height).toBeLessThanOrEqual(height);
            expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight])).toEqual([true, true]);
            expect(Math.max(b.width / width, b.height / height)).toBeGreaterThan(0.6);
        });
    }

    test('every field is painted, with every kind of bird, and nothing throws', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        const colours = await page.evaluate(() => FIELDS.map((_, i) => {
            startGame(i + 1);
            for (const k of Object.keys(BIRDS)) addBird(k, 'left', 100);
            addThistle(100, 200);
            for (let t = 0; t < 120; t++) step(1 / 60);
            draw();
            const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            const seen = new Set();
            for (let p = 0; p < d.length; p += 404) seen.add((d[p] << 16) | (d[p + 1] << 8) | d[p + 2]);
            return seen.size;
        }));
        for (const c of colours) expect(c).toBeGreaterThan(20);
        expect(errors).toEqual([]);
    });
});
