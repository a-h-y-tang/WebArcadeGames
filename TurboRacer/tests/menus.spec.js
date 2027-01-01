// Menus, high scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, start, advance, finish } = require('./helpers');

const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, place: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('rejoicing-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');
const stateNow = (page) => page.evaluate(() => state);

test.describe('the menu', () => {
    test('names the game, its verse and its goal', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('On His Way Rejoicing');
        await expect(page.locator('#overlay-title')).toHaveText('On His Way Rejoicing');
        await expect(page.locator('#overlay-sub')).toContainText('he went on his way rejoicing.');
        await expect(page.locator('#picker')).toBeHidden();
    });

    for (const key of ['Space', 'Enter', 'ArrowUp', 'w']) {
        test(`${key} starts the drive`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            expect(await page.evaluate(() => [state, level, lives, score])).toEqual(['playing', 1, 3, 0]);
            await expect(page.locator('#overlay')).toBeHidden();
        });
    }

    test('a stretch once reached can be started from', async ({ page }) => {
        await open(page, { 'rejoicing-reached': '4' });
        await expect(page.locator('#pick-name')).toHaveText('4. Tahpanhes');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toHaveText('4. Tahpanhes');
        await page.keyboard.press('ArrowLeft');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText('2. The River of Egypt');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('a stretch reached in play is still open after a reload', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { gone = PLACES[0].dist; step(1); });
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. The River of Egypt');
    });
});

test.describe('the top five', () => {
    test('can be read from the menu, even when empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('On His Way Rejoicing');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'rejoicing-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Lydia');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toHaveText('2Lydia5003');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, place: 1 }, { name: 'Lydia', score: 500, place: 3 }, { name: 'P2', score: 300, place: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Lydia');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'rejoicing-scores': list(900, 800, 700, 600, 500) });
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

    for (const where of ['over', 'paused', 'playing']) {
        test(`the score is kept when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, place: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    for (const button of ['#btn-home', '#btn-again']) {
        test(`a drive left from the pause card by ${button} is kept once, under the last name`, async ({ page }) => {
            await open(page, { 'rejoicing-name': 'Ruth' });
            await start(page);
            await page.evaluate(() => { score = 440; pauseGame(); });
            await page.locator(button).click();
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, place: 1 }]);
        });
    }

    test('keys held from play do not end up in the name', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('d');
        await finish(page, 500);
        await page.keyboard.down('d'); // a repeat
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('d');
        await page.keyboard.type('Dora rp');
        await expect(page.locator('#name-input')).toHaveValue('Dora rp');
    });
});

test.describe('saves', () => {
    test('a best score from Turbo Racer still counts, and a lower one leaves it', async ({ page }) => {
        await open(page, { turboRacerBest: '4820' });
        await expect(page.locator('#best')).toHaveText('4820');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('4820');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'rejoicing-best': 'lots', 'rejoicing-reached': '99.5',
            'rejoicing-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"place":2},{"name":"No","score":5,"place":77}]',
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

    test('a second tab does not wipe out what the first has saved', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => {
            localStorage.setItem('rejoicing-reached', '6'); // the other tab
            localStorage.setItem('rejoicing-best', '4000');
            gone = PLACES[0].dist;
            step(1);
            endGame();
        });
        expect(await page.evaluate(() => [localStorage.getItem('rejoicing-reached'), localStorage.getItem('rejoicing-best'), reached, best]))
            .toEqual(['6', '4000', 6, 4000]);
    });

    const hide = (page) => page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    });

    test('a page the browser throws away while hidden has its score in the list when it is back', async ({ page }) => {
        await open(page, { 'rejoicing-name': 'Ruth' });
        await start(page, 2);
        await page.evaluate(() => { score = 900; });
        await hide(page);
        // Thrown away: no pagehide reaches the game.
        await page.evaluate(() => window.addEventListener('pagehide', (e) => e.stopImmediatePropagation(), { capture: true }));
        await page.evaluate(() => { state = 'idle'; });
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 900, place: 2 }]);
        await page.reload();
        expect(await savedScores(page)).toHaveLength(1);
    });

    test('a drive hidden and then gone on with is in the list once', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 400; });
        await hide(page);
        await page.evaluate(() => resumeGame());
        await finish(page, 600);
        await hide(page);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await hide(page);
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 600, place: 1 }]);
    });

    test('the best score is saved as soon as the page is hidden', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 900; window.dispatchEvent(new Event('blur')); });
        expect(await page.evaluate(() => localStorage.getItem('rejoicing-best'))).toBe('900');
        await expect(page.locator('#best')).toHaveText('900');
    });
});

test.describe('the page in motion', () => {
    test('the frame loop moves the game and paints it', async ({ page }) => {
        await open(page);
        await start(page);
        const shot = () => page.evaluate(() => canvas.toDataURL());
        const before = await shot();
        await page.evaluate(() => { keys.right = true; autoStep = true; });
        await expect.poll(() => page.evaluate(() => player.x)).toBeGreaterThan(220);
        expect(await shot()).not.toBe(before);
    });

    test('the half second after a game ends ignores every press', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => {
            score = 300;
            endGame();
            btnStart.click();
            btnHome.click();
            btnAgain.click();
            nameForm.requestSubmit();
            document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }));
        });
        expect(await stateNow(page)).toBe('over');
        await expect(page.locator('#name-form')).toBeVisible();
    });
});

test.describe('keys and buttons', () => {
    test.beforeEach(({ page }) => open(page));

    test('P and the button pause, the card has the verse, and P goes on', async ({ page }) => {
        await start(page, 3);
        await page.keyboard.press('p');
        expect(await stateNow(page)).toBe('paused');
        await expect(page.locator('#overlay-score')).toHaveText('3. The Way to Shur');
        await expect(page.locator('#overlay-goal')).toContainText('fountain of water');
        const before = await page.evaluate(() => distance);
        await advance(page, 300);
        expect(await page.evaluate(() => distance)).toBe(before);
        await page.keyboard.press('p');
        expect(await stateNow(page)).toBe('playing');
        await page.locator('#btn-pause').click();
        expect(await stateNow(page)).toBe('paused');
        await page.keyboard.press('Space');
        expect(await stateNow(page)).toBe('playing');
    });

    test('R and Start again begin the drive afresh where it began', async ({ page }) => {
        for (const how of ['key', 'button']) {
            await start(page, 2);
            await page.evaluate(() => { gone = PLACES[1].dist; step(1); lives = 1; });
            if (how === 'key') await page.keyboard.press('r');
            else {
                await page.keyboard.press('p');
                await page.locator('#btn-again').click();
            }
            expect(await page.evaluate(() => [state, level, lives, score])).toEqual(['playing', 2, 3, 0]);
        }
    });

    test('Try Again goes back to the stretch the drive ended on', async ({ page }) => {
        await start(page, 4);
        await finish(page, 0);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 4]);
    });

    test('a steering key tapped as the drive ends does not start another', async ({ page }) => {
        await start(page);
        await finish(page, 0);
        await page.keyboard.press('ArrowLeft');
        expect(await stateNow(page)).toBe('over');
    });

    test('a key held through a knock goes on steering', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => knock());
        await advance(page, 100);
        expect(await page.evaluate(() => player.x)).toBeGreaterThan(200);
    });

    test('letting go of A keeps steering while the arrow is still held', async ({ page }) => {
        await start(page);
        await page.keyboard.down('a');
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.up('a');
        expect(await page.evaluate(() => keys.left)).toBe(true);
        await page.keyboard.up('ArrowLeft');
        expect(await page.evaluate(() => keys.left)).toBe(false);
    });

    test('leaving the window or hiding the tab pauses, and lets go of every key', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.right])).toEqual(['paused', false]);
        await page.evaluate(() => {
            resumeGame();
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await stateNow(page)).toBe('paused');
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        expect(await stateNow(page)).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
    });

    test('a name typed outside its box starts nothing', async ({ page }) => {
        await start(page);
        await finish(page, 300);
        await page.locator('#overlay-title').click();
        await page.keyboard.type('Ruthwr');
        expect(await stateNow(page)).toBe('over');
        await expect(page.locator('#name-input')).toHaveValue('Ruthwr');
    });

    test('a steering key held on the menu steers once the drive starts', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await page.keyboard.press('Space');
        await advance(page, 100);
        expect(await page.evaluate(() => player.x)).toBeGreaterThan(200);
    });

    test('Tab does not reach what the card covers', async ({ page }) => {
        await page.keyboard.press('Tab');
        await expect(page.locator('#btn-start')).toBeFocused();
        await expect(page.locator('#btn-pause')).toBeDisabled();
        await start(page);
        await expect(page.locator('#btn-pause')).toBeEnabled();
    });

    test('a browser without roundRect draws the game all the same', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { delete CanvasRenderingContext2D.prototype.roundRect; draw(); });
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            score = 9;
            for (const key of ['p', 'd', 'r']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }));
        });
        expect(await page.evaluate(() => [state, keys.right, score])).toEqual(['playing', false, 9]);
    });

    test('a second finger on the board changes nothing', async ({ page }) => {
        await start(page);
        const finger = (type, id, x) => page.evaluate(([t, pointerId, clientX]) => canvas.dispatchEvent(
            new PointerEvent(t, { pointerId, pointerType: 'touch', clientX, clientY: 300, bubbles: true }),
        ), [type, id, x]);
        const { x, width } = await page.locator('#canvas').boundingBox();
        await finger('pointerdown', 7, x + width / 4);
        await finger('pointerdown', 8, x + width * 0.9);
        await finger('pointerup', 8, x + width * 0.9);
        expect(await page.evaluate(() => Math.round(steer))).toBe(100);
        await finger('pointerup', 7, x);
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
                hud: [...document.querySelectorAll('.hud > *')].map((el) => el.getBoundingClientRect().toJSON()),
            }));
            for (const stat of m.hud) {
                expect(stat.left).toBeGreaterThanOrEqual(0);
                expect(stat.right).toBeLessThanOrEqual(w);
                expect(stat.bottom).toBeLessThanOrEqual(m.r.top);
            }
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.top).toBeGreaterThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(m.r.width / m.r.height).toBeCloseTo(400 / 600, 1);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.7);
        });
    }

    for (const w of [320, 344, 360, 390]) {
        test(`large scores still fit ${w} across`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: 640 });
            await open(page, { 'rejoicing-best': '23456' });
            await start(page, 12);
            await page.evaluate(() => { score = 12345; updateHud(); });
            const r = await page.evaluate(() => [document.documentElement.scrollWidth,
                document.querySelector('.hud').lastElementChild.getBoundingClientRect().right]);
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

    test('a resize leaves the drive as it was', async ({ page }) => {
        await open(page);
        await start(page);
        await advance(page, 500);
        const now = () => page.evaluate(() => [player.x, distance, score, state]);
        const before = await now();
        await page.setViewportSize({ width: 420, height: 740 });
        await page.waitForTimeout(100);
        expect(await now()).toEqual(before);
    });

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'rejoicing-scores': list(5, 4, 3, 2, 1), 'rejoicing-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
