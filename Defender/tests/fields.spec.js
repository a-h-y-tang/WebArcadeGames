// The twelve fields, high scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, advance, finish, keepField } = require('./helpers');

const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, field: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('defender-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');

test.describe('the twelve fields', () => {
    test.beforeEach(({ page }) => open(page));

    test('each has its own name, verse and hills, and they get harder', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS);
        expect(fields.length).toBe(12);
        for (const key of ['name', 'ref', 'seed']) expect(new Set(fields.map((f) => f[key])).size, key).toBe(12);
        fields.slice(1).forEach((f, i) => {
            expect(f.winds).toBeGreaterThan(fields[i].winds);
            expect(f.pace).toBeGreaterThan(fields[i].pace);
        });
    });

    test('each opens with ten sheaves apart, and no whirlwind near the crane', async ({ page }) => {
        const r = await page.evaluate(() => FIELDS.flatMap((f, i) => {
            startGame(i + 1);
            const xs = sheaves.map((s) => s.x).sort((a, b) => a - b);
            const gaps = xs.map((x, k) => (k ? x - xs[k - 1] : x + WORLD_W - xs[9]));
            const near = Math.min(...winds.map((w) => Math.abs(worldDx(crane.x, w.x))));
            return [Math.min(...gaps) >= 35 && near >= 240 && winds.length === f.first && toCome === f.winds - f.first];
        }));
        expect(r).toEqual(Array(12).fill(true));
    });

    test('the rest of the whirlwinds blow in over time, out of sight, and at once if the sky is clear', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(4);
            crane.safe = 1e9;
            const { first, winds: all, every } = field();
            const out = [];
            for (let i = 0; i < every * 60 + 1; i++) step(1 / 60);
            out.push(winds.length === first + 1, toCome === all - first - 1, Math.abs(worldDx(crane.x, winds.at(-1).x)) >= 620);
            winds.length = 0;
            step(1 / 60);
            out.push(winds.length, state);
            stripped = true;
            winds.length = 0;
            step(1 / 60);
            out.push(winds[0].storm); // nothing is left to lift
            return out;
        });
        expect(r).toEqual([true, true, true, 1, 'playing', true]);
    });

    for (let n = 1; n <= 12; n++) {
        test(`a careful player can keep field ${n} with three cranes`, async ({ page }) => {
            test.setTimeout(40_000);
            const runs = [];
            for (const seed of [1, 2, 3, 4, 5]) runs.push(await page.evaluate(keepField, { n, seed }));
            const good = runs.filter((r) => r.cleared && r.lost <= 2 && r.kept > 0).length;
            expect(good, JSON.stringify(runs)).toBeGreaterThanOrEqual(n < 5 ? 5 : 3);
            for (const r of runs) expect(r.seconds).toBeGreaterThan(18); // a field is not over in a moment
        });
    }

    test('someone who does nothing loses the field', async ({ page }) => {
        const r = await page.evaluate(keepField, { n: 1, idle: true });
        expect(r.cleared).toBe(false);
        expect(r.lost).toBeGreaterThan(3);
    });

    test('ends a moment after the last whirlwind, and pays 100 a field for each sheaf', async ({ page }) => {
        await start(page, 2);
        await page.evaluate(() => { winds.length = 0; score = 50; loseSheaf(sheaves[0]); });
        await advance(page, 100);
        expect(await page.evaluate(() => state)).toBe('playing');
        await advance(page, 30);
        expect(await page.evaluate(() => [state, score, reached])).toEqual(['cleared', 50 + 2 * 9 * 100, 3]);
        await expect(page.locator('#overlay-goal')).toContainText('9 sheaves');
    });

    test('waits for a falling sheaf, and sets down one the crane still holds', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            winds.length = 0;
            sheaves[0].state = 'held';
            clearIn = 0.001;
            dropSheaf(sheaves[1], 30);
            sheaves[1].x = wrapX(crane.x + 900);
            step(1 / 60);
            const out = [state];
            for (let i = 0; i < 400 && state === 'playing'; i++) step(1 / 60);
            return [...out, state, sheaves[0].state, sheaves[1].state, score];
        });
        expect(r).toEqual(['playing', 'cleared', 'standing', 'lost', 500 + 900]);
    });

    test('goes on to the next with a calm more, up to six, and a crane more every fourth field', async ({ page }) => {
        await start(page, 3);
        await page.evaluate(() => { score = 500; lives = 2; calms = 6; finishField(); });
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, lives, calms, sheavesLeft()])).toEqual(['playing', 4, 3500, 2, 6, 10]);
        await page.evaluate(() => { calms = 1; finishField(); });
        expect(await page.evaluate(() => [lives, calms])).toEqual([3, 2]);
        await expect(page.locator('#overlay-goal')).toContainText('crane more');
    });

    test('the twelfth finishes the game', async ({ page }) => {
        await open(page, { 'defender-reached': '12' });
        await start(page, 12);
        await page.evaluate(() => { score = 9000; finishField(); });
        expect(await page.evaluate(() => [state, won, reached])).toEqual(['over', true, 12]);
        await expect(page.locator('#overlay-title')).toHaveText('The harvest is home!');
        await expect(page.locator('#overlay-sub')).toContainText('Psalm 126:6');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('fields reached can be chosen, by button or arrow key, and are remembered', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await open(page, { 'defender-reached': '3' });
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft'); // no further than the first
        await expect(page.locator('#pick-name')).toContainText('1.');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('an earlier field does not take back later ones, and the menu offers the next', async ({ page }) => {
        await open(page, { 'defender-reached': '7' });
        await start(page, 2);
        await page.evaluate(() => finishField());
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click();
        expect(await page.evaluate(() => [reached, loadReached(), pick])).toEqual([7, 7, 3]);
    });

    test('Play Again after the twelfth goes back to the first', async ({ page }) => {
        await start(page, 12);
        await page.evaluate(() => finishField());
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score, won])).toEqual(['playing', 1, 0, false]);
    });

    test('the two seconds start again with each field and each wind', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            clearIn = 0.1;
            step(1 / 60); // the one far wind is still there
            const again = clearIn;
            clearIn = 0;
            startGame(2);
            return [again, clearIn];
        });
        expect(r).toEqual([2, 2]);
    });

    test('after a game over the same field is tried again, from nothing', async ({ page }) => {
        await start(page, 5);
        await finish(page, 0);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['playing', 5, 0, 3]);
    });
});

test.describe('the top five', () => {
    test('can be read from the menu, even when empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Bringing in the Sheaves');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'defender-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, field: 1 }, { name: 'Miriam', score: 500, field: 3 }, { name: 'P2', score: 300, field: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'defender-scores': list(900, 800, 700, 600, 500) });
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
                if (s === 'cleared') { score = -300; finishField(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, field: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'defender-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, field: 1 }]);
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
        await open(page, { 'defender-best': '4820' });
        await expect(page.locator('#best')).toHaveText('4820');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('4820');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'defender-best': 'lots', 'defender-reached': '99.5',
            'defender-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"field":2},{"name":"No","score":5,"field":77}]',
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
            localStorage.setItem('defender-reached', '6'); // the other tab
            localStorage.setItem('defender-best', '14000');
            finishField();
        });
        expect(await page.evaluate(() => [localStorage.getItem('defender-reached'), localStorage.getItem('defender-best'), reached, best]))
            .toEqual(['6', '14000', 6, 14000]);
    });

    test('the best score is saved as soon as the page is hidden', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 5000; window.dispatchEvent(new Event('blur')); });
        expect(await page.evaluate(() => localStorage.getItem('defender-best'))).toBe('5000');
    });
});

test.describe('the page in motion', () => {
    test('the frame loop moves the game and paints it', async ({ page }) => {
        await open(page);
        await start(page);
        const shot = () => page.evaluate(() => canvas.toDataURL());
        await page.evaluate(() => { crane.safe = 0; keys.right = true; autoStep = true; });
        const [x, before] = [await page.evaluate(() => crane.x), await shot()];
        await expect.poll(() => page.evaluate((from) => worldDx(from, crane.x), x)).toBeGreaterThan(50);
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
        expect(await page.evaluate(() => [state, keys.right, keys.gust])).toEqual(['paused', false, false]);
        await page.evaluate(() => {
            resumeGame();
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('Enter in the air does not start the game again', async ({ page }) => {
        await start(page, 3);
        await page.evaluate(() => { score = 300; });
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [state, level, score])).toEqual(['playing', 3, 300]);
    });

    test('Space held from play does not skip the card', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => finishField());
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('the Space that starts a field is not a gust', async ({ page }) => {
        await page.keyboard.down('Space');
        await advance(page, 2);
        expect(await page.evaluate(() => [state, gusts.length])).toEqual(['playing', 0]);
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
            for (const key of ['p', 'd', 'b']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }));
        });
        expect(await page.evaluate(() => [state, keys.right, calms])).toEqual(['playing', false, 3]);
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
                viewW,
            }));
            for (const stat of m.hud) {
                expect(stat.left).toBeGreaterThanOrEqual(0);
                expect(stat.right).toBeLessThanOrEqual(w);
                expect(stat.bottom).toBeLessThanOrEqual(m.r.top);
            }
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.top).toBeGreaterThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(m.r.width / m.r.height).toBeCloseTo(m.viewW / 460, 1);
            expect(m.viewW).toBeGreaterThanOrEqual(480);
            expect(m.viewW).toBeLessThanOrEqual(800);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.75);
        });
    }

    for (const w of [320, 344, 360, 390]) {
        test(`large scores still fit ${w} across`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: 640 });
            await open(page, { 'defender-best': '234567' });
            await start(page, 12);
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
        await open(page, { 'defender-scores': list(5, 4, 3, 2, 1), 'defender-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
