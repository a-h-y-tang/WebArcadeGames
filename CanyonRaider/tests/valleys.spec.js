// The twelve valleys, high scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, advance, finish, playValley } = require('./helpers');

const list = (...scores) => JSON.stringify(scores.map((score, i) => ({ name: `P${i + 1}`, score, valley: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('canyon-raider-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');

test.describe('the twelve valleys', () => {
    test('each has its own name, verse and look, and they grow harder', async ({ page }) => {
        await open(page);
        const valleys = await page.evaluate(() => VALLEYS);
        expect(valleys).toHaveLength(12);
        for (const key of ['name', 'verse', 'ref']) expect(new Set(valleys.map((r) => r[key])).size).toBe(12);
        for (let i = 1; i < 12; i++) {
            expect(valleys[i].speed).toBeGreaterThan(valleys[i - 1].speed);
            expect(valleys[i].gates).toBeGreaterThanOrEqual(valleys[i - 1].gates);
            expect(valleys[i].width[0]).toBeLessThanOrEqual(valleys[i - 1].width[0]);
        }
        expect(valleys[0].stones).toBe(0);
        expect(valleys[11].stones).toBeGreaterThan(0);
    });

    for (let n = 1; n <= 12; n++) {
        test(`valley ${n} can be run, and with three lives`, async ({ page }) => {
            await open(page);
            const runs = [];
            for (const seed of [11, 222, 3333, 4, 55, 666, 7777, 88]) runs.push(await page.evaluate(playValley, { n, seed }));
            const told = JSON.stringify(runs);
            expect(runs.every((r) => r.cleared), told).toBe(true);
            expect(runs.filter((r) => r.lost < 3).length, told).toBeGreaterThanOrEqual(6);
        });
    }

    test('past the last gate comes a card with the verse, then the next valley', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { distance = lastGateY(); runner.safe = 9; strength = 50; });
        await advance(page, 90);
        expect(await page.evaluate(() => [state, reached, restBonus, score])).toEqual(['cleared', 2, 220, 1220]);
        await expect(page.locator('#overlay-sub')).toContainText('Hosea 14:6');
        await expect(page.locator('#overlay-goal')).toContainText('220');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, strength, gatesPassed])).toEqual(['playing', 2, 1220, 100, 0]);
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('every fourth valley gives a life, up to five', async ({ page }) => {
        await open(page);
        for (const [n, before, after] of [[1, 3, 3], [4, 3, 4], [8, 5, 5]]) {
            await start(page, n);
            expect(await page.evaluate((l) => { lives = l; clearValley(); return lives; }, before)).toBe(after);
        }
    });

    test('the last valley wins the game', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await page.evaluate(() => { score = 20000; clearValley(); });
        expect(await page.evaluate(() => state)).toBe('over');
        await expect(page.locator('#overlay-title')).toContainText('Zion');
        await expect(page.locator('#overlay-sub')).toContainText('Isaiah 40:9');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('valleys reached can be started from the menu, and stay open', async ({ page }) => {
        await open(page, { 'canyon-raider-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. Mount Tabor');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('2. Mount Hermon');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // marked disabled: no further
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => level)).toBe(3);
    });

    test('after a game over the same valley is tried again, from nothing', async ({ page }) => {
        await open(page);
        await start(page, 5);
        await finish(page, 0);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['playing', 5, 0, 3]);
    });
});

test.describe('high scores', () => {
    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Good Tidings');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'canyon-raider-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, valley: 1 }, { name: 'Miriam', score: 500, valley: 3 }, { name: 'P2', score: 300, valley: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'canyon-raider-scores': list(900, 800, 700, 600, 500) });
        await start(page);
        await finish(page, 500); // equal to the fifth: the older one stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(scoreRows(page)).toHaveCount(5);
        await start(page);
        await finish(page, 750);
        await page.locator('#name-form button').click();
        expect((await savedScores(page)).map((s) => s.score)).toEqual([900, 800, 750, 700, 600]);
    });

    test('a score of nothing is not asked for a name', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is shown as text, and an empty one gets a stand-in', async ({ page }) => {
        await open(page);
        for (const [typed, shown] of [['<b>x</b>', '<b>x</b>'], ['   ', 'Friend']]) {
            await start(page);
            await finish(page, 100);
            await page.locator('#name-input').fill(typed);
            await page.keyboard.press('Enter');
            await expect(page.locator('#scores .mine')).toContainText(shown);
        }
    });

    for (const where of ['over', 'cleared', 'paused', 'playing']) {
        test(`the score is kept when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
                if (s === 'cleared') { strength = 0; score = -300; clearValley(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, valley: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'canyon-raider-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, valley: 1 }]);
    });

    test('keys held from play do not end up in the name', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('d');
        await finish(page, 500);
        await page.keyboard.down('d'); // a repeat
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('d');
        await page.keyboard.type('Dan p');
        await expect(page.locator('#name-input')).toHaveValue('Dan p');
    });
});

test.describe('saves', () => {
    test('a best score from Canyon Raider still counts, and a lower one leaves it', async ({ page }) => {
        await open(page, { 'canyon-raider-best': '4820' });
        await expect(page.locator('#best')).toHaveText('4820');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('4820');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'canyon-raider-best': 'lots', 'canyon-raider-reached': '99.5',
            'canyon-raider-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"valley":2},{"name":"No","score":5,"valley":77}]',
        });
        await expect(page.locator('#best')).toHaveText('10');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });

    test('the game plays and scores with storage blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.evaluate(() => { autoStep = false; });
        await start(page);
        await finish(page, 70);
        await page.locator('#name-form button').click();
        await expect(scoreRows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('keys', () => {
    test.beforeEach(({ page }) => open(page));

    test('letting go of A keeps steering while the arrow is still held', async ({ page }) => {
        await start(page);
        await page.keyboard.down('a');
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.up('a');
        expect(await page.evaluate(() => keys.left)).toBe(true);
        await page.keyboard.up('ArrowLeft');
        expect(await page.evaluate(() => keys.left)).toBe(false);
    });

    test('a key still held after a fall goes on steering', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => crash());
        await advance(page, 10);
        expect(await page.evaluate(() => runner.x)).toBeGreaterThan(240);
    });

    test('leaving the window or hiding the tab pauses, and lets go of every key', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.keyboard.down('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.right, keys.call])).toEqual(['paused', false, false]);
        await page.evaluate(() => {
            resumeGame();
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('Space held from play does not skip the card', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => clearValley());
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('the Space that starts a valley does not call', async ({ page }) => {
        await page.keyboard.down('Space');
        await advance(page, 2);
        expect(await page.evaluate(() => [state, calls.length])).toEqual(['playing', 0]);
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => state)).toBe('playing');
    });
});

test.describe('window sizes', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 480], [640, 480], [600, 400], [600, 900], [320, 568]]) {
        test(`everything fits at ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                r: canvas.getBoundingClientRect().toJSON(),
                hud: [...document.querySelectorAll('.stat, #strength')].map((el) => el.getBoundingClientRect().toJSON()),
                viewH,
            }));
            for (const stat of m.hud) {
                expect(stat.left).toBeGreaterThanOrEqual(0);
                expect(stat.right).toBeLessThanOrEqual(w);
                expect(stat.bottom).toBeLessThanOrEqual(m.r.top);
            }
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.top).toBeGreaterThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(m.r.width / m.r.height).toBeCloseTo(480 / m.viewH, 1);
            expect(m.viewH).toBeGreaterThanOrEqual(480);
            expect(m.viewH).toBeLessThanOrEqual(760);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.75);
        });
    }

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'canyon-raider-scores': list(5, 4, 3, 2, 1), 'canyon-raider-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
