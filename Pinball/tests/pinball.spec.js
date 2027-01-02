// The page: cards, keys, high scores and what is remembered.
const { test, expect } = require('@playwright/test');
const { GAME_URL, KEYS, five, open, begin, dropBall, lose, clearTable, settle, stored } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const rows = (page) => page.locator('#scores tbody tr');

test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('menu and play', () => {
    test('opens on a menu that says how to play', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Pinball');
        await expect(title(page)).toHaveText('Pinball');
        await expect(page.locator('#overlay-verse')).toContainText('Psalm 148');
        await expect(page.locator('#overlay-sub')).toContainText('lamp');
        await expect(page.locator('#btn-start')).toBeFocused();
        await expect(page.locator('#btn-continue')).toBeHidden();
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('Space starts, Space launches, and the ball really reaches the table', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => run.ball.held)).toBe(true);
        await page.keyboard.press('Space');
        await expect.poll(() => page.evaluate(() => run.ball.out || run.saved || run.balls < 3)).toBe(true);
    });

    test('Space still held from the menu does not launch', async ({ page }) => {
        await open(page);
        await page.keyboard.down('Space'); // a button answers Space when it is let go
        await page.keyboard.up('Space');
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => [screen, run.balls])).toEqual(['playing', 3]);
    });

    for (const [side, keys] of [['left', ['ArrowLeft', 'z', 'a', 'A']], ['right', ['ArrowRight', '/', 'l', 'd']]]) {
        test(`the ${side} flipper answers ${keys.join(' ')}`, async ({ page }) => {
            await open(page);
            await begin(page);
            for (const key of keys) {
                await page.keyboard.down(key);
                expect(await page.evaluate((s) => run.held[s], side), key).toBe(true);
                await page.keyboard.up(key);
                expect(await page.evaluate((s) => run.held[s], side), key).toBe(false);
            }
        });
    }

    test('letting go of one of two keys for a flipper keeps it up', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('z');
        await page.keyboard.up('z');
        expect(await page.evaluate(() => run.held.left)).toBe(true);
    });

    test('the mouse launches, then works the flipper on its side', async ({ page }) => {
        await open(page);
        await begin(page);
        const box = await page.locator('#canvas').boundingBox();
        const at = (fx) => page.mouse.move(box.x + box.width * fx, box.y + box.height / 2);
        await at(0.2);
        await page.mouse.down();
        expect(await page.evaluate(() => [run.ball.held, run.held.left])).toEqual([false, false]);
        await page.mouse.up();
        await page.mouse.down();
        expect(await page.evaluate(() => run.held)).toEqual({ left: true, right: false });
        await page.mouse.up();
        await at(0.8);
        await page.mouse.down();
        expect(await page.evaluate(() => run.held)).toEqual({ left: false, right: true });
        await page.mouse.up();
        expect(await page.evaluate(() => run.held)).toEqual({ left: false, right: false });
    });

    test('pausing stops the ball, and resuming gives a moment to get ready', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { autoRun = true; Object.assign(run.ball, { x: 179, y: 100, vx: 0, vy: 0, held: false, out: true }); });
        await page.keyboard.press('p');
        await expect(title(page)).toHaveText('Paused');
        const y = await page.evaluate(() => run.ball.y);
        await page.waitForTimeout(150);
        expect(await page.evaluate(() => run.ball.y)).toBe(y);
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => [run.ball.y, ready > 0])).toEqual([y, true]);
        await expect.poll(() => page.evaluate(() => run.ball.y)).not.toBe(y);
    });

    test('losing the window pauses and lets the flippers go', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.down('ArrowLeft');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(title(page)).toHaveText('Paused');
        await page.keyboard.up('ArrowLeft');
        expect(await page.evaluate(() => run.held.left)).toBe(false);
    });

    test('a lost ball is counted, and one saved is not', async ({ page }) => {
        await open(page);
        await begin(page);
        await dropBall(page);
        await expect(page.locator('#balls')).toHaveText('2');
        await page.evaluate(() => {
            launch(run);
            Object.assign(run.ball, { x: 179, y: 612, vy: 500, out: true });
            tick();
        });
        await expect(page.locator('#balls')).toHaveText('2');
        await expect(page.locator('#live')).toContainText('saved');
    });

    test('the sound button turns the bells off and is remembered', async ({ page }) => {
        await open(page);
        await begin(page);
        await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'true');
        await page.locator('#btn-sound').click();
        await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'false');
        expect(await page.evaluate(() => run.ball.held)).toBe(true); // and did not launch
        await page.reload();
        await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'false');
    });
});

test.describe('the course of a run', () => {
    test('clearing a table opens the next, with a ball more', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearTable(page);
        await expect(title(page)).toHaveText('Table 1 is alight!');
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [run.table, run.balls, run.score, run.ball.held])).toEqual([1, 4, 1250, true]);
        expect(await stored(page, KEYS.reached)).toBe(2);
    });

    test('presses left over from play do not skip the card', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearTable(page);
        await page.keyboard.press('Space');
        await expect(title(page)).toHaveText('Table 1 is alight!');
    });

    test('the last table ends in a win', async ({ page }) => {
        await open(page);
        await begin(page, 11);
        await clearTable(page);
        await expect(title(page)).toHaveText('Every lamp is lit!');
        await settle(page);
        await expect(rows(page)).toHaveCount(1);
    });

    test('open tables can be picked from the menu', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. The Moon');
        await page.locator('#btn-forward').dispatchEvent('click'); // dimmed: it does nothing
        await expect(page.locator('#pick-name')).toHaveText('3. The Moon');
        await page.locator('#btn-back').click();
        await expect(page.locator('#pick-name')).toHaveText('2. The Sun');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => run.table)).toBe(1);
    });

    test('a closed page is carried on from where it was', async ({ page }) => {
        await open(page);
        await begin(page, 2);
        await page.evaluate(() => {
            run.score = 777;
            run.lit[1] = true;
            run.balls = 2;
            Object.assign(run.ball, { x: 100, y: 400, vx: 50, vy: -60, held: false, out: true });
        });
        await page.reload(); // leaving saves it
        await expect(page.locator('#btn-continue')).toBeFocused();
        await page.evaluate(() => { autoRun = false; });
        await page.locator('#btn-continue').click();
        expect(await page.evaluate(() => [run.table, run.score, run.balls, run.lit[1], run.ball.x, run.ball.vy]))
            .toEqual([2, 777, 2, true, 100, -60]);
    });

    test('a run taken over in another tab is given up here, and scored once', async ({ page, context }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { run.score = 500; pause(); });
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.locator('#btn-start').click(); // a new game: the 500 goes on the list
        await expect(title(page)).toHaveText('Pinball');
        await expect(page.locator('#btn-continue')).toBeVisible();
        expect((await stored(page, KEYS.scores)).map((s) => s.score)).toEqual([500]);
        expect((await stored(page, KEYS.save)).score).toBe(0);
    });

    test('a spoiled save is ignored', async ({ page }) => {
        const good = { table: 1, score: 5, balls: 2, saver: 0, saved: false, lit: [false, false, false, false, false, false], ball: { x: 365, y: 580, vx: 0, vy: 0, held: true, out: false } };
        await open(page);
        const ok = (save) => page.evaluate(([k, s]) => { localStorage.setItem(k, JSON.stringify(s)); return !!loadRun(); }, [KEYS.save, save]);
        expect(await ok(good)).toBe(true);
        for (const bad of [
            null, 7, 'x', {}, { ...good, table: 12 }, { ...good, table: -1 }, { ...good, score: -5 }, { ...good, balls: 0 }, { ...good, balls: 99 },
            { ...good, lit: [true] }, { ...good, lit: good.lit.map(() => true) }, { ...good, lit: good.lit.map(() => 'x') }, { ...good, saver: 1e9 },
            { ...good, ball: null }, { ...good, ball: { ...good.ball, x: 9999 } }, { ...good, ball: { ...good.ball, held: false, vx: null } },
        ]) expect(await ok(bad), JSON.stringify(bad)).toBe(false);
    });
});

test.describe('high scores', () => {
    test('a first score is signed, kept, and found from the menu', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 1500);
        await expect(title(page)).toHaveText('The last ball is down');
        await expect(page.locator('#name-input')).toBeFocused();
        await settle(page);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveText(['1Miriam15001']);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(title(page)).toHaveText('High scores');
        await expect(rows(page)).toHaveText(['1Miriam15001']);
        await expect(page.locator('#best')).toHaveText('1500');
    });

    test('only the best five are kept', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 7500);
        await settle(page);
        await page.locator('#name-input').fill('Asaph');
        await page.locator('#name-form button').click();
        expect((await stored(page, KEYS.scores)).map((s) => s.name)).toEqual(['Player 1', 'Player 2', 'Asaph', 'Player 3', 'Player 4']);
        await expect(page.locator('#scores .mine')).toContainText('Asaph');
    });

    test('a score below the five asks for no name, nor does nothing at all', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 5000);
        await expect(page.locator('#name-form')).toBeHidden();
        await settle(page);
        await page.evaluate(() => localStorage.clear());
        await begin(page);
        await lose(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('the score is kept even if the page is closed before it is signed', async ({ page }) => {
        await open(page, { [KEYS.name]: 'Ruth' });
        await begin(page);
        await lose(page, 300);
        await page.reload();
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Ruth', score: 300, table: 1 }]);
    });

    test('flipper keys still going from play are not typed into the name', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 300);
        await page.keyboard.press('z');
        await expect(page.locator('#name-input')).toHaveValue('');
        await settle(page);
        await page.keyboard.press('z');
        await expect(page.locator('#name-input')).toHaveValue('z');
    });

    test('names are shown as text, whatever they hold', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 10, table: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1<b>x</b>101']);
    });

    test('a spoiled list is mended', async ({ page }) => {
        await open(page, { [KEYS.scores]: [null, 4, { name: 3, score: 3, table: 1 }, { name: 'Dan', score: 50, table: 99 }, { name: '  ', score: 20, table: 2 }, { name: 'Gad', score: 90, table: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1Gad901', '2Player202']);
    });

    test('works without storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        page.gameErrors = [];
        page.on('pageerror', (e) => page.gameErrors.push(e.message));
        await page.goto(GAME_URL);
        await begin(page);
        await lose(page, 400);
        await expect(rows(page)).toHaveCount(1);
    });

    test('a run left for a new one still counts', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { run.score = 640; pause(); goHome(); });
        await page.locator('#btn-start').click();
        expect((await stored(page, KEYS.scores))[0].score).toBe(640);
    });
});

test('the game browser lists it', async ({ page }) => {
    await open(page);
    const entry = require('../../game-browser/src/assets/games.json').find((g) => g.dir === 'Pinball');
    expect(entry.name).toBe('Pinball');
    expect(entry.description).toContain('Psalm 148');
});
