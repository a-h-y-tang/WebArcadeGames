// Menus, high scores, saving, the mouse, pausing and fitting the window.
const { test, expect } = require('@playwright/test');
const { open, start, finish, SETTLE } = require('./helpers');

const list = (...scores) => JSON.stringify(scores.map(([name, score, range = 1]) => ({ name, score, range })));
const FULL = list(['Ann', 500], ['Ben', 400], ['Cat', 300], ['Dan', 200], ['Eve', 100]);
const rows = (page) => page.locator('#scores tbody tr');
const stateOf = (page) => page.evaluate(() => state);

test.describe('the menu', () => {
    test('has the name, the verse, Start and High scores', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle("A Hair's Breadth");
        await expect(page.locator('#overlay-title')).toHaveText("A Hair's Breadth");
        await expect(page.locator('#overlay-sub')).toContainText('1 Samuel 17:15');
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

    test('any range reached can be chosen, by button or arrow key', async ({ page }) => {
        await open(page, { 'skeet-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. Ramah');
        await page.locator('#btn-next').click({ force: true }); // greyed out: no more to choose
        await expect(page.locator('#pick-name')).toHaveText('3. Ramah');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('2. Elah');
        await expect(page.locator('#overlay-sub')).toContainText('1 Samuel 17:40');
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
        await expect(page.locator('#overlay-title')).toHaveText("A Hair's Breadth");
    });

    test('a top five score is signed, listed and still there after a reload', async ({ page }) => {
        await open(page, { 'skeet-scores': FULL });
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
        await open(page, { 'skeet-scores': FULL });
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
        await open(page, { 'skeet-scores': list(['<b>bold</b> and more', 90]) });
        await page.locator('#btn-scores').click();
        await expect(rows(page).first().locator('td').nth(1)).toHaveText('<b>bold</b>');
    });

    for (const bad of ['not json', '{"a":1}', '[null,{"name":3,"score":5},{"name":"X","score":-1,"range":1},{"name":"Y","score":9,"range":99}]']) {
        test(`a damaged list is left out: ${bad.slice(0, 12)}`, async ({ page }) => {
            await open(page, { 'skeet-scores': bad, 'skeet-reached': '99', 'skeet-best': 'x' });
            await page.locator('#btn-scores').click();
            await expect(rows(page)).toHaveCount(0);
            await expect(page.locator('#best')).toHaveText('0');
            expect(await page.evaluate(() => reached)).toBe(1);
        });
    }

    test('an old best score from Skeet Shooter still counts', async ({ page }) => {
        await open(page, { 'skeet-best': '64' });
        await expect(page.locator('#best')).toHaveText('64');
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
        const moved = await page.evaluate(() => { launch('plate'); const { x } = clays[0]; step(1); return clays[0].x !== x; });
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

    test('the arrow keys move the aim, faster when held, and stop at the edge', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.keyboard.down('w');
        const r = await page.evaluate(() => {
            const at = [{ ...aim }];
            for (const s of [0.1, 0.1, 5]) { for (let i = 0; i < s * 60; i++) step(1 / 60); at.push({ ...aim }); }
            return at.map(({ x, y }) => [x, y]);
        });
        expect(r[1][0]).toBeGreaterThan(r[0][0]);
        expect(r[1][1]).toBeLessThan(r[0][1]);
        expect(r[2][0] - r[1][0]).toBeGreaterThan(r[1][0] - r[0][0]);
        expect(r[3]).toEqual([700, 0]);
        await page.keyboard.up('ArrowRight');
        await page.keyboard.up('w');
        expect(await page.evaluate(() => { const { x } = aim; aim.x = 300; step(0.1); return [x, aim.x]; })).toEqual([700, 300]);
    });

    test('Space throws once at the aim, however long it is held', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => {
            window.count = 0;
            const f = fireAt;
            fireAt = (...a) => { count++; return f(...a); };
            aim.x = 200; aim.y = 150;
            clays = [{ kind: 'plate', x: 200, y: 150, vx: 0, vy: 0, hits: 1, turn: 0, spin: 0 }];
        });
        await page.keyboard.down('Space');
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => [count, clays.length])).toEqual([1, 0]);
    });

    test('R starts the game over when it is paused, never in play, and Ctrl+R is left to the browser', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await page.evaluate(() => { score = 55; });
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, score])).toEqual(['playing', 55]);
        await page.keyboard.press('p');
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => score)).toBe(55);
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, score, level])).toEqual(['playing', 0, 1]);
    });

    test('a Space still held from the last throw does not skip the result', async ({ page }) => {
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

    test('leaving the window pauses and lets go of the keys', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await stateOf(page)).toBe('paused');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => { const { x } = aim; step(0.1); return aim.x - x; })).toBe(0);
    });
});

test.describe('the mouse', () => {
    // A point in the sky, in the game's own units, as a place on the page.
    const at = async (page, x, y) => {
        await page.waitForTimeout(60);
        const b = await page.locator('#canvas').boundingBox();
        const [w, sky] = await page.evaluate(() => [WIDTH, skyAbove()]);
        const scale = b.width / w;
        return [b.x + x * scale, b.y + (y + sky) * scale];
    };

    for (const [width, height] of [[1280, 720], [600, 1000]]) {
        test(`the aim follows it and a click throws there, at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page);
            await page.mouse.move(...await at(page, 123, 234));
            const m = await page.evaluate(() => aim);
            expect(Math.abs(m.x - 123)).toBeLessThan(2);
            expect(Math.abs(m.y - 234)).toBeLessThan(2);
            await page.evaluate(() => { clays = [{ kind: 'cup', x: 500, y: 90, vx: 0, vy: 0, hits: 1, turn: 0, spin: 0 }]; });
            await page.mouse.click(...await at(page, 500, 90));
            expect(await page.evaluate(() => [clays.length, score])).toEqual([0, 40]);
        });
    }

    test('only the main button throws', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { streak = 3; });
        await page.mouse.click(...await at(page, 500, 90), { button: 'right' });
        expect(await page.evaluate(() => streak)).toBe(3);
    });

    test('a click still coming as the game ends does not press a button', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { endGame(); });
        await page.locator('#btn-start').click();
        expect(await stateOf(page)).toBe('over');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await stateOf(page)).toBe('playing');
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

    test('every range is painted, with everything in the air, and nothing throws', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        const colours = await page.evaluate(() => RANGES.map((_, i) => {
            startGame(i + 1);
            for (const k of Object.keys(CLAYS)) launch(k);
            addSparrow('left');
            for (let t = 0; t < 40; t++) step(1 / 60);
            fireAt(clays[0].x, clays[0].y);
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
