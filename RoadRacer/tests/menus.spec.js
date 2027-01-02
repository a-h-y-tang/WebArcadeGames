// Menus, high scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, KEYS, open, start, advance, meet, finish, five } = require('./helpers');

const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map(({ name, score, place }) => [name, score, place]), KEYS.scores);
const rows = (page) => page.locator('#scores tbody tr');
const stateNow = (page) => page.evaluate(() => state);
const hide = (page) => page.evaluate(() => window.dispatchEvent(new Event('blur')));

test.afterEach(({ page }) => { expect(page.gameErrors || []).toEqual([]); });

test.describe('the menu', () => {
    test('names the game and its verse', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Abundance of Rain');
        await expect(page.locator('#overlay-title')).toHaveText('Abundance of Rain');
        await expect(page.locator('#overlay-sub')).toContainText('1\u00a0Kings\u00a018:41');
        await expect(page.locator('#picker')).toBeHidden();
        await expect(page.locator('#btn-start')).toBeFocused();
    });

    for (const key of ['Space', 'Enter', 'ArrowUp', 'w']) {
        test(`${key} starts the run`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            expect(await page.evaluate(() => [state, level, score])).toEqual(['running', 1, 0]);
            await expect(page.locator('#overlay')).toBeHidden();
        });
    }

    test('any place reached can be started from, by key or by button, and no other', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        const name = page.locator('#pick-name');
        await expect(name).toHaveText('1. The Top of Carmel');
        await page.keyboard.press('ArrowLeft');
        await expect(name).toHaveText('1. The Top of Carmel');
        await page.keyboard.press('ArrowRight');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true });
        await expect(name).toHaveText('3. Jokneam');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });
});

test.describe('the top five', () => {
    test('is on the menu, and says so when it is empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay-title')).toHaveText('Abundance of Rain');
    });

    test('shows name, score and place', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).first()).toHaveText('1Player 19001');
        await expect(page.locator('#best')).toHaveText('900');
    });

    test('a top five score asks for a name, marks the row and remembers the name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five.slice(0, 2) });
        await start(page, 3);
        await finish(page, 850);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.locator('#name-input').fill('Lydia');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toHaveText('2Lydia8503');
        await page.reload();
        expect(await saved(page)).toEqual([['Player 1', 900, 1], ['Lydia', 850, 3], ['Player 2', 800, 1]]);
        await start(page);
        await finish(page, 10);
        await expect(page.locator('#name-input')).toHaveValue('Lydia');
    });

    test('only five are kept, and a sixth is not asked for a name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await start(page);
        await finish(page, 500); // equal to the fifth: the older one stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await start(page);
        await finish(page, 750);
        await page.locator('#name-form button').click();
        expect((await saved(page)).map((s) => s[1])).toEqual([900, 800, 750, 700, 600]);
    });

    test('a score of nothing is not asked for a name', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is shown as text, cut to length, and an empty one gets a stand-in', async ({ page }) => {
        await open(page);
        for (const [typed, shown] of [['<b>x</b>', '<b>x</b>'], ['   ', 'Friend']]) {
            await start(page);
            await finish(page, 100);
            await page.locator('#name-input').fill(typed);
            await page.keyboard.press('Enter');
            await expect(page.locator('#scores .mine td').nth(1)).toHaveText(shown);
        }
        expect(await page.evaluate(() => cleanName('  a   very long name indeed '))).toBe('a very long');
    });

    test('a name typed but not saved counts when one goes on', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 300);
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#btn-start').click();
        expect(await stateNow(page)).toBe('running');
        expect(await saved(page)).toEqual([['Ruth', 300, 1]]);
    });

    for (const how of ['over', 'paused', 'running']) {
        test(`a score is kept, once, when the page closes (${how})`, async ({ page }) => {
            await open(page, { [KEYS.name]: 'Ruth' });
            await start(page, 2);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
            }, how);
            await page.reload();
            await page.reload();
            expect(await saved(page)).toEqual([['Ruth', 700, 2]]);
        });
    }

    test('a name typed but not saved counts when the page closes', async ({ page }) => {
        await open(page, { [KEYS.name]: 'Ruth' });
        await start(page);
        await finish(page, 300);
        await page.locator('#name-input').fill('Dora');
        await page.reload();
        expect(await saved(page)).toEqual([['Dora', 300, 1]]);
    });

    test('a run paused and gone on with is in the list once, with its last score', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { distance = 2400; step(1); pauseGame(); resumeGame(); distance = 4800; step(1); pauseGame(); });
        expect((await saved(page)).map((s) => s[1])).toEqual([400]);
        await page.evaluate(() => resumeGame());
        await finish(page, 600);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        expect((await saved(page)).map((s) => s.slice(0, 2))).toEqual([['Ruth', 600]]);
    });

    test('keys held from play do not end up in the name', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('d');
        await meet(page);
        await page.evaluate(() => { distance = 6000; step(1); });
        await page.keyboard.down('d');
        await page.clock.runFor(SETTLE);
        await page.keyboard.down('d'); // a repeat
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('d');
        await page.keyboard.type('Dora rp');
        await expect(page.locator('#name-input')).toHaveValue('Dora rp');
    });
});

test.describe('saves', () => {
    test('a best score from Road Racer is in the list, once, and the places it came to are open', async ({ page }) => {
        await open(page, { [KEYS.oldBest]: '1234' });
        await expect(page.locator('#best')).toHaveText('1234');
        await page.reload();
        expect(await saved(page)).toEqual([['Friend', 1234, 4]]);
        expect(await page.evaluate(() => loadReached())).toBe(4);
    });

    test('damaged saves are ignored', async ({ page }) => {
        await open(page, {
            [KEYS.oldBest]: 'lots', [KEYS.reached]: '99.5',
            [KEYS.scores]: '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"place":2},{"name":"No","score":5,"place":77}]',
        });
        await expect(page.locator('#best')).toHaveText('10');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(1);
    });

    test('the game plays and scores with storage blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        page.gameErrors = [];
        page.on('pageerror', (e) => page.gameErrors.push(e.message));
        await page.clock.install({ time: 0 });
        await page.goto(GAME_URL);
        await page.clock.pauseAt(60_000);
        await start(page);
        await finish(page, 70);
        await page.locator('#name-form button').click();
        await expect(rows(page)).toHaveCount(1);
    });

    test('what another tab has saved is not wiped out', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(([reached, scores]) => {
            localStorage.setItem(reached, '6');
            localStorage.setItem(scores, JSON.stringify([{ name: 'Tab', score: 4000, place: 6 }]));
            distance = PLACES[0].dist;
            step(1);
        }, [KEYS.reached, KEYS.scores]);
        await finish(page, 300);
        expect(await page.evaluate((k) => localStorage.getItem(k), KEYS.reached)).toBe('6');
        expect((await saved(page)).map((s) => s[1])).toEqual([4000, 300]);
        await expect(page.locator('#best')).toHaveText('4000');
    });
});

test.describe('stopping and going on', () => {
    for (const key of ['p', 'Escape']) {
        test(`${key} pauses, and goes on`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.keyboard.press(key);
            expect(await stateNow(page)).toBe('paused');
            await expect(page.locator('#overlay-title')).toHaveText('Paused');
            await page.keyboard.press(key);
            expect(await stateNow(page)).toBe('running');
            await expect(page.locator('#overlay')).toBeHidden();
        });
    }

    test('the button above the road pauses, and Space then goes on', async ({ page }) => {
        await open(page);
        await start(page);
        await page.locator('#btn-pause').click();
        expect(await stateNow(page)).toBe('paused');
        await page.keyboard.press('Space');
        expect(await stateNow(page)).toBe('running');
        await page.keyboard.press('Space'); // must not press the pause button again
        expect(await stateNow(page)).toBe('running');
    });

    test('leaving the window pauses and lets go of the keys', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await hide(page);
        expect(await page.evaluate(() => [state, keys.left])).toEqual(['paused', false]);
    });

    test('a key meant for the road does not start the next run', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await meet(page);
        await advance(page, 10);
        for (const key of ['Space', 'Enter', 'ArrowUp', 'Escape']) await page.keyboard.press(key);
        await page.keyboard.press('ArrowLeft');
        expect(await stateNow(page)).toBe('over');
        await expect(page.locator('#overlay-score')).toBeVisible();
        await page.clock.runFor(SETTLE);
        await page.keyboard.press('ArrowLeft');
        expect(await stateNow(page)).toBe('over');
        await page.keyboard.press('ArrowUp');
        expect(await stateNow(page)).toBe('running');
    });

    test('nor does one pressed too early and let go later', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        for (const press of [page.keyboard, page.mouse]) {
            await start(page);
            await page.evaluate(() => endGame()); // no points: the button has the focus
            await page.locator('#btn-start').hover();
            await press.down(press === page.keyboard ? 'Space' : undefined);
            await page.clock.runFor(SETTLE);
            await press.up(press === page.keyboard ? 'Space' : undefined);
            expect(await stateNow(page)).toBe('over');
        }
        await page.locator('#btn-start').click();
        expect(await stateNow(page)).toBe('running');
    });

    test('Play again starts from the same place, and the menu still has it', async ({ page }) => {
        await open(page, { [KEYS.reached]: '5' });
        await start(page, 5);
        await finish(page, 0);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score, carts.length])).toEqual(['running', 5, 0, 0]);
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toHaveText('5. Sarid');
        expect(await stateNow(page)).toBe('idle');
    });
});

for (const [width, height] of [[1280, 720], [1920, 1080], [700, 400], [500, 900], [320, 480], [1024, 300], [240, 400]]) {
    test(`all of it fits a window of ${width} by ${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, { [KEYS.reached]: '12' });
        await start(page);
        await page.clock.runFor(50);
        const box = await page.locator('#canvas').boundingBox();
        expect(box.width / box.height).toBeCloseTo(2 / 3, 1);
        expect(box.height).toBeGreaterThan(height * 0.5);
        for (const id of ['#canvas', '#score', '#place', '#best', '#btn-pause']) {
            const b = await page.locator(id).boundingBox();
            expect(b.x, id).toBeGreaterThanOrEqual(0);
            expect(b.y, id).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width, id).toBeLessThanOrEqual(width);
            expect(b.y + b.height, id).toBeLessThanOrEqual(height);
        }
        expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight])).toEqual([true, true]);
    });
}

test('the board is drawn with the real pixels of the screen', async ({ browser }) => {
    const context = await browser.newContext({ deviceScaleFactor: 2 });
    const page = await context.newPage();
    await open(page);
    await page.clock.runFor(50);
    expect(await page.evaluate(() => Math.abs(canvas.width - canvas.clientWidth * 2))).toBeLessThanOrEqual(1);
    await context.close();
});
