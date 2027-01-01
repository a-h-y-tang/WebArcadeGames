const { test, expect } = require('@playwright/test');
const { URL, open, begin, fullCard, throwing, setRun, getRun, press } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const die = (page, n) => page.locator('.die').nth(n - 1);
const row = (page, key) => page.locator(`#row-${key}`);
const list = (page, mode = 'places') => page.evaluate((m) => loadScores(m).map(({ name, value, place }) => [name, value, place]), mode);
const entry = (name, value, place = 1) => ({ id: `t${name}${value}`, name, value, place });
/** Place 1 with only Fragments left to write. */
const lastRow = { card: { fours: 8, fives: 10, sixes: 12 } };

test.describe('Twelve Baskets', () => {
    test('opens on its menu, with its own name and a verse', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Twelve Baskets');
        await expect(title(page)).toHaveText('Twelve Baskets');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 18:6');
        await expect(page.locator('#btn-start')).toBeFocused();
        await expect(page.locator('#picker')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/yahtzee|full house|chance/i);
    });

    test.describe('a turn', () => {
        test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

        test('roll, hold, roll again, and write', async ({ page }) => {
            await throwing(page, '66123', '645');
            await page.locator('#btn-roll').click();
            await die(page, 1).click();
            await die(page, 2).click();
            await expect(die(page, 1)).toHaveAttribute('aria-pressed', 'true');
            await page.locator('#btn-roll').click();
            expect(await getRun(page)).toMatchObject({ dice: [6, 6, 6, 4, 5], held: [true, true, false, false, false], rolls: 1 });
            await expect(row(page, 'sixes').locator('.points')).toHaveText('18');
            await row(page, 'sixes').click();
            expect(await getRun(page)).toMatchObject({ card: { sixes: 18 }, dice: [], rolls: 3, held: [false, false, false, false, false] });
            await expect(page.locator('#turn')).toHaveText('2/4');
            await expect(page.locator('#points')).toHaveText('18/45');
        });

        test('there are three rolls, and then only writing is left', async ({ page }) => {
            await throwing(page, '66123', '12345', '22345');
            await press(page, [' ', ' ', ' ', ' ']);
            expect(await getRun(page)).toMatchObject({ rolls: 0, dice: [2, 2, 3, 4, 5] });
            await expect(page.locator('#btn-roll')).toHaveAttribute('aria-disabled', 'true');
            await expect(page.locator('#tip')).toContainText(/row/i);
            await press(page, ['1']); // nothing left to hold for
            expect((await getRun(page)).held[0]).toBe(false);
        });

        test('a roll is not wasted when all five dice are held', async ({ page }) => {
            await throwing(page, '66666');
            await press(page, [' ', '1', '2', '3', '4', '5', ' ']);
            expect((await getRun(page)).rolls).toBe(2);
            await expect(page.locator('#tip')).toContainText(/held/i);
        });

        test('nothing can be held or written before the first roll', async ({ page }) => {
            await press(page, ['1']);
            await row(page, 'fours').click({ force: true });
            expect(await getRun(page)).toMatchObject({ held: [false, false, false, false, false], card: {} });
            await expect(die(page, 1)).toHaveAttribute('aria-label', /not rolled/);
        });

        test('a row is written once', async ({ page }) => {
            await throwing(page, '44123', '44444');
            await press(page, [' ']);
            await row(page, 'fours').click();
            await press(page, [' ']);
            await row(page, 'fours').click({ force: true });
            expect((await getRun(page)).card).toEqual({ fours: 8 });
            await expect(row(page, 'fours')).toHaveAttribute('aria-label', /written, 8/);
        });

        test('writing 0 by mistake takes a second press', async ({ page }) => {
            await throwing(page, '66123');
            await press(page, [' ']);
            await row(page, 'fours').click();
            expect((await getRun(page)).card).toEqual({});
            await expect(page.locator('#tip')).toContainText(/0 in Fours/);
            await row(page, 'fours').click();
            expect((await getRun(page)).card).toEqual({ fours: 0 });
        });

        test('the second press counts only if nothing came between', async ({ page }) => {
            await throwing(page, '66123', '12366');
            await press(page, [' ']);
            await row(page, 'fours').click();
            await press(page, [' ']);
            await row(page, 'fours').click();
            expect((await getRun(page)).card).toEqual({});
        });

        test('a refused roll takes back the warning too', async ({ page }) => {
            await setRun(page, { dice: [6, 6, 1, 2, 3], rolls: 0 });
            await row(page, 'fours').click();
            await press(page, [' ']);
            await expect(page.locator('#tip')).toContainText('No rolls left');
            await row(page, 'fours').click();
            expect((await getRun(page)).card).toEqual({});
            await expect(page.locator('#tip')).toContainText('0 in Fours');
        });

        test('when every row would be 0, one press is enough', async ({ page }) => {
            await setRun(page, { card: { fragments: 20, sixes: 6 } });
            await throwing(page, '11223');
            await press(page, [' ']);
            await row(page, 'fours').click();
            expect((await getRun(page)).card.fours).toBe(0);
        });

        test('a double press does not use up a second roll, or confirm a 0', async ({ page }) => {
            await page.evaluate(() => { pace.settle = 60000; });
            await throwing(page, '66123', '66123');
            await page.locator('#btn-roll').dblclick();
            await row(page, 'fours').dblclick();
            expect(await getRun(page)).toMatchObject({ rolls: 2, card: {} });
        });

        test('Space rolls even after a die or a row was clicked', async ({ page }) => {
            await throwing(page, '66123', '6123', '11111');
            await press(page, [' ']);
            await die(page, 1).click();
            await press(page, [' ']);
            expect(await getRun(page)).toMatchObject({ rolls: 1, held: [true, false, false, false, false] });
            await row(page, 'sixes').click();
            await press(page, [' ']);
            expect((await getRun(page)).dice).toEqual([1, 1, 1, 1, 1]);
        });

        test('the whole game can be played from the keyboard', async ({ page }) => {
            await throwing(page, '45612', '45612');
            await page.locator('#btn-roll').focus();
            await press(page, ['Enter']);
            await expect(page.locator('#btn-roll')).toBeFocused();
            await press(page, ['ArrowDown']);
            await expect(row(page, 'fours')).toBeFocused();
            await press(page, ['ArrowDown', 'ArrowDown', 'ArrowUp']);
            await expect(row(page, 'fives')).toBeFocused();
            await press(page, ['Enter']);
            expect((await getRun(page)).card).toEqual({ fives: 5 });
            await expect(page.locator('#btn-roll')).toBeFocused();
            await press(page, ['Enter', 'ArrowDown', 'ArrowDown']); // past the written row
            await expect(row(page, 'sixes')).toBeFocused();
        });

        test('browser shortcuts are left alone, and held keys do not repeat', async ({ page }) => {
            await throwing(page, '66123');
            for (const init of [{ key: 'r', ctrlKey: true }, { key: 'r', repeat: true }]) {
                await page.evaluate((i) => document.dispatchEvent(new KeyboardEvent('keydown', { ...i, bubbles: true })), init);
            }
            expect((await getRun(page)).rolls).toBe(3);
        });

        test('what was rolled is announced', async ({ page }) => {
            await throwing(page, '66123');
            await press(page, [' ']);
            await expect(page.locator('#live')).toContainText('6, 6, 1, 2, 3');
        });
    });

    test.describe('places', () => {
        test.beforeEach(async ({ page }) => { await open(page); });

        test('only the rows of the place are on the card', async ({ page }) => {
            await begin(page);
            await expect(page.locator('#card .row:visible')).toHaveCount(4);
            await expect(page.locator('#fishes')).toBeHidden();
            await begin(page, 6);
            await expect(page.locator('#card .row:visible')).toHaveCount(6);
            await expect(page.locator('#fishes')).toBeVisible();
        });

        test('reaching the goal wins the place, and every point counts', async ({ page }) => {
            await begin(page);
            await setRun(page, lastRow);
            await throwing(page, '66543');
            await press(page, [' ']);
            await row(page, 'fragments').click();
            await expect(title(page)).toHaveText('The basket is full!');
            expect(await getRun(page)).toMatchObject({ place: 2, score: 54, card: {}, rolls: 3, tries: 3 });
            await expect(row(page, 'fragments').locator('.points')).toHaveText('24'); // the last row stays on show
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#place-name')).toContainText('The Palms of Elim');
        });

        test('exactly the goal is enough, and one short is not', async ({ page }) => {
            for (const [dice, place] of [['12345', 2], ['11345', 1]]) {
                await begin(page);
                await setRun(page, lastRow);
                await throwing(page, dice);
                await press(page, [' ']);
                await row(page, 'fragments').click();
                expect((await getRun(page)).place).toBe(place);
            }
        });

        test('falling short costs a try, and the place starts again', async ({ page }) => {
            await begin(page, 1);
            await setRun(page, { ...lastRow, score: 500 });
            await throwing(page, '11112');
            await press(page, [' ']);
            await row(page, 'fragments').click();
            await expect(title(page)).toHaveText('Not quite full');
            await expect(page.locator('#overlay-text')).toContainText('36 of 45');
            expect(await getRun(page)).toMatchObject({ place: 1, tries: 2, score: 500, card: {} });
        });

        test('the third failure ends the run', async ({ page }) => {
            await begin(page, 1);
            await setRun(page, { ...lastRow, tries: 1, score: 500 });
            await throwing(page, '11112');
            await press(page, [' ']);
            await row(page, 'fragments').click();
            expect(await getRun(page)).toBeNull();
            await expect(page.locator('#name-form')).toBeVisible();
            expect(await list(page)).toEqual([['Friend', 500, 1]]);
        });

        test('the twelfth place ends the run with a win', async ({ page }) => {
            await begin(page, 12);
            const card = Object.fromEntries((await page.evaluate(() => ALL_ROWS)).slice(0, 12).map((k) => [k, 17]));
            await setRun(page, { card, score: 1000 }); // 204, and 35 for the fishes
            await throwing(page, '66666');
            await press(page, [' ']);
            await row(page, 'fragments').click();
            await expect(title(page)).toHaveText('Twelve baskets full!');
            expect(await list(page)).toEqual([['Friend', 1269, 12]]);
            await page.locator('#btn-start').click(); // leaves the name as it is
            expect(await getRun(page)).toMatchObject({ place: 1, score: 0, tries: 3 });
        });

        test('a place once reached can be started from', async ({ page }) => {
            await open(page, { 'baskets-reached': '5' });
            await expect(page.locator('#pick-name')).toContainText('5.');
            await page.locator('#btn-next').click({ force: true }); // as far as it goes
            await expect(page.locator('#pick-name')).toContainText('5.');
            await page.locator('#btn-prev').click();
            await page.locator('#btn-start').click();
            expect(await getRun(page)).toMatchObject({ place: 4, score: 0, tries: 3 });
        });
    });

    test.describe('one full card', () => {
        test('is open from the start: thirteen rows, no goal, and a list of its own', async ({ page }) => {
            await open(page);
            await page.locator('#btn-card').click();
            await expect(page.locator('#card .row:visible')).toHaveCount(13);
            await expect(page.locator('#tries-stat')).toBeHidden();
            const keys = await page.evaluate(() => ALL_ROWS);
            await throwing(page, ...keys.map(() => '66666'));
            for (const key of keys) {
                await press(page, [' ']);
                await row(page, key).click();
                if (await page.evaluate((k) => Boolean(run) && !(k in run.card), key)) await row(page, key).click(); // a 0
            }
            await expect(title(page)).toHaveText('The card is full');
            // 30 sixes, 30 three alike, 30 four alike, 50 five loaves, 30 fragments
            expect(await list(page, 'card')).toEqual([['Friend', 170, 1]]);
            expect(await list(page)).toEqual([]);
        });

        test('leaves the place chosen on the menu alone', async ({ page }) => {
            await open(page, { 'baskets-reached': '8' });
            await page.locator('#btn-card').click();
            await page.locator('#btn-menu').click();
            await page.locator('#btn-end').click();
            await expect(page.locator('#pick-name')).toContainText('8.');
            await fullCard(page);
            await page.evaluate(() => finishPlace());
            await expect(title(page)).toHaveText('The card is full');
            await page.locator('#btn-home').click();
            await expect(page.locator('#pick-name')).toContainText('8.');
        });

        test('keeps the best from before the game had names', async ({ page }) => {
            await open(page, { 'yahtzee-best': '231' });
            await page.locator('#btn-scores').click();
            await expect(page.locator('#card-scores')).toContainText('231');
            await page.reload();
            expect(await list(page, 'card')).toEqual([['Friend', 231, 1]]);
            await open(page, { 'yahtzee-best': 'x', 'baskets-card': 'null' });
            expect(await list(page, 'card')).toEqual([]);
        });
    });

    test.describe('high scores', () => {
        const FULL = [500, 400, 300, 200, 100].map((n, i) => entry('ABCDE'[i], n));

        test('a top five score is signed, and the name is remembered', async ({ page }) => {
            await open(page, { 'baskets-scores': FULL });
            await begin(page);
            await setRun(page, { score: 350 });
            await page.locator('#btn-menu').click();
            await page.locator('#btn-end').click();
            await expect(page.locator('#name-input')).toBeFocused();
            await page.keyboard.type('<b>Ruth</b>');
            await page.keyboard.press('Enter');
            await expect(page.locator('#place-scores .mine')).toContainText('<b>Ruth</b>');
            expect((await list(page)).map((s) => s[1])).toEqual([500, 400, 350, 300, 200]);
            await page.reload();
            await page.locator('#btn-scores').click();
            await expect(page.locator('#place-scores tbody tr')).toHaveCount(5);
            await expect(page.locator('#btn-home')).toBeFocused();
            expect(await page.evaluate(() => lastName())).toBe('<b>Ruth</b>');
        });

        test('a score below the top five, or level with the fifth, asks for no name', async ({ page }) => {
            await open(page, { 'baskets-scores': FULL });
            await begin(page);
            await setRun(page, { score: 100 });
            await page.evaluate(() => endRun());
            await expect(page.locator('#name-form')).toBeHidden();
            expect((await list(page)).map((s) => s[0])).toEqual(['A', 'B', 'C', 'D', 'E']);
        });

        test('closing the page without signing keeps the score', async ({ page }) => {
            await open(page, { 'baskets-name': 'Naomi' });
            await begin(page, 2);
            await setRun(page, { score: 700 });
            await page.evaluate(() => endRun());
            await page.reload();
            expect(await list(page)).toEqual([['Naomi', 700, 2]]);
        });

        test('typing a name does not play the game, and a typed name is kept on leaving', async ({ page }) => {
            await open(page);
            await begin(page);
            await setRun(page, { score: 700 });
            await page.evaluate(() => endRun());
            await page.keyboard.type('Bram 1');
            await page.locator('#btn-home').click();
            expect(await list(page)).toEqual([['Bram 1', 700, 1]]);
        });

        test('an emptied name box signs as Friend, as it shows', async ({ page }) => {
            await open(page, { 'baskets-name': 'Ruth' });
            await begin(page);
            await setRun(page, { score: 700 });
            await page.evaluate(() => endRun());
            await page.locator('#name-input').fill('');
            await page.locator('#name-form button').click();
            expect(await list(page)).toEqual([['Friend', 700, 1]]);
        });

        test('a run open in two tabs is listed once, at its best', async ({ page, context }) => {
            await open(page);
            await begin(page);
            await setRun(page, { score: 300 });
            await page.evaluate(() => saveRun(run));
            const tabs = [await context.newPage(), await context.newPage()];
            for (const tab of tabs) await open(tab);
            await setRun(tabs[0], { score: 400 });
            for (const tab of [page, ...tabs]) await tab.evaluate(() => endRun());
            expect(await list(page)).toEqual([['Friend', 400, 1]]);
        });

        test('nothing scored, nothing listed', async ({ page }) => {
            await open(page);
            await begin(page);
            await page.evaluate(() => endRun());
            expect(await list(page)).toEqual([]);
            await expect(title(page)).toHaveText('Twelve Baskets');
        });

        test('a damaged list is mended, not fatal', async ({ page }) => {
            await open(page, { 'baskets-scores': [null, 3, { name: 'X' }, { ...entry('Y', 50), place: 99 }, entry('Ruth', 90), { ...entry('Z', 1), value: '9' }] });
            expect(await list(page)).toEqual([['Ruth', 90, 1]]);
            await open(page, { 'baskets-scores': '{oops' });
            expect(await list(page)).toEqual([]);
        });

        test('works when the browser refuses storage', async ({ page }) => {
            await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('no'); } }));
            await page.goto(URL);
            await begin(page);
            await setRun(page, { score: 700 });
            await page.evaluate(() => endRun());
            expect(await list(page)).toEqual([['Friend', 700, 1]]);
        });
    });

    test.describe('a saved game', () => {
        test('goes on after the page is closed, dice and all', async ({ page }) => {
            await open(page);
            await begin(page, 3);
            await throwing(page, '22123', '66123', '2123');
            await press(page, [' ']);
            await row(page, 'twos').click();
            await press(page, [' ', '1', ' ']);
            const before = await getRun(page);
            expect(before).toMatchObject({ rolls: 1, card: { twos: 6 } });
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Continue place 3');
            await page.locator('#btn-start').click();
            expect(await getRun(page)).toEqual(before);
            await expect(die(page, 1)).toHaveAttribute('aria-pressed', 'true');
        });

        test('a full card goes on too', async ({ page }) => {
            await open(page);
            await fullCard(page);
            await setRun(page, { card: { ones: 3 } });
            await page.evaluate(() => saveRun(run));
            await page.reload();
            await page.locator('#btn-start').click();
            expect(await getRun(page)).toMatchObject({ mode: 'card', card: { ones: 3 } });
        });

        test('a save that makes no sense is dropped', async ({ page }) => {
            const good = { id: 'abc', mode: 'places', place: 2, score: 0, tries: 3, dice: [1, 2, 3, 4, 4], held: [true, false, false, false, false], rolls: 1, card: { threes: 9 } };
            await open(page, { 'baskets-run': good });
            expect(await getRun(page)).toEqual(good);
            const full = { threes: 9, fives: 5, sixes: 6, threeAlike: 0, fragments: 9 };
            for (const bad of [{ id: 7 }, { place: 13 }, { tries: 0 }, { tries: 4 }, { score: -1 }, { mode: 'x' }, { mode: 'constructor' }, { rolls: 3 }, { rolls: -1 }, { dice: [] }, { dice: [1, 2] },
                { dice: [7, 2, 3, 4, 4] }, { held: [true] }, { held: [1, 0, 0, 0, 0] }, { card: null }, { card: [] }, { card: { ones: 1 } }, { card: { threes: 1e9 } },
                { card: { threes: '9' } }, { card: full }]) {
                await open(page, { 'baskets-run': { ...good, ...bad } });
                expect(await getRun(page), JSON.stringify(bad)).toBeNull();
            }
        });
    });

    test.describe('menus', () => {
        test('the menu pauses, and Escape goes back to the same dice', async ({ page }) => {
            await open(page);
            await begin(page);
            await throwing(page, '66123');
            await press(page, [' ', 'm']);
            await expect(title(page)).toHaveText('Twelve Baskets');
            await press(page, ['1']);
            expect((await getRun(page)).held[0]).toBe(false);
            await press(page, ['Escape']);
            await expect(page.locator('#overlay')).toBeHidden();
            await press(page, ['1']);
            expect((await getRun(page)).held[0]).toBe(true);
        });

        test('Space and Enter work after a click beside the button', async ({ page }) => {
            await open(page);
            for (const key of ['Enter', ' ']) {
                await title(page).click();
                await press(page, [key]);
                await expect(page.locator('#overlay')).toBeHidden();
                await press(page, ['m']);
            }
        });

        test('the scoring table opens over the game and closes back to it', async ({ page }) => {
            await open(page);
            await begin(page);
            await page.locator('#btn-help').click();
            await expect(title(page)).toHaveText('Scoring');
            await expect(page.locator('#values')).toContainText('Three and Two');
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).toBeHidden();
            await press(page, ['m']);
            await page.locator('#btn-howto').click();
            await page.locator('#btn-home').click();
            await expect(page.locator('#btn-start')).toHaveText('Continue place 1');
        });

        test('opening the menu while a result is on its way shows the result', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { pace.result = 60000; });
            await begin(page);
            await setRun(page, lastRow);
            await throwing(page, '66543');
            await press(page, [' ']);
            await row(page, 'fragments').click();
            await expect(page.locator('#overlay')).toBeHidden();
            await press(page, [' ', 'm']);
            await expect(title(page)).toHaveText('The basket is full!');
        });
    });

    test.describe('fits the screen', () => {
        for (const [width, height] of [[320, 480], [320, 568], [375, 667], [430, 932], [568, 320], [667, 375], [844, 390], [768, 1024], [280, 653], [560, 480], [1280, 600], [1280, 720], [1920, 1080]]) {
            test(`${width} x ${height}`, async ({ page }) => {
                await page.setViewportSize({ width, height });
                await open(page);
                await begin(page, 12); // the whole card
                await throwing(page, '66123');
                await press(page, [' ', '1']);
                const m = await page.evaluate(() => {
                    const all = [...document.querySelectorAll('.die, .wrap button, #canvas, #tip, .hud, #fishes')];
                    const shown = all.filter((e) => e.offsetWidth > 0);
                    const tip = document.querySelector('#tip');
                    return {
                        outside: shown.filter((e) => {
                            const b = e.getBoundingClientRect();
                            return b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight;
                        }).map((e) => e.id || e.className),
                        scrolls: document.documentElement.scrollHeight > innerHeight,
                        cut: [...document.querySelectorAll('.row span, #fishes span, .stat strong')]
                            .filter((e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
                        row: Math.min(...[...document.querySelectorAll('.row')].map((e) => e.getBoundingClientRect().height)),
                        die: document.querySelector('.die').getBoundingClientRect().width,
                        longTips: [...PLACES, CARD].map((p) => p.tip).filter((t) => { tip.textContent = t; return tip.scrollHeight > tip.clientHeight; }),
                    };
                });
                expect(m).toMatchObject({ outside: [], scrolls: false, cut: [], longTips: [] });
                expect(m.row).toBeGreaterThanOrEqual(33);
                expect(m.die).toBeGreaterThanOrEqual(44);
            });
        }

        test('no errors on the page through a whole place', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await open(page);
            await page.locator('#btn-start').click();
            await page.evaluate(() => { pace.result = 300; }); // so that no press lands on the result
            for (let i = 0; i < 20 && await page.evaluate(() => !result); i++) await press(page, [' ', '1', ' ', 'ArrowUp', 'Enter']);
            expect(errors).toEqual([]);
            await expect(page.locator('#overlay')).toBeVisible();
        });
    });
});
