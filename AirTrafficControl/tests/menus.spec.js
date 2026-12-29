const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, finish, list, savedScores, scoreRows } = require('./helpers');

test.describe('input', () => {
    test.beforeEach(({ page }) => open(page));

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
    });

    test('Space after the pause button does not press it again', async ({ page }) => {
        await start(page);
        await page.locator('#btn-pause').click();
        await page.locator('#btn-start').click();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('a second finger does not pull the path about', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const b = addBird({ kind: 'dove', x: 100, y: 400 });
            const fire = (type, id, x, y) => {
                const p = toPage(x, y);
                canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: p.x, clientY: p.y, bubbles: true, button: 0 }));
            };
            fire('pointerdown', 1, 100, 400);
            fire('pointermove', 1, 100, 300);
            fire('pointermove', 2, 600, 100);
            fire('pointerup', 2, 600, 100);
            const still = !!drawing;
            fire('pointerup', 1, 100, 300);
            return [b.path.length, still, drawing];
        });
        expect(r).toEqual([1, true, null]);
    });

    test('the right mouse button draws nothing', async ({ page }) => {
        await start(page);
        const p = await page.evaluate(() => { addBird({ kind: 'dove', x: 100, y: 400 }); return toPage(100, 400); });
        await page.mouse.move(p.x, p.y);
        await page.mouse.down({ button: 'right' });
        expect(await page.evaluate(() => drawing)).toBe(null);
    });
});

test.describe('high scores', () => {
    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Doves to Their Windows');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'air-traffic-control-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, evening: 1 }, { name: 'Miriam', score: 500, evening: 3 }, { name: 'P2', score: 300, evening: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'air-traffic-control-scores': list(900, 800, 700, 600, 500) });
        await start(page);
        await finish(page, 500); // equal to the fifth: the older one stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(scoreRows(page)).toHaveCount(5);
        await start(page);
        await finish(page, 750);
        await page.locator('#name-form button').click();
        expect((await savedScores(page)).map((s) => s.score)).toEqual([900, 800, 750, 700, 600]);
    });

    test('winning asks for a name too', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await page.evaluate(() => clearEvening());
        await expect(page.locator('#name-form')).toBeVisible();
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
                if (s === 'cleared') { score = -300; clearEvening(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, evening: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'air-traffic-control-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, evening: 1 }]);
    });
});

test.describe('saves', () => {
    test('a best from Air Traffic Control still counts, at 100 a landing', async ({ page }) => {
        await open(page, { 'air-traffic-control-best': '23' });
        await expect(page.locator('#best')).toHaveText('2300');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'air-traffic-control-best': 'lots', 'air-traffic-control-reached': '99.5',
            'air-traffic-control-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"evening":2},{"name":"No","score":5,"evening":77}]',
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

test.describe('window sizes', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [640, 480], [600, 400], [600, 900], [320, 568]]) {
        test(`everything fits at ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                r: canvas.getBoundingClientRect().toJSON(),
                hud: [...document.querySelectorAll('.stat, #btn-pause')].map((el) => el.getBoundingClientRect().toJSON()),
                upright,
            }));
            for (const stat of m.hud) {
                expect(stat.left).toBeGreaterThanOrEqual(0);
                expect(stat.right).toBeLessThanOrEqual(w);
                expect(stat.bottom).toBeLessThanOrEqual(m.r.top);
            }
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(m.upright).toBe(h > w);
            expect(m.r.width / m.r.height).toBeCloseTo(m.upright ? 2 / 3 : 3 / 2, 1);
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.75);
        });
    }

    test('turning the screen mid-flight changes the picture, not the game', async ({ page }) => {
        await page.setViewportSize({ width: 900, height: 600 });
        await open(page);
        await start(page);
        await page.evaluate(() => { const b = addBird({ kind: 'dove', x: 100, y: 400 }); lead(b, 300, 200); });
        const before = await page.evaluate(() => JSON.stringify(birds));
        await page.setViewportSize({ width: 500, height: 900 });
        await expect.poll(() => page.evaluate(() => upright)).toBe(true);
        expect(await page.evaluate(() => JSON.stringify(birds))).toBe(before);
        // And the bird can be taken hold of where it is now drawn.
        const p = await page.evaluate(() => toPage(100, 400));
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        expect(await page.evaluate(() => !!drawing)).toBe(true);
    });

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'air-traffic-control-scores': list(5, 4, 3, 2, 1), 'air-traffic-control-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});

test.describe('the picture', () => {
    test('every evening draws without errors, both ways up, with all there is to see', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        for (const size of [{ width: 900, height: 600 }, { width: 400, height: 700 }]) {
            await page.setViewportSize(size);
            await open(page);
            await page.waitForTimeout(100);
            const seen = await page.evaluate(() => EVENINGS.map((_, i) => {
                startGame(i + 1);
                Object.keys(KINDS).forEach((kind, k) => lead(addBird({ kind, x: 60 + k * 70, y: 440 }), 300, 60));
                addBird({ kind: 'dove', x: 400, y: 440 });
                addBird({ kind: 'dove', x: 415, y: 440 });
                addBird({ kind: 'dove', x: 440, y: 440 });
                announce();
                step(1 / 60);
                draw();
                const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
                const colours = new Set();
                for (let p = 0; p < data.length; p += 397 * 4) colours.add((data[p] << 16) | (data[p + 1] << 8) | data[p + 2]);
                return colours.size;
            }));
            for (const n of seen) expect(n).toBeGreaterThan(20);
        }
        expect(errors).toEqual([]);
    });
});
