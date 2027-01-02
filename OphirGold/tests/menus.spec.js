// Keys, cards, high scores, saves and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, finishWith } = require('./helpers');

test.describe('keys', () => {
    test.beforeEach(async ({ page }) => { await open(page); });
    const dir = (page) => page.evaluate(() => keys.right - keys.left);

    test('a key held through a lost life still works', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => { spawnGuard(player.x, player.y); step(0.016); for (let i = 0; i < 100; i++) step(0.016); });
        expect(await page.evaluate(() => lives)).toBe(2);
        expect(await dir(page)).toBe(1);
        await page.keyboard.up('ArrowRight');
        expect(await dir(page)).toBe(0);
    });

    test('letting go of A with Shift down stops the miner', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('a');
        await page.keyboard.down('Shift');
        await page.keyboard.up('A');
        expect(await dir(page)).toBe(0);
    });

    test('a key let go as another character, as Option makes it, still stops the miner', async ({ page }) => {
        await page.keyboard.press('Space');
        const send = (type, key) => page.evaluate(([t, k]) => {
            document.body.dispatchEvent(new KeyboardEvent(t, { key: k, code: 'KeyA', bubbles: true }));
        }, [type, key]);
        await send('keydown', 'a');
        expect(await dir(page)).toBe(-1);
        await send('keyup', 'å');
        expect(await dir(page)).toBe(0);
    });

    test('losing the window pauses and lets go of every key', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.right])).toEqual(['paused', false]);
    });

    test('P pauses and goes on; Space goes on too', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('running');
        await page.keyboard.press('p');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('Space still held when the last life goes does not start again', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('Space');
        await page.evaluate(() => finish('over'));
        await page.keyboard.down('Space'); // the key repeating
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => state)).toBe('over');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.press('Control+p');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        expect(await page.evaluate(() => state)).toBe('idle');
        await page.keyboard.press('Space'); // the focus is on Menu
        await expect(page.locator('#overlay-title')).toHaveText('Ophir Gold');
    });
});

test.describe('high scores', () => {
    const rows = (page) => page.locator('#scores tbody tr');
    const five = JSON.stringify([500, 400, 300, 200, 100].map((score, i) => ({ name: `N${i}`, score, mine: 1 })));

    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Ophir Gold');
    });

    test('a top five score is signed, kept and shown from the menu', async ({ page }) => {
        await open(page, { 'ophir-gold-scores': five });
        await finishWith(page, 350);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(page.locator('#scores .mine')).toHaveText('3Ruth3501');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).nth(2)).toContainText('Ruth');
        await expect(page.getByText('N4')).toHaveCount(0);
    });

    test('a score outside the top five is not asked for a name, nor is nothing', async ({ page }) => {
        await open(page, { 'ophir-gold-scores': five });
        await finishWith(page, 100); // level with the fifth: the older stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await page.evaluate(() => localStorage.clear());
        await finishWith(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is cut to twelve letters and shown as text; an empty one gets a stand-in', async ({ page }) => {
        await open(page);
        await finishWith(page, 50);
        await page.evaluate(() => { document.getElementById('name-input').value = '<b>x</b> and more'; });
        await page.locator('#name-form button').click();
        await expect(rows(page).first()).toContainText('<b>x</b> and');
        await finishWith(page, 60);
        await page.locator('#name-input').fill('   ');
        await page.locator('#name-form button').click();
        await expect(rows(page).first()).toContainText('Miner');
    });

    test('a score left unsigned is kept under the last name, once', async ({ page }) => {
        await open(page, { 'ophir-gold-name': 'Joel' });
        await finishWith(page, 70);
        await expect(page.locator('#name-input')).toHaveValue('Joel');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Joel', score: 70, mine: 1 }]);
    });

    for (const [how, leave] of [
        ['from the pause card', async (page) => { await page.keyboard.press('p'); await page.locator('#btn-home').click(); }],
        ['by closing the page', (page) => page.reload()],
    ]) {
        test(`a game left ${how} keeps its score, once`, async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startGame(1); score = 900; });
            await leave(page);
            expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Miner', score: 900, mine: 2 }]);
            await expect(page.locator('#best')).toHaveText('900');
        });
    }

    /** Phones often drop a hidden page without another word to it. */
    const hide = (page, hidden) => page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { value: h, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    const saves = (page) => page.evaluate(() => ({ ...localStorage }));

    test('a game whose page is dropped while hidden keeps its score, once', async ({ page }) => {
        await open(page, { 'ophir-gold-name': 'Joel' });
        await page.evaluate(() => { startGame(1); score = 900; });
        await hide(page, true);
        const left = await saves(page); // what the phone still has afterwards
        await page.evaluate(() => { startGame(); }); // so that closing this page saves nothing
        await open(page, left);
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Joel', score: 900, mine: 2 }]);
        await expect(page.locator('#best')).toHaveText('900');
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toHaveLength(1);
    });

    test('coming back to a hidden game and finishing it does not list it twice', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startGame(); score = 900; });
        await hide(page, true);
        await hide(page, false);
        await page.evaluate(() => { resumeGame(); score = 1000; finish('over'); });
        await page.waitForTimeout(SETTLE);
        await page.locator('#name-form button').click();
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Miner', score: 1000, mine: 1 }]);
    });

    test('a game open in another tab does not take back mines or the best score', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { // saved by the other tab since this one was opened
            localStorage.setItem('ophir-gold-reached', '6');
            localStorage.setItem('goldrunner-best', '99999');
            startGame();
            goldLeft = 0;
            placePlayer(grid[0].indexOf('S'), 0);
            step(0.016);
        });
        expect(await saves(page)).toMatchObject({ 'ophir-gold-reached': '6', 'goldrunner-best': '99999' });
    });

    test('damaged saves are ignored', async ({ page }) => {
        await open(page, {
            'goldrunner-best': 'lots',
            'ophir-gold-reached': '99',
            'ophir-gold-scores': JSON.stringify([null, 4, { name: 'A', score: -1, mine: 1 }, { name: 'B', score: 5, mine: 77 }, { name: 'C', score: 9, mine: 2 }]),
        });
        await expect(page.locator('#best')).toHaveText('9');
        await expect(page.locator('#picker')).toBeHidden();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'C', score: 9, mine: 2 }]);
        await page.evaluate(() => localStorage.setItem('ophir-gold-scores', '{oops'));
        expect(await page.evaluate(() => loadScores())).toEqual([]);
    });

    test('the game plays and scores with storage blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
        });
        await page.goto(GAME_URL);
        await finishWith(page, 80);
        await page.locator('#name-form button').click();
        await expect(rows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('any screen', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 600], [800, 400], [360, 640], [768, 1024]]) {
        test(`everything fits at ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await page.evaluate(() => startGame());
            await page.waitForTimeout(100);
            const r = await page.evaluate(() => ({
                w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
                c: document.getElementById('canvas').getBoundingClientRect().toJSON(),
            }));
            expect(r.w).toBeLessThanOrEqual(w);
            expect(r.h).toBeLessThanOrEqual(h);
            expect(r.c.width / r.c.height).toBeCloseTo(720 / 420, 1);
            expect(Math.max(r.c.width / w, r.c.height / h)).toBeGreaterThan(0.6);
        });
    }

    test('every card scrolls to its buttons in a short window', async ({ page }) => {
        await page.setViewportSize({ width: 480, height: 260 });
        await open(page, { 'ophir-gold-reached': '12' });
        await page.locator('#btn-start').click(); // Playwright scrolls to it, or fails
        expect(await page.evaluate(() => state)).toBe('running');
    });
});
