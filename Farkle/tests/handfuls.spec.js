const { test, expect } = require('@playwright/test');
const { open, begin, race, throwing, setRun, getRun, press, URL } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const die = (page, n) => page.locator('.die').nth(n - 1);
const scoreList = (page) => page.evaluate(() => loadScores('fields').map(({ name, value, field }) => [name, value, field]));
const entry = (name, value, field = 1) => ({ id: `t${name}${value}`, name, value, field });

test.describe('Handfuls of Purpose', () => {
    test('opens on its menu, with its own name and a verse', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Handfuls of Purpose');
        await expect(title(page)).toHaveText('Handfuls of Purpose');
        await expect(page.locator('#overlay-verse')).toContainText('Ruth');
        await expect(page.locator('#btn-start')).toBeFocused();
        await expect(page.locator('#picker')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/farkle/i);
    });

    test.describe('a day', () => {
        test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

        test('roll, pick, and carry home', async ({ page }) => {
            await throwing(page, '123446');
            await page.locator('#btn-roll').click();
            await expect(die(page, 1)).toHaveAttribute('aria-label', /1/);
            await die(page, 1).click();
            await expect(die(page, 1)).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('#load')).toHaveText('100');
            await page.locator('#btn-carry').click();
            expect(await getRun(page)).toMatchObject({ day: 2, home: 100, load: 0, phase: 'roll' });
        });

        test('rolling again keeps what was picked and throws only the rest', async ({ page }) => {
            await throwing(page, '123446', '52346');
            await press(page, ['r', '1', 'r']);
            expect(await getRun(page)).toMatchObject({ load: 100, dice: [1, 5, 2, 3, 4, 6], phase: 'choose' });
            await press(page, ['1']); // already kept
            expect((await getRun(page)).marks).toEqual([2, 0, 0, 0, 0, 0]);
            await press(page, ['2', 'b']);
            expect((await getRun(page)).home).toBe(150);
        });

        test('nothing can be rolled or carried until a scoring die is picked', async ({ page }) => {
            await throwing(page, '123446');
            await press(page, ['b']);
            expect((await getRun(page)).day).toBe(1);
            await press(page, ['r', 'r', 'b']);
            expect(await getRun(page)).toMatchObject({ day: 1, load: 0, phase: 'choose', dice: [1, 2, 3, 4, 4, 6] });
        });

        test('a die that cannot score is not picked, and the game says why', async ({ page }) => {
            await throwing(page, '123446');
            await press(page, ['r', '4']);
            expect((await getRun(page)).marks[3]).toBe(0);
            await expect(page.locator('#tip')).toContainText('three 4s');
            await expect(page.locator('#live')).toContainText('three 4s');
        });

        test('part of a set is not enough: every picked die must score', async ({ page }) => {
            await throwing(page, '124446');
            await press(page, ['r', '3', '4', 'b', 'r']);
            expect(await getRun(page)).toMatchObject({ day: 1, load: 0, phase: 'choose' });
            await expect(page.locator('#tip')).toContainText(/every die/i);
            await press(page, ['5']);
            await expect(page.locator('#load')).toHaveText('400');
        });

        test('a picked die can be put back', async ({ page }) => {
            await throwing(page, '123446');
            await press(page, ['r', '1', '1']);
            expect((await getRun(page)).marks[0]).toBe(0);
        });

        test('pick all takes every scoring die, and again puts them back', async ({ page }) => {
            await throwing(page, '154446');
            await press(page, ['r', 'a']);
            expect((await getRun(page)).marks).toEqual([1, 1, 1, 1, 1, 0]);
            await expect(page.locator('#load')).toHaveText('550');
            await press(page, ['a']);
            expect((await getRun(page)).marks).toEqual([0, 0, 0, 0, 0, 0]);
        });

        test('when all six count, all six can be rolled again', async ({ page }) => {
            await setRun(page, { home: -5000 }); // so that the goal is far away
            await throwing(page, '123456', '123446');
            await press(page, ['r', 'a']);
            await expect(page.locator('#btn-roll')).toHaveText('Roll 6');
            await press(page, ['r']);
            expect(await getRun(page)).toMatchObject({ load: 1500, marks: [0, 0, 0, 0, 0, 0] });
        });

        test('an empty throw loses the load, and the dice stay to be seen', async ({ page }) => {
            await throwing(page, '123446', '22346');
            await setRun(page, { home: 300 });
            await press(page, ['r', '1', 'r']);
            expect(await getRun(page)).toMatchObject({ phase: 'empty', load: 0, home: 300, day: 1, dice: [1, 2, 2, 3, 4, 6] });
            await expect(page.locator('#tip')).toContainText('100');
            await expect(page.locator('#btn-roll')).toHaveText('Next day');
            await press(page, ['r']);
            expect(await getRun(page)).toMatchObject({ phase: 'roll', day: 2, home: 300 });
        });

        test('pressing twice by accident does not skip past an empty throw', async ({ page }) => {
            await page.evaluate(() => { pace.settle = 60000; });
            await throwing(page, '223346');
            await page.locator('#btn-roll').dblclick();
            expect((await getRun(page)).phase).toBe('empty');
        });

        test('says how risky the next roll is', async ({ page }) => {
            await throwing(page, '123446');
            await press(page, ['r', '1']);
            await expect(page.locator('#tip')).toContainText('8 in 100');
        });

        test('Space rolls even after a die was clicked', async ({ page }) => {
            await throwing(page, '123446', '52346');
            await press(page, ['r']);
            await die(page, 1).click();
            await press(page, [' ']);
            expect((await getRun(page)).load).toBe(100);
        });

        test('the whole game can be played with Tab and Enter', async ({ page }) => {
            await throwing(page, '123446', '52346');
            await page.locator('#btn-roll').focus();
            await press(page, ['Enter']);
            await expect(page.locator('#btn-roll')).toBeFocused();
            await die(page, 1).focus();
            await press(page, ['Enter']);
            expect((await getRun(page)).marks[0]).toBe(1);
        });

        test('browser shortcuts are left alone, and held keys do not repeat', async ({ page }) => {
            await throwing(page, '123446');
            await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true })));
            await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', repeat: true, bubbles: true })));
            expect((await getRun(page)).phase).toBe('roll');
        });
    });

    test.describe('fields', () => {
        test.beforeEach(async ({ page }) => { await open(page); });

        test('enough carried home wins the field, and days left are worth 200', async ({ page }) => {
            await begin(page);
            await setRun(page, { home: 900, day: 2 });
            await throwing(page, '123446');
            await press(page, ['r', '1', 'b']);
            await expect(title(page)).toHaveText('The field is gathered!');
            expect(await getRun(page)).toMatchObject({ field: 2, score: 1600, day: 1, home: 0, tries: 3 });
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#field-name')).toContainText('The Edge of the Field');
        });

        test('a load below the least is not carried', async ({ page }) => {
            await begin(page, 4);
            await throwing(page, '123446');
            await press(page, ['r', '1', 'b']);
            expect((await getRun(page)).day).toBe(1);
            await expect(page.locator('#tip')).toContainText('300');
            await expect(page.locator('#btn-carry')).toHaveAttribute('aria-disabled', 'true');
        });

        test('but any load that reaches the goal is', async ({ page }) => {
            await begin(page, 4);
            await setRun(page, { home: 1900 });
            await throwing(page, '123446');
            await press(page, ['r', '1']);
            await expect(page.locator('#tip')).toContainText('enough');
            await press(page, ['c']);
            expect((await getRun(page)).field).toBe(5);
        });

        test('on the last day a load that is not enough is not carried', async ({ page }) => {
            await begin(page);
            await setRun(page, { day: 5, home: 800 });
            await throwing(page, '123446');
            await press(page, ['r', '1', 'b']);
            expect((await getRun(page)).phase).toBe('choose');
            await expect(page.locator('#tip')).toContainText('100 more');
        });

        test('running out of days costs a try, and the field starts again', async ({ page }) => {
            await begin(page, 3);
            await setRun(page, { day: 7, home: 800, score: 500 });
            await throwing(page, '223346');
            await press(page, ['r', 'r']);
            await expect(title(page)).toHaveText('The days ran out');
            expect(await getRun(page)).toMatchObject({ field: 3, tries: 2, day: 1, home: 0, score: 500 });
            await page.locator('#btn-start').click();
            expect((await getRun(page)).phase).toBe('roll');
        });

        test('the third failure ends the run', async ({ page }) => {
            await begin(page, 3);
            await setRun(page, { day: 7, tries: 1, score: 500 });
            await throwing(page, '223346');
            await press(page, ['r', 'r']);
            expect(await getRun(page)).toBeNull();
            await expect(page.locator('#name-form')).toBeVisible();
            expect(await scoreList(page)).toEqual([['Friend', 500, 3]]);
        });

        test('the twelfth field ends the run with a win', async ({ page }) => {
            await begin(page, 12);
            await setRun(page, { home: 4950, day: 10, score: 1000 });
            await throwing(page, '123446');
            await press(page, ['r', '1', 'b']);
            await expect(title(page)).toHaveText('The harvest is home!');
            expect(await scoreList(page)).toEqual([['Friend', 6050, 12]]);
        });

        test('a field once reached can be started from', async ({ page }) => {
            await open(page, { 'handfuls-reached': '5' });
            await expect(page.locator('#pick-name')).toContainText('5.');
            await page.locator('#btn-next').click({ force: true }); // as far as it goes
            await expect(page.locator('#pick-name')).toContainText('5.');
            await page.locator('#btn-prev').click();
            await page.locator('#btn-start').click();
            expect(await getRun(page)).toMatchObject({ field: 4, score: 0, tries: 3 });
        });
    });

    test.describe('the race to 10,000', () => {
        test('is open from the start and is won in as few days as possible', async ({ page }) => {
            await open(page);
            await page.locator('#btn-race').click();
            await expect(page.locator('#overlay')).toBeHidden();
            await setRun(page, { home: 9900, day: 17 });
            await throwing(page, '123446');
            await press(page, ['r', '1', 'b']);
            await expect(title(page)).toHaveText('10,000 points!');
            await expect(page.locator('#overlay-text')).toContainText('17 days');
            expect(await page.evaluate(() => loadScores('race').map((s) => s.value))).toEqual([17]);
        });

        test('never runs out of days, and fewer days rank higher', async ({ page }) => {
            await open(page, { 'handfuls-race': [entry('Ruth', 14), entry('Naomi', 20)] });
            await race(page);
            await setRun(page, { day: 99, home: 100 });
            await throwing(page, '223346', '123446');
            await press(page, ['r', 'r']);
            expect(await getRun(page)).toMatchObject({ day: 100, home: 100 });
            await setRun(page, { day: 16, home: 9950 });
            await press(page, ['r', '1', 'b']);
            expect(await page.evaluate(() => loadScores('race').map((s) => s.value))).toEqual([14, 16, 20]);
        });

        test('keeps the best from before the game had names', async ({ page }) => {
            await open(page, { 'farkle-best': '15' });
            await page.locator('#btn-scores').click();
            await expect(page.locator('#race-scores')).toContainText('15');
            await open(page, { 'farkle-best': 'x', 'handfuls-race': 'null' });
            expect(await page.evaluate(() => loadScores('race'))).toEqual([]);
        });
    });

    test.describe('high scores', () => {
        const FULL = [500, 400, 300, 200, 100].map((n, i) => entry('ABCDE'[i], n));

        test('a top five score is signed, and the name is remembered', async ({ page }) => {
            await open(page, { 'handfuls-scores': FULL });
            await begin(page);
            await setRun(page, { score: 350 });
            await page.evaluate(() => showMenu());
            await page.locator('#btn-end').click();
            await expect(page.locator('#name-input')).toBeFocused();
            await expect(page.locator('#tip')).not.toContainText('enough');
            await page.keyboard.type('<b>Ruth</b>');
            await page.keyboard.press('Enter');
            await expect(page.locator('#field-scores .mine')).toContainText('<b>Ruth</b>');
            expect((await scoreList(page)).map((s) => s[1])).toEqual([500, 400, 350, 300, 200]);
            await page.reload();
            await page.locator('#btn-scores').click();
            await expect(page.locator('#field-scores tbody tr')).toHaveCount(5);
            await expect(page.locator('#field-scores')).toContainText('<b>Ruth</b>');
            await expect(page.locator('#btn-home')).toBeFocused();
        });

        test('a score below the top five asks for no name', async ({ page }) => {
            await open(page, { 'handfuls-scores': FULL });
            await begin(page);
            await setRun(page, { score: 100 });
            await page.evaluate(() => endRun());
            await expect(page.locator('#name-form')).toBeHidden();
            expect((await scoreList(page)).map((s) => s[0])).toEqual(['A', 'B', 'C', 'D', 'E']);
        });

        test('closing the page without signing keeps the score', async ({ page }) => {
            await open(page, { 'handfuls-name': 'Naomi' });
            await begin(page, 2);
            await setRun(page, { score: 700 });
            await page.evaluate(() => endRun());
            await page.reload();
            expect(await scoreList(page)).toEqual([['Naomi', 700, 2]]);
        });

        test('typing a name does not play the game, and a typed name is kept on leaving', async ({ page }) => {
            await open(page);
            await begin(page);
            await setRun(page, { score: 700 });
            await page.evaluate(() => endRun());
            await page.keyboard.type('Bram 1');
            await page.locator('#btn-home').click();
            expect(await scoreList(page)).toEqual([['Bram 1', 700, 1]]);
        });

        test('nothing scored, nothing listed', async ({ page }) => {
            await open(page);
            await begin(page);
            await page.evaluate(() => endRun());
            expect(await scoreList(page)).toEqual([]);
            await expect(title(page)).toHaveText('Handfuls of Purpose');
        });

        test('a damaged list is mended, not fatal', async ({ page }) => {
            await open(page, { 'handfuls-scores': [null, 3, { name: 'X' }, { ...entry('Y', 50), field: 99 }, entry('Ruth', 90), { ...entry('Z', 1), value: '9' }] });
            expect(await scoreList(page)).toEqual([['Ruth', 90, 1]]);
            await open(page, { 'handfuls-scores': '{oops' });
            expect(await scoreList(page)).toEqual([]);
        });

        test('works when the browser refuses storage', async ({ page }) => {
            await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('no'); } }));
            await page.goto(URL);
            await begin(page);
            await setRun(page, { score: 700 });
            await page.evaluate(() => endRun());
            expect(await scoreList(page)).toEqual([['Friend', 700, 1]]);
        });
    });

    test.describe('a saved run', () => {
        test('goes on after the page is closed, dice and all', async ({ page }) => {
            await open(page);
            await begin(page, 3);
            await throwing(page, '123446', '52346');
            await press(page, ['r', '1', 'r', '2']);
            const before = await getRun(page);
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Continue field 3');
            await page.locator('#btn-start').click();
            expect(await getRun(page)).toEqual(before);
            await expect(die(page, 2)).toHaveAttribute('aria-pressed', 'true');
        });

        test('a race goes on too', async ({ page }) => {
            await open(page);
            await race(page);
            await throwing(page, '123446');
            await press(page, ['r', '1', 'b']);
            await page.reload();
            await page.locator('#btn-start').click();
            expect(await getRun(page)).toMatchObject({ mode: 'race', home: 100, day: 2 });
        });

        test('a save that makes no sense is dropped', async ({ page }) => {
            const good = { mode: 'fields', field: 2, score: 0, tries: 3, day: 1, home: 0, load: 0, lost: 0, dice: [1, 2, 3, 4, 4, 6], marks: [0, 0, 0, 0, 0, 0], phase: 'choose' };
            await open(page, { 'handfuls-run': good });
            expect(await getRun(page)).toEqual(good);
            for (const bad of [{ field: 13 }, { tries: 0 }, { day: 7 }, { home: 1500 }, { phase: 'x' }, { dice: [1, 2] }, { dice: [7, 2, 3, 4, 4, 6] },
                { dice: [2, 2, 3, 3, 4, 6] }, { marks: [0, 1, 0, 0, 0, 0] }, { mode: 'x' }, { load: -50 }, { marks: [2, 2, 2, 2, 2, 2] }]) {
                await open(page, { 'handfuls-run': { ...good, ...bad } });
                expect(await getRun(page), JSON.stringify(bad)).toBeNull();
            }
        });
    });

    test.describe('menus', () => {
        test('the menu pauses, and Escape goes back to the same dice', async ({ page }) => {
            await open(page);
            await begin(page);
            await throwing(page, '123446');
            await press(page, ['r', 'm']);
            await expect(title(page)).toHaveText('Handfuls of Purpose');
            await press(page, ['1']);
            expect((await getRun(page)).marks[0]).toBe(0);
            await press(page, ['Escape']);
            await expect(page.locator('#overlay')).toBeHidden();
            await press(page, ['1']);
            expect((await getRun(page)).marks[0]).toBe(1);
        });

        test('the scoring table opens over the game and closes back to it', async ({ page }) => {
            await open(page);
            await begin(page);
            await page.locator('#btn-help').click();
            await expect(title(page)).toHaveText('Scoring');
            await expect(page.locator('#values')).toContainText('Three pairs');
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).toBeHidden();
            await press(page, ['m']);
            await page.locator('#btn-howto').click();
            await page.locator('#btn-home').click();
            await expect(page.locator('#btn-start')).toHaveText('Continue field 1');
        });

        test('opening the menu while a result is on its way shows the result', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { pace.result = 60000; });
            await begin(page);
            await setRun(page, { home: 950 });
            await throwing(page, '123446');
            await press(page, ['r', '1', 'b', 'r']);
            await expect(page.locator('#overlay')).toBeHidden();
            await press(page, ['m']);
            await expect(title(page)).toHaveText('The field is gathered!');
        });
    });

    test.describe('fits the screen', () => {
        for (const [width, height] of [[320, 480], [320, 568], [375, 667], [430, 932], [568, 320], [667, 375], [844, 390], [768, 1024], [280, 653], [560, 480], [1280, 600], [1280, 720], [1920, 1080]]) {
            test(`${width} x ${height}`, async ({ page }) => {
                await page.setViewportSize({ width, height });
                await open(page);
                await begin(page, 10);
                await throwing(page, '123446');
                await press(page, ['r', '1']);
                const m = await page.evaluate(() => {
                    const boxes = [...document.querySelectorAll('.die, .wrap button, #canvas, #tip, .hud')].map((e) => e.getBoundingClientRect());
                    return {
                        inside: boxes.every((b) => b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight),
                        scrolls: document.documentElement.scrollHeight > innerHeight,
                        die: document.querySelector('.die').getBoundingClientRect().width,
                        scene: document.querySelector('#canvas').getBoundingClientRect().height,
                        tip: document.querySelector('#tip').scrollHeight <= document.querySelector('#tip').clientHeight,
                    };
                });
                expect(m).toMatchObject({ inside: true, scrolls: false, tip: true });
                expect(m.die).toBeGreaterThanOrEqual(44);
                expect(m.scene).toBeGreaterThanOrEqual(40);
            });
        }

        test('no errors on the page through a whole field', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await open(page);
            await page.locator('#btn-start').click();
            for (let i = 0; i < 60 && await page.locator('#overlay').isHidden(); i++) await press(page, ['r', 'a', 'b']);
            expect(errors).toEqual([]);
            await expect(page.locator('#overlay')).toBeVisible();
        });
    });
});
