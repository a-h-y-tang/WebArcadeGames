// The twelve folds, high scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, advance, finish, playFold } = require('./helpers');

const list = (...scores) => JSON.stringify(scores.map((score, i) => ({ name: `P${i + 1}`, score, fold: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('shepherdssling-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');

test.describe('the twelve folds', () => {
    test('each has its own name, verse and look, and they grow harder', async ({ page }) => {
        await open(page);
        const folds = await page.evaluate(() => FOLDS);
        expect(folds).toHaveLength(12);
        for (const key of ['name', 'verse', 'ref']) expect(new Set(folds.map((f) => f[key])).size).toBe(12);
        expect(new Set(folds.map((f) => f.look.sky.join())).size).toBe(12);
        for (let i = 1; i < 12; i++) {
            expect(folds[i].speed).toBeGreaterThan(folds[i - 1].speed);
            expect(folds[i].every).toBeLessThan(folds[i - 1].every);
            expect(folds[i].count).toBeGreaterThanOrEqual(folds[i - 1].count);
        }
        expect(folds[0].bears + folds[0].lions + folds[0].sway).toBe(0);
    });

    for (let n = 1; n <= 12; n++) {
        test(`fold ${n} can be kept, and with three lives`, async ({ page }) => {
            await open(page);
            const runs = [];
            for (const seed of [11, 222, 3333, 4, 55, 666, 7777, 88]) runs.push(await page.evaluate(playFold, { n, seed }));
            const told = JSON.stringify(runs);
            expect(runs.every((r) => r.cleared), told).toBe(true);
            expect(runs.filter((r) => r.lost < 3).length, told).toBeGreaterThanOrEqual(6);
        });
    }

    test('beasts come within reach of the basket, and exactly as many as the fold says', async ({ page }) => {
        await open(page);
        for (const n of [1, 7, 12]) {
            const r = await page.evaluate((f) => {
                startGame(f);
                const seen = new Set();
                let far = 0;
                for (let i = 0; i < 60 * 90 && toCome > 0; i++) {
                    step(1 / 60);
                    for (const b of beasts) { seen.add(b); far = Math.max(far, BASKET_TOP - b.y, b.y - BASKET_BOTTOM); }
                    while (beasts.some((b) => b.x > 300)) beasts.splice(beasts.findIndex((b) => b.x > 300), 1);
                    rocks.length = 0;
                }
                return [seen.size - fold().count, far <= 0, new Set([...seen].map((b) => b.kind)).size];
            }, n);
            expect(r).toEqual([0, true, n === 1 ? 1 : 3]);
        }
    });

    test('when the last beast is gone comes a card with the verse, then the next fold', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { toCome = 0; });
        await advance(page, 1);
        expect(await page.evaluate(() => [state, reached, score])).toEqual(['cleared', 2, 1000]);
        await expect(page.locator('#overlay-sub')).toContainText('1 Samuel 16:11');
        await expect(page.locator('#overlay-goal')).toContainText('500 more');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, toCome === fold().count, stones.length])).toEqual(['playing', 2, 1000, true, 0]);
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('every fourth fold gives a life, up to five', async ({ page }) => {
        await open(page);
        for (const [n, before, after] of [[1, 3, 3], [4, 3, 4], [8, 5, 5]]) {
            await start(page, n);
            expect(await page.evaluate((l) => { lives = l; clearFold(); return lives; }, before)).toBe(after);
        }
    });

    test('the last fold wins the game', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await page.evaluate(() => { score = 20000; clearFold(); });
        expect(await page.evaluate(() => state)).toBe('over');
        await expect(page.locator('#overlay-title')).toContainText('Hebron');
        await expect(page.locator('#overlay-sub')).toContainText('2 Samuel 5:2');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('folds reached can be started from the menu, and stay open', async ({ page }) => {
        await open(page, { 'shepherdssling-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. Gibeah');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('2. Elah');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // marked disabled: no further
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => level)).toBe(3);
    });

    test('after a game over the same fold is tried again, from nothing', async ({ page }) => {
        await open(page);
        await start(page, 5);
        await finish(page, 0);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['playing', 5, 0, 3]);
    });
});

test.describe('high scores', () => {
    test('the best score is on the high scores card, for screens with no room for it above', async ({ page }) => {
        await open(page, { 'pooyan-best': '43210' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-score')).toHaveText('Best 43210');
    });

    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText("Shepherd's Sling");
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'shepherdssling-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, fold: 1 }, { name: 'Miriam', score: 500, fold: 3 }, { name: 'P2', score: 300, fold: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'shepherdssling-scores': list(900, 800, 700, 600, 500) });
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
                if (s === 'cleared') { unhurt = false; score = 200; clearFold(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, fold: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'shepherdssling-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, fold: 1 }]);
    });

    test('keys held from play do not end up in the name', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('s');
        await finish(page, 500);
        await page.keyboard.down('s'); // a repeat
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('s');
        await page.keyboard.type('Dan p');
        await expect(page.locator('#name-input')).toHaveValue('Dan p');
    });
});

test.describe('saves', () => {
    test('a best score from the endless game still counts, and a lower one leaves it', async ({ page }) => {
        await open(page, { 'pooyan-best': '4820' });
        await expect(page.locator('#best')).toHaveText('4820');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('4820');
    });

    test('what another tab has saved is never lowered', async ({ page }) => {
        await open(page);
        const r = await page.evaluate(() => {
            store.set(REACHED_KEY, 6);
            store.set(BEST_KEY, 10000);
            startGame();
            clearFold();
            return [store.get(REACHED_KEY), store.get(BEST_KEY), reached, best];
        });
        expect(r).toEqual(['6', '10000', 6, 10000]);
    });

    const hide = (page, hidden) => page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { value: h, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);

    /** What a phone leaves behind when it kills a tab: the saves as they are, and no pagehide. */
    async function killed(page) {
        const items = await page.evaluate(() => ({ ...localStorage }));
        const next = await page.context().browser().newPage();
        await open(next, items);
        return next;
    }

    for (const ended of [false, true]) {
        test(`a score is kept if a phone kills the hidden tab (${ended ? 'waiting for a name' : 'halfway'})`, async ({ page }) => {
            await open(page, { 'shepherdssling-name': 'Ruth' });
            await start(page, 2);
            await page.evaluate((e) => { score = 5000; if (e) endGame(); }, ended);
            await hide(page, true);
            const next = await killed(page);
            expect(await savedScores(next)).toEqual([{ name: 'Ruth', score: 5000, fold: 2 }]);
            await next.reload();
            expect(await savedScores(next)).toHaveLength(1);
            await next.close();
        });
    }

    test('coming back to the tab and finishing saves the score once', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 300; });
        await hide(page, true);
        await hide(page, false);
        await finish(page, 700);
        await page.locator('#name-form button').click();
        await page.reload();
        expect((await savedScores(page)).map((s) => s.score)).toEqual([700]);
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'pooyan-best': 'lots', 'shepherdssling-reached': '99.5',
            'shepherdssling-pending': '{"score":"many"}',
            'shepherdssling-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"fold":2},{"name":"No","score":5,"fold":77}]',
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

    test('letting go of W keeps riding while the arrow is still held', async ({ page }) => {
        await start(page);
        await page.keyboard.down('w');
        await page.keyboard.down('ArrowUp');
        await page.keyboard.up('w');
        expect(await page.evaluate(() => keys.up)).toBe(true);
        await page.keyboard.up('ArrowUp');
        expect(await page.evaluate(() => keys.up)).toBe(false);
    });

    test('Shift pressed or let go with W does not leave the basket riding', async ({ page }) => {
        await start(page);
        await page.keyboard.down('w');
        await page.keyboard.down('Shift');
        await page.keyboard.up('W');
        await page.keyboard.up('Shift');
        expect(await page.evaluate(() => keys.up)).toBe(false);
    });

    test('a key still held after a life is lost goes on riding', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowDown');
        await page.evaluate(() => loseLife('rock'));
        await advance(page, 100);
        expect(await page.evaluate(() => basket.y)).toBeGreaterThan(245);
    });

    test('leaving the window or hiding the tab pauses, and lets go of every key', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowDown');
        await page.keyboard.down('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.down, keys.sling])).toEqual(['paused', false, false]);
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
        await page.evaluate(() => clearFold());
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('the Space that starts a fold does not sling a stone', async ({ page }) => {
        await page.keyboard.down('Space');
        await advance(page, 2);
        expect(await page.evaluate(() => [state, stones.length])).toEqual(['playing', 0]);
    });

    test('the arrows ride the basket only in play, and can scroll a tall card', async ({ page }) => {
        const taken = () => page.evaluate(() => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })));
        expect(await taken()).toBe(false);
        await start(page);
        expect(await taken()).toBe(true);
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
                hud: [...document.querySelectorAll('.stat')].map((el) => el.getBoundingClientRect().toJSON()),
            }));
            for (const stat of m.hud) {
                expect(stat.left).toBeGreaterThanOrEqual(0);
                expect(stat.right).toBeLessThanOrEqual(w);
                expect(stat.bottom).toBeLessThanOrEqual(m.r.top);
            }
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.top).toBeGreaterThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(m.r.width / m.r.height).toBeCloseTo(4 / 3, 1);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.75);
        });
    }

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'shepherdssling-scores': list(5, 4, 3, 2, 1), 'shepherdssling-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
