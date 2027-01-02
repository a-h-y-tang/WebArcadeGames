// High scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, advance, finish } = require('./helpers');

const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, hill: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ski-slalom-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');

test.describe('the top five', () => {
    test('can be read from the menu, even when empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Ski Slalom');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'ski-slalom-scores': list(900, 300) });
        await start(page, { n: 3 });
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toHaveText('2Miriam5003');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, hill: 1 }, { name: 'Miriam', score: 500, hill: 3 }, { name: 'P2', score: 300, hill: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'ski-slalom-scores': list(900, 800, 700, 600, 500) });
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

    for (const where of ['over', 'cleared', 'paused', 'running']) {
        test(`the score is kept when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
                if (s === 'cleared') { score = 200; tally.missed = 1; tally.time = 99; finishHill(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, hill: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'ski-slalom-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, hill: 1 }]);
    });

    test('keys held from play do not end up in the name', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('d');
        await finish(page, 500);
        await page.keyboard.down('d'); // a repeat
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('d');
        await page.keyboard.type('Dab xp');
        await expect(page.locator('#name-input')).toHaveValue('Dab xp');
    });
});

test.describe('saves', () => {
    test('a best score from before the top five still counts, and a lower one leaves it', async ({ page }) => {
        await open(page, { 'ski-slalom-best': '4820' });
        await expect(page.locator('#best')).toHaveText('4820');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('4820');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'ski-slalom-best': 'lots', 'ski-slalom-reached': '99.5',
            'ski-slalom-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"hill":2},{"name":"No","score":5,"hill":77}]',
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

test.describe('two tabs, and a page that is closed for you', () => {
    test('a second tab does not wipe out what the first has saved', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => {
            localStorage.setItem('ski-slalom-reached', '6'); // the other tab
            localStorage.setItem('ski-slalom-best', '14000');
            finishHill();
        });
        expect(await page.evaluate(() => [localStorage.getItem('ski-slalom-reached'), localStorage.getItem('ski-slalom-best'), reached, best]))
            .toEqual(['6', '14000', 6, 14000]);
    });

    test('the best score is saved as soon as the page is hidden', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 5000; window.dispatchEvent(new Event('blur')); });
        expect(await page.evaluate(() => localStorage.getItem('ski-slalom-best'))).toBe('5000');
    });
});

test.describe('the page in motion', () => {
    test('the frame loop moves the game and paints it', async ({ page }) => {
        await open(page);
        await start(page);
        const shot = () => page.evaluate(() => canvas.toDataURL());
        const before = await shot();
        await page.evaluate(() => { autoStep = true; });
        await expect.poll(() => page.evaluate(() => skier.y)).toBeGreaterThan(30);
        expect(await shot()).not.toBe(before);
    });

    test('the half second after a game ends ignores every press', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 300; endGame(); });
        await page.evaluate(() => {
            btnStart.click();
            btnHome.click();
            nameForm.requestSubmit();
        });
        expect(await page.evaluate(() => state)).toBe('over');
        await expect(page.locator('#name-form')).toBeVisible();
    });
});

test.describe('the hill picker', () => {
    test('is hidden until a second hill is open, then starts from any that are', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
        await open(page, { 'ski-slalom-reached': '3' });
        await expect(page.locator('#pick-name')).toContainText('3. ');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toContainText('2. ');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // no further than the third
        await expect(page.locator('#pick-name')).toContainText('3. ');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 3]);
    });
});

test.describe('keys', () => {
    test.beforeEach(({ page }) => open(page));

    test('letting go of D goes on carving while the arrow is still held', async ({ page }) => {
        await start(page);
        await page.keyboard.down('d');
        await page.keyboard.down('ArrowRight');
        await page.keyboard.up('d');
        expect(await page.evaluate(() => keys.right)).toBe(true);
        await page.keyboard.up('ArrowRight');
        expect(await page.evaluate(() => keys.right)).toBe(false);
    });

    test('P pauses and goes on, and nothing moves in between', async ({ page }) => {
        await start(page);
        await advance(page, 0.5);
        await page.keyboard.press('p');
        const y = await page.evaluate(() => skier.y);
        await advance(page, 1);
        expect(await page.evaluate(() => [state, skier.y])).toEqual(['paused', y]);
        await expect(page.locator('#btn-start')).toHaveText('Resume');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('leaving the window or hiding the tab pauses, and lets go of every key', async ({ page }) => {
        await start(page);
        for (const k of ['ArrowRight', 'ArrowDown']) await page.keyboard.down(k);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.right, keys.tuck])).toEqual(['paused', false, false]);
        await page.evaluate(() => {
            resumeGame();
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('a key held when a hill begins is still held', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => finishHill());
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        await advance(page, 0.2);
        expect(await page.evaluate(() => skier.x)).toBeGreaterThan(310);
    });

    test('Enter and Space on the way do not start the game again', async ({ page }) => {
        await start(page, { n: 3 });
        await page.evaluate(() => { score = 300; });
        await page.keyboard.press('Enter');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score])).toEqual(['running', 3, 300]);
    });

    test('Space held from play does not skip the card', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => finishHill());
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            for (const key of ['p', 'd', 's']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }));
        });
        expect(await page.evaluate(() => [state, keys.right, keys.tuck])).toEqual(['running', false, false]);
    });
});

test.describe('the mouse', () => {
    /** Moves the mouse to this x on the hill, 0 to 600. */
    const point = async (page, x) => {
        const r = await page.locator('#canvas').boundingBox();
        await page.mouse.move(r.x + (x / 600) * r.width, r.y + r.height / 2);
    };

    test.beforeEach(async ({ page }) => {
        await open(page);
        await start(page);
    });

    test('is what the skier makes for, and the button tucks', async ({ page }) => {
        await point(page, 400);
        await page.mouse.down();
        expect(await page.evaluate(() => tucking())).toBe(true);
        await advance(page, 1);
        expect(await page.evaluate(() => Math.abs(skier.x - 400))).toBeLessThan(5);
        await page.mouse.up();
        expect(await page.evaluate(() => tucking())).toBe(false);
    });

    test('let go of outside the board ends the tuck', async ({ page }) => {
        await point(page, 400);
        await page.mouse.down();
        await page.mouse.move(2, 2);
        await page.mouse.up();
        expect(await page.evaluate(() => tucking())).toBe(false);
    });

    test('knocked while a key is held does not take over', async ({ page }) => {
        await page.keyboard.down('ArrowLeft');
        await point(page, 500);
        await advance(page, 0.5);
        expect(await page.evaluate(() => skier.x)).toBeLessThan(200);
        await page.keyboard.up('ArrowLeft');
        const x = await page.evaluate(() => skier.x);
        await advance(page, 0.5);
        expect(await page.evaluate(() => skier.x)).toBe(x); // until it moves again
        await point(page, 480);
        await advance(page, 0.2);
        expect(await page.evaluate(() => skier.x)).toBeGreaterThan(x);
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
            // From one and a half times as wide as it is high, to the other way about.
            expect(m.r.width / m.r.height).toBeGreaterThan(0.64);
            expect(m.r.width / m.r.height).toBeLessThan(1.53);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.7);
        });
    }

    for (const w of [320, 344, 360, 390]) {
        test(`large scores still fit ${w} across`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: 640 });
            await open(page, { 'ski-slalom-best': '234567' });
            await start(page, { n: 12 });
            await page.evaluate(() => { score = 123450; updateHud(); });
            const r = await page.evaluate(() => [document.documentElement.scrollWidth,
                document.getElementById('best').getBoundingClientRect().right]);
            expect(Math.max(...r)).toBeLessThanOrEqual(w);
        });
    }

    test('the board is drawn with the screen\'s own pixels', async ({ browser }) => {
        const page = await browser.newPage({ deviceScaleFactor: 2 });
        await open(page);
        const [pixels, shown] = await page.evaluate(() => [canvas.width, canvas.getBoundingClientRect().width]);
        expect(pixels).toBe(Math.round(shown * 2));
        await page.close();
    });

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'ski-slalom-scores': list(5, 4, 3, 2, 1), 'ski-slalom-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
