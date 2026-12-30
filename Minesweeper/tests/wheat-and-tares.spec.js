const { test, expect } = require('@playwright/test');
const { GAME_URL, sownField, squareAt, clickSquare, isOpen, isMarked, clearField, rootUp } = require('./helpers');

test.describe('Wheat and Tares', () => {
    let errors;
    test.beforeEach(async ({ page }) => {
        errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(GAME_URL);
        await page.evaluate(() => { pace.won = 0; pace.lost = 0; });
    });
    test.afterEach(() => { expect(errors).toEqual([]); });

    const overlay = (page) => page.locator('#overlay');
    const title = (page) => page.locator('#overlay-title');
    const journeyOf = (page) => page.evaluate(() => journey && { ...journey });

    test.describe('menu', () => {
        test('opens on a menu with play, high scores and help', async ({ page }) => {
            await expect(page).toHaveTitle('Wheat and Tares');
            await expect(overlay(page)).toBeVisible();
            await expect(page.locator('#overlay-verse')).toContainText('Matthew 13:30');
            await expect(page.locator('#btn-scores')).toBeVisible();
            await page.locator('#btn-help').click();
            await expect(page.locator('#overlay-text')).toContainText('tares');
            await page.locator('#btn-home').click();
            await page.locator('#btn-start').click();
            await expect(overlay(page)).toBeHidden();
            await expect(page.locator('#field')).toHaveText('1/12');
        });

        test('Enter starts; Ctrl, Shift and other keys do not', async ({ page }) => {
            for (const key of ['Shift', 'Control', 'x']) await page.keyboard.press(key);
            await expect(overlay(page)).toBeVisible();
            await page.keyboard.press('Enter');
            await expect(overlay(page)).toBeHidden();
        });

        test('a journey can start from any field reached', async ({ page }) => {
            await expect(page.locator('#picker')).toBeHidden();
            await page.evaluate(() => localStorage.setItem('wheatandtares-reached', '3'));
            await page.reload();
            await expect(page.locator('#picker')).toBeVisible();
            await page.locator('#btn-next').click();
            await page.locator('#btn-next').click();
            await page.locator('#btn-next').click({ force: true }); // no further than was reached
            await page.locator('#btn-start').click();
            await expect(page.locator('#field')).toHaveText('3/12');
        });

        test('M opens the menu and Continue goes back to the same field', async ({ page }) => {
            await sownField(page, [[0, 0]]);
            await clickSquare(page, 1, 1);
            await page.keyboard.press('m');
            await expect(page.locator('#btn-start')).toHaveText('Continue field 4');
            await page.locator('#btn-start').click();
            expect(await isOpen(page, 1, 1)).toBe(true);
        });

        test('the field is hidden while the menu is open, so the clock cannot be cheated', async ({ page }) => {
            await sownField(page, [[0, 0]]);
            await page.keyboard.press('m');
            await expect(page.locator('#canvas')).toBeHidden();
        });
    });

    test.describe('mouse', () => {
        test.beforeEach(async ({ page }) => { await sownField(page, [[0, 0], [8, 0]]); });

        test('a click gathers, at every corner of the square', async ({ page }) => {
            const { x, y } = await squareAt(page, 3, 1);
            const half = await page.evaluate(() => view.cell / 2 - 2);
            await page.mouse.click(x + half, y + half);
            expect(await isOpen(page, 3, 1)).toBe(true);
            await clickSquare(page, 1, 1);
            expect(await isOpen(page, 1, 1)).toBe(true);
            expect(await isOpen(page, 0, 0)).toBe(false);
        });

        test('a right click marks and unmarks, and counts the tares left', async ({ page }) => {
            await expect(page.locator('#left')).toHaveText('2');
            await clickSquare(page, 0, 0, { button: 'right' });
            expect(await isMarked(page, 0, 0)).toBe(true);
            await expect(page.locator('#left')).toHaveText('1');
            await clickSquare(page, 0, 0);
            expect(await isOpen(page, 0, 0)).toBe(false);
            await clickSquare(page, 0, 0, { button: 'right' });
            await expect(page.locator('#left')).toHaveText('2');
        });

        test('sliding off a square before letting go gathers nothing', async ({ page }) => {
            const a = await squareAt(page, 1, 1);
            const b = await squareAt(page, 5, 5);
            await page.mouse.move(a.x, a.y);
            await page.mouse.down();
            await page.mouse.move(b.x, b.y);
            await page.mouse.up();
            expect(await page.evaluate(() => game.plot.open.some(Boolean))).toBe(false);
        });

        test('a square let go after the menu has opened is not gathered', async ({ page }) => {
            const { x, y } = await squareAt(page, 1, 1);
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.keyboard.press('m');
            await page.mouse.up();
            expect(await page.evaluate(() => game.plot.open.some(Boolean))).toBe(false);
        });

        test('the Mark button turns clicks into marks until it is pressed again', async ({ page }) => {
            const button = page.locator('#btn-mark');
            await button.click();
            await expect(button).toHaveAttribute('aria-pressed', 'true');
            await clickSquare(page, 0, 0);
            expect(await isMarked(page, 0, 0)).toBe(true);
            await button.click();
            await clickSquare(page, 1, 1);
            expect(await isOpen(page, 1, 1)).toBe(true);
        });

        test('clicking a number whose tares are marked gathers the rest', async ({ page }) => {
            await clickSquare(page, 1, 1);
            await clickSquare(page, 1, 1);
            await expect(page.locator('#tip')).toContainText('Mark');
            await clickSquare(page, 0, 0, { button: 'right' });
            await clickSquare(page, 1, 1);
            expect(await isOpen(page, 0, 1)).toBe(true);
            expect(await isOpen(page, 0, 0)).toBe(false);
        });
    });

    test.describe('keyboard', () => {
        test('arrows move, Enter gathers, F marks', async ({ page }) => {
            await sownField(page, [[0, 0], [8, 0]]);
            await page.evaluate(() => { cursor = 0; });
            await page.keyboard.press('f');
            expect(await isMarked(page, 0, 0)).toBe(true);
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Enter');
            expect(await isOpen(page, 1, 1)).toBe(true);
            await expect(page.locator('#live')).toContainText('1 tare');
        });

        test('the cursor stops at the edges', async ({ page }) => {
            await sownField(page, [[0, 0]]);
            await page.evaluate(() => { cursor = 0; });
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('ArrowUp');
            expect(await page.evaluate(() => cursor)).toBe(0);
        });

        test('browser shortcuts are left alone', async ({ page }) => {
            await sownField(page, [[0, 0]]);
            await page.keyboard.press('Control+f');
            await page.keyboard.press('Control+m');
            await expect(overlay(page)).toBeHidden();
            expect(await page.evaluate(() => game.plot.mark.some(Boolean))).toBe(false);
        });

        test('a key still held from the last square does not answer the result', async ({ page }) => {
            await page.evaluate(() => { newJourney(1); act(24); });
            await page.keyboard.down('Enter');
            await rootUp(page);
            await expect(overlay(page)).toBeVisible();
            await page.keyboard.down('Enter');
            await page.keyboard.down('Enter');
            await page.keyboard.up('Enter');
            await expect(overlay(page)).toBeVisible();
        });

        test('Enter on a focused button presses only the button', async ({ page }) => {
            await sownField(page, [[0, 0]]);
            await page.locator('#btn-mark').focus();
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => [marking, game.plot.open.some(Boolean)])).toEqual([true, false]);
        });
    });

    test.describe('hints', () => {
        test('point at a safe square and cost points', async ({ page }) => {
            await page.keyboard.press('Enter');
            await page.keyboard.press('h');
            await expect(page.locator('#tip')).toContainText('first square');
            expect((await journeyOf(page)).hints).toBe(0); // nothing to go on yet, so free
            await sownField(page, [[0, 0], [2, 0], [8, 8]]);
            await clickSquare(page, 4, 4); // leaves 1,0, between two tares
            await page.keyboard.press('h');
            const { hint, tare } = await page.evaluate(() => ({ hint: game.hint, tare: game.plot.tare }));
            expect(tare[hint.square]).toBe(false);
            expect((await journeyOf(page)).hints).toBe(1);
            await page.keyboard.press('h'); // the same hint again is not charged twice
            expect((await journeyOf(page)).hints).toBe(1);
        });

        test('say so when the safe square is wrongly marked', async ({ page }) => {
            await sownField(page, [[0, 0]]);
            await page.evaluate(() => {
                act(10); act(1); // 1s beside the corner
                game.plot.open.forEach((open, i) => { if (!open && i) game.plot.mark[i] = true; });
                showHint();
            });
            await expect(page.locator('#tip')).toContainText(/mark/);
        });
    });

    test.describe('winning and losing', () => {
        test('clearing a field scores, opens the next and offers it', async ({ page }) => {
            await page.keyboard.press('Enter');
            await clearField(page);
            await expect(title(page)).toHaveText('Gerar');
            await expect(page.locator('#left')).toHaveText('0'); // the tares are bound for the player
            const j = await journeyOf(page);
            expect(j.field).toBe(2);
            expect(j.score).toBeGreaterThan(100);
            expect(await page.evaluate(() => localStorage.getItem('wheatandtares-reached'))).toBe('2');
            await page.locator('#btn-start').click();
            await expect(page.locator('#field')).toHaveText('2/12');
        });

        test('quicker is worth more, hints cost, and a win is always worth something', async ({ page }) => {
            const p = await page.evaluate(() => [pointsFor(3, 10, 0), pointsFor(3, 60, 0), pointsFor(3, 60, 2), pointsFor(3, 9999, 0), pointsFor(4, 9999, 0), pointsFor(1, 9999, 99)]);
            expect(p[0]).toBeGreaterThan(p[1]);
            expect(p[1] - p[2]).toBe(50);
            expect(p[4]).toBeGreaterThan(p[3]);
            expect(p[5]).toBeGreaterThan(0);
        });

        test('rooting up a tare costs a try, and the field starts afresh', async ({ page }) => {
            await page.keyboard.press('Enter');
            await rootUp(page);
            await expect(title(page)).toHaveText('You rooted up a tare');
            await expect(page.locator('#tries')).toHaveText('2');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [journey.field, game.plot.tare])).toEqual([1, null]);
        });

        test('the field is shown for a moment before the result', async ({ page }) => {
            await page.evaluate(() => { pace.lost = 400; });
            await page.keyboard.press('Enter');
            await rootUp(page);
            await expect(overlay(page)).toBeHidden();
            expect(await page.evaluate(() => { const n = game.plot.open.filter(Boolean).length; act(40); return game.plot.open.filter(Boolean).length === n; })).toBe(true);
            await expect(overlay(page)).toBeVisible();
        });

        test('the third tare ends the journey', async ({ page }) => {
            await page.keyboard.press('Enter');
            for (let i = 0; i < 3; i++) {
                await rootUp(page);
                await expect(overlay(page)).toBeVisible();
                if (i < 2) await page.locator('#btn-start').click();
            }
            await expect(title(page)).toHaveText('The journey ends');
            await expect(page.locator('#name-form')).toBeHidden(); // no points, no place
            await page.locator('#btn-start').click();
            expect(await journeyOf(page)).toMatchObject({ field: 1, tries: 3, score: 0 });
        });

        test('the last field finishes the journey, with points for tries left', async ({ page }) => {
            await page.evaluate(() => newJourney(12));
            await clearField(page);
            await expect(title(page)).toHaveText('All twelve fields');
            const score = await page.evaluate(() => result.score);
            expect(score).toBeGreaterThanOrEqual(1200 + 3 * 250);
        });
    });

    test.describe('the clock', () => {
        /** From here time passes only when it is run: left ticking, it can slip back after a jump. */
        async function stopTime(page) {
            await page.clock.install({ time: 0 });
            await page.reload();
            await page.clock.pauseAt(60000);
        }

        test('starts with the first square, and stops for the menu and at the end', async ({ page }) => {
            await stopTime(page);
            await page.evaluate(() => { pace.won = 0; });
            await sownField(page, [[0, 0], [8, 8]]);
            await page.clock.runFor(5000);
            await expect(page.locator('#time')).toHaveText('0:00');
            await page.evaluate(() => act(10));
            await page.clock.runFor(65000);
            await expect(page.locator('#time')).toHaveText('1:05');
            await page.keyboard.press('m');
            await page.clock.runFor(30000);
            await page.locator('#btn-start').click();
            await page.clock.runFor(1000);
            await expect(page.locator('#time')).toHaveText('1:06');
            await clearField(page);
            await page.clock.runFor(30000);
            await expect(page.locator('#time')).toHaveText('1:06');
        });

        test('stops while the page is out of sight', async ({ page }) => {
            await stopTime(page);
            await sownField(page, [[0, 0], [8, 8]]);
            await page.evaluate(() => act(10));
            const hide = (hidden) => page.evaluate((h) => {
                Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
                document.dispatchEvent(new Event('visibilitychange'));
            }, hidden);
            await hide(true);
            await page.clock.runFor(60000);
            await hide(false);
            await page.clock.runFor(2000);
            await expect(page.locator('#time')).toHaveText('0:02');
        });

        test('best times are kept, and the first version\'s best belongs to its board', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('minesweeper-best', '83'));
            expect(await page.evaluate(() => [loadBest(4), loadBest(5)])).toEqual([83, null]);
            expect(await page.evaluate(() => [keepBest(4, 90), keepBest(4, 80), keepBest(5, 200)])).toEqual([false, true, true]);
            expect(await page.evaluate(() => [localStorage.getItem('minesweeper-best'), loadBest(4), loadBest(5)])).toEqual(['80', 80, 200]);
        });
    });

    test.describe('high scores', () => {
        async function endWith(page, score) {
            await page.evaluate((s) => { newJourney(2); journey.score = s; journey.tries = 1; }, score);
            await rootUp(page);
            await expect(overlay(page)).toBeVisible();
        }
        const rows = (page) => page.locator('#scores tbody tr');

        test('a top five score is signed, and listed from the menu', async ({ page }) => {
            await endWith(page, 700);
            await expect(page.locator('#name-input')).toBeFocused();
            await page.keyboard.type('Ruth');
            await page.keyboard.press('Enter');
            await expect(rows(page).first()).toHaveText(/1\s*Ruth\s*700\s*2/);
            await page.reload();
            await page.locator('#btn-scores').click();
            await expect(rows(page)).toHaveCount(1);
            await expect(rows(page).first()).toContainText('Ruth');
        });

        test('only five are kept, best first, and a lower score is not asked to sign', async ({ page }) => {
            await page.evaluate(() => [300, 500, 100, 400, 200, 600].forEach((s) => addScore('A', s, 1)));
            expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([600, 500, 400, 300, 200]);
            await endWith(page, 150);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(rows(page)).toHaveCount(5);
        });

        test('the last name is offered again, and long or marked-up names are safe', async ({ page }) => {
            await endWith(page, 700);
            await page.locator('#name-input').fill('<b>Boaz</b> of Bethlehem');
            await page.evaluate(() => { document.getElementById('name-input').value = '<b>Boaz</b> of Bethlehem'; });
            await page.locator('#name-form button').click();
            await expect(rows(page).first()).toContainText('<b>Boaz</b>');
            expect(await page.locator('#scores b').count()).toBe(0);
            await endWith(page, 800);
            await expect(page.locator('#name-input')).toHaveValue('<b>Boaz</b>');
        });

        test('a score left unsigned is kept, once', async ({ page }) => {
            await endWith(page, 700);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Reaper', score: 700, field: 2 }]);
        });

        test('closing the page before signing asks again next time', async ({ page }) => {
            await endWith(page, 700);
            await page.reload();
            await expect(page.locator('#name-form')).toBeVisible();
            await page.locator('#name-input').fill('Naomi');
            await page.keyboard.press('Enter');
            await page.reload();
            await expect(page.locator('#name-form')).toBeHidden();
            expect(await page.evaluate(() => loadScores().length)).toBe(1);
        });

        test('End journey signs the score so far', async ({ page }) => {
            await page.evaluate(() => { newJourney(3); journey.score = 450; });
            await page.keyboard.press('m');
            await page.locator('#btn-end').click();
            await expect(page.locator('#name-form')).toBeVisible();
            await expect(page.locator('#overlay-text')).toContainText('450');
        });
    });

    test.describe('saves', () => {
        test('a field half gathered is there after a reload', async ({ page }) => {
            await sownField(page, [...Array(10).keys()].map((i) => [i % 9, i < 9 ? 0 : 2]));
            await clickSquare(page, 1, 1);
            await clickSquare(page, 0, 0, { button: 'right' });
            const before = await page.evaluate(() => JSON.stringify(game.plot));
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Continue field 4');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => JSON.stringify(game.plot))).toBe(before);
        });

        test('a lost try is not won back by reloading', async ({ page }) => {
            await page.evaluate(() => { pace.lost = 60000; });
            await page.keyboard.press('Enter');
            await rootUp(page);
            await page.reload();
            expect(await journeyOf(page)).toMatchObject({ field: 1, tries: 2 });
        });

        for (const [what, text] of [
            ['cut short', '{"field":2'], ['of the wrong kind', '[]'], ['for no field', '{"field":99,"score":1,"tries":3,"hints":0,"secs":0}'],
            ['with no tries', '{"field":2,"score":1,"tries":0,"hints":0,"secs":0}'],
        ]) {
            test(`a journey ${what} is ignored`, async ({ page }) => {
                await page.evaluate((t) => { localStorage.setItem('wheatandtares-journey', t); localStorage.setItem('wheatandtares-scores', t); }, text);
                await page.reload();
                await expect(page.locator('#btn-start')).toHaveText('Begin');
                await page.keyboard.press('Enter');
                await expect(page.locator('#field')).toHaveText('1/12');
            });
        }

        test('a plot that could not have happened is dropped, but not the journey', async ({ page }) => {
            const save = (plot) => ({ field: 1, score: 5, tries: 2, hints: 0, secs: 9, plot });
            const kept = await page.evaluate((list) => list.map((j) => {
                localStorage.setItem('wheatandtares-journey', JSON.stringify(j));
                const back = loadJourney();
                return Boolean(back) && back.plot;
            }), ['0'.repeat(48), '3'.repeat(49), '2'.repeat(49), `${'1'.repeat(6)}${'2'.repeat(43)}`, 7].map(save));
            expect(kept).toEqual([null, null, null, null, null]);
        });

        test('plays without storage', async ({ browser }) => {
            const page = await browser.newPage();
            await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
            await page.goto(GAME_URL);
            await page.keyboard.press('Enter');
            await page.evaluate(() => addScore('Ruth', 10, 1));
            await expect(page.locator('#field')).toHaveText('1/12');
            expect(await page.evaluate(() => loadScores().length)).toBe(1);
            await page.close();
        });
    });

    test.describe('any screen', () => {
        for (const [width, height] of [[1280, 720], [1920, 1080], [320, 568], [568, 320], [844, 390], [768, 1024], [500, 400]]) {
            test(`everything fits ${width} by ${height}, on the first field and the last`, async ({ page }) => {
                await page.setViewportSize({ width, height });
                for (const field of [1, 12]) {
                    await page.evaluate((n) => newJourney(n), field);
                    for (const sel of ['#canvas', '.hud', '#field-name', '#tip', '.tools']) {
                        const box = await page.locator(sel).boundingBox();
                        expect(box.x, sel).toBeGreaterThanOrEqual(0);
                        expect(box.y, sel).toBeGreaterThanOrEqual(0);
                        expect(box.x + box.width, sel).toBeLessThanOrEqual(width);
                        expect(box.y + box.height, sel).toBeLessThanOrEqual(height);
                    }
                    expect(await page.evaluate(() => view.cell)).toBeGreaterThanOrEqual(24);
                }
            });
        }

        test('turning the screen turns a long field, and clicks and arrows follow', async ({ page }) => {
            await page.setViewportSize({ width: 390, height: 700 });
            await sownField(page, [[0, 0]], 12);
            expect(await page.evaluate(() => view.turned)).toBe(false);
            await page.setViewportSize({ width: 844, height: 390 });
            await expect.poll(() => page.evaluate(() => view.turned)).toBe(true);
            await clickSquare(page, 1, 1);
            expect(await isOpen(page, 1, 1)).toBe(true);
            await page.evaluate(() => { cursor = 0; });
            const before = await page.evaluate(() => squareCentre(cursor));
            await page.keyboard.press('ArrowRight');
            const after = await page.evaluate(() => squareCentre(cursor));
            expect(after.x).toBeGreaterThan(before.x);
            expect(after.y).toBe(before.y);
        });
    });
});
