// High scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, advance, finish } = require('./helpers');

const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, city: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('chariot-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');

test.describe('the top five', () => {
    test('can be read from the menu, even when empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Chariot of Fire');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'chariot-scores': list(900, 300) });
        await start(page, [], 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toHaveText('2Miriam5003');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, city: 1 }, { name: 'Miriam', score: 500, city: 3 }, { name: 'P2', score: 300, city: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'chariot-scores': list(900, 800, 700, 600, 500) });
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
                if (s === 'cleared') { score = -1300; finishCity(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, city: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'chariot-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, city: 1 }]);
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
    test('a best score from the old game still counts, and a lower one leaves it', async ({ page }) => {
        await open(page, { 'zaxxon-best': '4820' });
        await expect(page.locator('#best')).toHaveText('4820');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('4820');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'chariot-best': 'lots', 'chariot-reached': '99.5',
            'chariot-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"city":2},{"name":"No","score":5,"city":77}]',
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
            localStorage.setItem('chariot-reached', '6'); // the other tab
            localStorage.setItem('chariot-best', '14000');
            finishCity();
        });
        expect(await page.evaluate(() => [localStorage.getItem('chariot-reached'), localStorage.getItem('chariot-best'), reached, best]))
            .toEqual(['6', '14000', 6, 14000]);
    });

    test('the best score is saved as soon as the page is hidden', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 5000; window.dispatchEvent(new Event('blur')); });
        expect(await page.evaluate(() => localStorage.getItem('chariot-best'))).toBe('5000');
    });
});

test.describe('the page in motion', () => {
    test('the frame loop moves the game and paints it', async ({ page }) => {
        await open(page);
        await start(page);
        const shot = () => page.evaluate(() => canvas.toDataURL());
        await page.evaluate(() => { invuln = 0; keys.right = true; autoStep = true; });
        const [x, before] = [await page.evaluate(() => chariot.x), await shot()];
        await expect.poll(() => page.evaluate((from) => chariot.x - from, x)).toBeGreaterThan(50);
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

test.describe('keys', () => {
    test.beforeEach(({ page }) => open(page));

    test('letting go of W keeps climbing while the arrow is still held', async ({ page }) => {
        await start(page);
        await page.keyboard.down('w');
        await page.keyboard.down('ArrowUp');
        await page.keyboard.up('w');
        expect(await page.evaluate(() => keys.up)).toBe(true);
        await page.keyboard.up('ArrowUp');
        expect(await page.evaluate(() => keys.up)).toBe(false);
    });

    test('leaving the window or hiding the tab pauses, and lets go of every key', async ({ page }) => {
        await start(page);
        for (const k of ['ArrowRight', 'Space']) await page.keyboard.down(k);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.right, keys.fire])).toEqual(['paused', false, false]);
        await page.evaluate(() => {
            resumeGame();
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('Enter on the way does not start the game again', async ({ page }) => {
        await start(page, [], 3);
        await page.evaluate(() => { score = 300; });
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [state, level, score])).toEqual(['playing', 3, 300]);
    });

    test('Space held from play does not skip the card', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => finishCity());
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('the Space that starts a city throws no fire', async ({ page }) => {
        await page.keyboard.down('Space');
        await advance(page, 2);
        expect(await page.evaluate(() => [state, flames.length])).toEqual(['playing', 0]);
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
        expect(await page.evaluate(() => [state, keys.right, keys.down])).toEqual(['playing', false, false]);
    });
});

test.describe('a finger on the board', () => {
    const finger = (page, type, x, y) => page.evaluate(([name, clientX, clientY]) => {
        canvas.dispatchEvent(new PointerEvent(name, { pointerId: 7, pointerType: 'touch', clientX, clientY, bubbles: true }));
    }, [type, x, y]);

    test.beforeEach(async ({ page }) => {
        await open(page);
        await start(page);
        await finger(page, 'pointerdown', 300, 300);
    });

    test('moved while the game is paused does not throw the chariot about after', async ({ page }) => {
        await page.evaluate(() => pauseGame());
        await finger(page, 'pointermove', 380, 200);
        await page.evaluate(() => resumeGame());
        await finger(page, 'pointermove', 381, 200);
        expect(await page.evaluate(() => steer.x - chariot.x)).toBeLessThan(3);
    });

    test('still steers after a crash, from where the chariot then is', async ({ page }) => {
        await finger(page, 'pointermove', 340, 300);
        await page.evaluate(() => crash('Test'));
        expect(await page.evaluate(() => steer)).toBe(null);
        await finger(page, 'pointermove', 339, 300);
        expect(await page.evaluate(() => Math.abs(steer.x - 100))).toBeLessThan(3);
    });

    test('a second finger on the board changes nothing', async ({ page }) => {
        await page.evaluate(() => canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 8, pointerType: 'touch', clientX: 400, clientY: 300 })));
        expect(await page.evaluate(() => steer)).toBe(null);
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
            expect(m.r.width / m.r.height).toBeCloseTo(480 / 640, 1);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.7);
        });
    }

    for (const w of [320, 344, 360, 390]) {
        test(`large scores still fit ${w} across`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: 640 });
            await open(page, { 'chariot-best': '234567' });
            await start(page, [], 12);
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
        await open(page, { 'chariot-scores': list(5, 4, 3, 2, 1), 'chariot-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
