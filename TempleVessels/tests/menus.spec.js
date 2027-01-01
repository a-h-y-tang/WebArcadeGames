// Menus, high scores, what is saved, and fitting the screen.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, finish } = require('./helpers');

const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, level: 1 })));
const rows = (page) => page.locator('#scores tbody tr').allInnerTexts();
const stateOf = (page) => page.evaluate(() => state);

test.describe('high scores', () => {
    test('open from the menu, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
    });

    test('a top five score asks for a name and is kept with it', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await finish(page, 900);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Zerubbabel');
        await page.keyboard.press('Enter');
        expect(await rows(page)).toEqual([expect.stringMatching(/1\s+Zerubbabel\s+900\s+1/)]);
        await page.reload();
        await page.locator('#btn-scores').click();
        expect(await rows(page)).toEqual([expect.stringContaining('Zerubbabel')]);
    });

    test('typing a name does not play the game', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await finish(page, 900);
        await page.keyboard.type('zap wasp');
        await expect(page.locator('#name-input')).toHaveValue('zap wasp');
        expect(await stateOf(page)).toBe('gameover');
    });

    test('only the best five are kept, in order', async ({ page }) => {
        await open(page, { 'temple-vessels-scores': list(500, 400, 300, 200, 100) });
        await page.keyboard.press('Space');
        await finish(page, 350);
        await page.keyboard.type('Ezra');
        await page.keyboard.press('Enter');
        expect((await rows(page)).map((r) => r.split(/\s+/)[1])).toEqual(['P1', 'P2', 'Ezra', 'P3', 'P4']);
        await expect(page.locator('#scores .mine')).toContainText('Ezra');
    });

    test('a score below the five does not ask', async ({ page }) => {
        await open(page, { 'temple-vessels-scores': list(500, 400, 300, 200, 100) });
        await page.keyboard.press('Space');
        await finish(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores')).toBeVisible();
    });

    test('a score nobody signs is kept under the last name', async ({ page }) => {
        await open(page, { 'temple-vessels-name': 'Ezra' });
        await page.keyboard.press('Space');
        await finish(page, 900);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Ezra', score: 900, level: 1 }]);
        expect(await stateOf(page)).toBe('running');
    });

    test('a game left halfway keeps its score, once', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await page.evaluate(() => { score = 700; });
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        expect(await rows(page)).toHaveLength(1);
        await expect(page.locator('#best')).toHaveText('700');
    });

    test('markup in a name is only text', async ({ page }) => {
        await open(page, { 'temple-vessels-scores': JSON.stringify([{ name: '<b>x</b>', score: 5, level: 1 }]) });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores b')).toHaveCount(0);
        await expect(page.locator('#scores tbody')).toContainText('<b>x</b>');
    });

    for (const [what, value] of [['not JSON', '{oops'], ['the wrong shape', '{"a":1}'],
        ['bad entries', '[null,{"name":5,"score":1,"level":1},{"name":"x","score":-4,"level":1},{"name":"x","score":9,"level":99}]']]) {
        test(`damaged scores do not matter: ${what}`, async ({ page }) => {
            await open(page, { 'temple-vessels-scores': value, 'temple-vessels-reached': 'lots', 'lode-runner-best': 'NaN' });
            expect(await page.evaluate(() => [loadScores(), best, reached])).toEqual([[], 0, 1]);
            await page.keyboard.press('Space');
            expect(await stateOf(page)).toBe('running');
        });
    }

    test('it plays, and scores, when the browser blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.evaluate(() => setAutoStep(false));
        await page.keyboard.press('Space');
        await finish(page, 900);
        await page.keyboard.type('Ezra');
        await page.keyboard.press('Enter');
        expect(await rows(page)).toEqual([expect.stringContaining('Ezra')]);
    });
});

test.describe('menus', () => {
    test('a storehouse already reached can be chosen, by button or key', async ({ page }) => {
        await open(page, { 'temple-vessels-reached': '4' });
        await expect(page.locator('#pick-name')).toHaveText('4. The Winding Passages');
        await page.locator('#btn-prev').click();
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('2. The Rope Walk');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });

    test('a new player is not shown a choice', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('after a game over, the same storehouse again', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startGame(3));
        await finish(page, 0);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['running', 3, 0, 3]);
    });

    test('a key still being pressed when the game ends does not skip the result', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startGame(); lives = 1; killPlayer('guard'); });
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('gameover');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('running');
    });

    test('leaving the window pauses', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await stateOf(page)).toBe('paused');
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('running');
    });

    test('Esc pauses, and Ctrl or Alt with a key is left to the browser', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await page.keyboard.press('Control+p');
        expect(await stateOf(page)).toBe('running');
        await page.keyboard.press('Escape');
        expect(await stateOf(page)).toBe('paused');
    });

    for (const [when, before] of [['during a pause', false], ['before a pause', true]]) {
        test(`a way pressed ${when} and still held counts on going on`, async ({ page }) => {
            await open(page);
            await page.keyboard.press('Space');
            if (before) await page.keyboard.down('ArrowRight');
            await page.keyboard.press('p');
            if (!before) await page.keyboard.down('ArrowRight');
            await page.keyboard.press('p');
            expect(await page.evaluate(() => input.dx)).toBe(1);
            await page.keyboard.up('ArrowRight');
            expect(await page.evaluate(() => input.dx)).toBe(0);
        });
    }

    test('a game in another tab does not lock storehouses or lower the best score', async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            localStorage.setItem('temple-vessels-reached', '8'); // as another tab would
            localStorage.setItem('temple-vessels-best', '9000');
            startGame(1);
            completeLevel();
            goHome();
        });
        await page.reload();
        expect(await page.evaluate(() => [reached, best])).toEqual([8, 9000]);
    });

    test('capital letters work too', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startGame(5));
        await page.keyboard.press('X');
        expect(await page.evaluate(() => holes.length)).toBe(1);
    });
});

test.describe('the screen', () => {
    for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [700, 900], [800, 400], [360, 640]]) {
        test(`board and score fit ${width} by ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await page.keyboard.press('Space');
            await page.waitForTimeout(150);
            const m = await page.evaluate(() => {
                const r = canvas.getBoundingClientRect();
                return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight };
            });
            expect(m.l).toBeGreaterThanOrEqual(0);
            expect(m.t).toBeGreaterThanOrEqual(0);
            expect(m.r).toBeLessThanOrEqual(width);
            expect(m.b).toBeLessThanOrEqual(height);
            expect(m.w).toBeLessThanOrEqual(width);
            expect(m.h).toBeLessThanOrEqual(height + 1);
            await expect(page.locator('#score')).toBeInViewport();
        });
    }

    test('a big window shows the whole storehouse; a small one follows the runner', async ({ page }) => {
        await open(page);
        await expect.poll(() => page.evaluate(() => viewCols)).toBe(30);
        await page.setViewportSize({ width: 360, height: 640 });
        await expect.poll(() => page.evaluate(() => viewCols)).toBeLessThan(25);
        const seen = await page.evaluate(() => {
            startGame();
            const out = [];
            for (const c of [0, 9, 15, 22, 29]) {
                setPlayerCell(c, 16);
                draw();
                out.push(c >= camX && c + 1 <= camX + viewCols && camX >= 0 && camX + viewCols <= 30);
            }
            return out;
        });
        expect(seen).toEqual([true, true, true, true, true]);
    });

    test('nothing is thrown while every storehouse is drawn', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await page.evaluate(() => {
            for (let n = 1; n <= 12; n++) {
                startGame(n);
                dig(1);
                trapGuard(guards[0]);
                draw();
                exitOpen = true;
                draw();
            }
        });
        expect(errors).toEqual([]);
    });
});
