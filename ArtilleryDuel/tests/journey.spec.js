const { test, expect } = require('@playwright/test');
const { SETTLE, open, startCalm, hitMark, finish } = require('./helpers');

const KEY = 'artillery-duel-scores';
const five = [500, 400, 300, 200, 100].map((n, i) => ({ name: `P${i + 1}`, score: n, trial: 1 }));
const get = (page, expr) => page.evaluate(expr);

test.describe('Playing by keyboard and mouse', () => {
    test('Space starts, arrows aim, Space shoots, P pauses', async ({ page }) => {
        await open(page);
        await expect(page.locator('#overlay-title')).toHaveText("Uzziah's Engines");
        await page.keyboard.press('Space');
        const [a, p] = await get(page, () => [angle, power]);
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#angle')).toHaveText(`${a + 1}°`);
        await expect(page.locator('#power')).toHaveText(String(p - 1));
        await page.keyboard.press('Space');
        expect(await get(page, () => stone.owner)).toBe('you');
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.keyboard.press('p');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('a held Space shoots once, and browser shortcuts are left alone', async ({ page }) => {
        await open(page);
        await startCalm(page);
        await page.keyboard.press('Control+p');
        expect(await get(page, () => state)).toBe('running');
        expect(await get(page, () => {
            const press = (repeat) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, repeat }));
            press(false);
            while (stone) step(20);
            step(REST_MS); turn = 'you';
            press(true);
            return [stone, stones];
        })).toEqual([null, 1]);
    });

    test('dragging back with the mouse aims like a sling, and a click shoots', async ({ page }) => {
        await open(page);
        await startCalm(page);
        const box = await page.locator('#canvas').boundingBox();
        const unit = box.width / 500;
        const at = [box.x + 200 * unit, box.y + 200 * unit];
        await page.mouse.move(...at);
        await page.mouse.down();
        await page.mouse.move(at[0] - 100 * unit, at[1] + 100 * unit, { steps: 5 });
        await page.mouse.up();
        const [a, p, s] = await get(page, () => [angle, power, stone]);
        expect(a).toBe(45);
        expect(p).toBeGreaterThan(60);
        expect(s).toBe(null);
        await page.mouse.click(...at);
        expect(await get(page, () => stone.owner)).toBe('you');
    });

    test('a click begun on the rival’s turn does not shoot when yours comes', async ({ page }) => {
        await open(page);
        await startCalm(page);
        await get(page, () => { turn = 'rival'; think = Infinity; });
        await page.locator('#canvas').hover();
        await page.mouse.down();
        await get(page, () => { turn = 'you'; });
        await page.mouse.up();
        expect(await get(page, () => stone)).toBe(null);
    });

    test('the board says whose turn it is and what the wind does', async ({ page }) => {
        await open(page);
        await startCalm(page, 9);
        expect(await get(page, () => [0, -4, 5].map((w) => { wind = w; return banner(); })))
            .toEqual(['Your shot', 'Your shot · wind ← 4', 'Your shot · wind → 5']);
        expect(await get(page, () => { turn = 'rival'; return banner(); })).toBe('The rival is taking aim');
    });

    test('leaving the window pauses', async ({ page }) => {
        await open(page);
        await startCalm(page);
        await get(page, () => { window.dispatchEvent(new Event('blur')); });
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
    });

    test('the card between trials gives the verse and leads on; early presses are ignored', async ({ page }) => {
        await open(page);
        await startCalm(page);
        await get(page, () => { marks.rival[0].standing = marks.rival[1].standing = false; });
        await hitMark(page, 2);
        await get(page, () => step(REST_MS));
        await page.keyboard.press('Space');
        expect(await get(page, () => state)).toBe('cleared');
        await expect(page.locator('#overlay-sub')).toContainText('2 Chronicles 26:9');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await get(page, () => [state, level])).toEqual(['running', 2]);
    });

    test('a trial reached can be picked on the menu', async ({ page }) => {
        await open(page, { 'artillery-duel-reached': '4' });
        await expect(page.locator('#pick-name')).toContainText('4.');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // no further than reached
        await page.locator('#btn-start').click();
        expect(await get(page, () => level)).toBe(4);
    });

    test('the result of a shot is told to a screen reader', async ({ page }) => {
        await open(page);
        await startCalm(page);
        await hitMark(page, 0);
        await expect(page.locator('#live')).toHaveText('Hit! 2 of the rival’s marks still stand.');
    });
});

test.describe('The top five', () => {
    test('sign a score, find it on the menu, and find it again after a reload', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await startCalm(page, 1);
        await finish(page, 750);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Miriam p');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toHaveText(/1Miriam p7501/);
        await page.reload();
        await expect(page.locator('#best')).toHaveText('750');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await page.reload();
        await page.keyboard.press('Space'); // the next game remembers the name
        await finish(page, 800);
        await expect(page.locator('#name-input')).toHaveValue('Miriam p');
    });

    test('only five are kept, best first, and an equal score comes after', async ({ page }) => {
        await open(page, { [KEY]: five });
        await startCalm(page);
        await finish(page, 300);
        await page.locator('#name-input').fill('New');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td:nth-child(2)')).toHaveText(['P1', 'P2', 'P3', 'New', 'P4']);
    });

    test('a score below the five, or nothing at all, is not asked for a name', async ({ page }) => {
        await open(page, { [KEY]: five });
        for (const points of [100, 0]) {
            await startCalm(page);
            await finish(page, points);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        }
    });

    test('an unsigned score is kept when the player goes straight on', async ({ page }) => {
        await open(page);
        await startCalm(page);
        await finish(page, 90);
        await page.locator('#btn-start').click();
        expect(await get(page, () => loadScores())).toEqual([{ name: 'Friend', score: 90, trial: 1 }]);
        expect(await get(page, () => [state, score])).toEqual(['running', 0]);
    });

    test('leaving a game for the menu, or closing the page, keeps its score', async ({ page }) => {
        await open(page);
        await startCalm(page);
        await get(page, () => { score = 60; pauseGame(); });
        await page.locator('#btn-home').click();
        await startCalm(page);
        await get(page, () => { score = 70; });
        await page.reload();
        expect(await get(page, () => loadScores().map((s) => s.score))).toEqual([70, 60]);
    });

    test('names are plain text, trimmed and cut to twelve', async ({ page }) => {
        await open(page);
        await startCalm(page);
        await finish(page, 90);
        await page.locator('#name-input').fill('  <b>Hi</b> there friend');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores td:nth-child(2)')).toHaveText('<b>Hi</b> th');
    });

    for (const [what, saved] of [['broken JSON', '{oops'], ['the wrong shape', '{"a":1}'], ['bad entries', '[null,{"name":"A","score":"9"},{"name":"B","score":5,"trial":99}]']]) {
        test(`damaged saves are ignored: ${what}`, async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await open(page, { [KEY]: saved, 'artillery-duel-reached': 'x' });
            expect(await get(page, () => [loadScores(), reached])).toEqual([[], 1]);
            expect(errors).toEqual([]);
        });
    }

    test('the game plays on, and remembers, where storage is refused', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } });
        });
        await open(page);
        await startCalm(page);
        await finish(page, 90);
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });
});

test.describe('Fitting the window', () => {
    for (const [width, height] of [[1280, 720], [1024, 500], [700, 900], [1920, 1080]]) {
        test(`all of it shows at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await startCalm(page);
            await page.waitForTimeout(200);
            for (const id of ['#canvas', '#score', '#best']) {
                const b = await page.locator(id).boundingBox();
                expect(Math.min(b.x, b.y)).toBeGreaterThanOrEqual(0);
                expect(b.x + b.width).toBeLessThanOrEqual(width);
                expect(b.y + b.height).toBeLessThanOrEqual(height);
            }
            expect((await page.locator('#canvas').boundingBox()).height).toBeGreaterThan(Math.min(height * 0.55, 550)); // 640 wide at most
        });
    }
});
