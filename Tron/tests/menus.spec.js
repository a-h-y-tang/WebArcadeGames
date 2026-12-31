// Menus, high scores, saving, the mouse, pausing and fitting the window.
const { test, expect } = require('@playwright/test');
const { open, start, winPlace, finish, SETTLE } = require('./helpers');

const list = (...scores) => JSON.stringify(scores.map(([name, score, place = 1]) => ({ name, score, place })));
const FULL = list(['Ann', 500], ['Ben', 400], ['Cat', 300], ['Dan', 200], ['Eve', 100]);
const rows = (page) => page.locator('#scores tbody tr');
const stateOf = (page) => page.evaluate(() => state);

test.describe('the menu', () => {
    test('has the name, the verse, Start and High scores', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Pleasant Places');
        await expect(page.locator('#overlay-title')).toHaveText('Pleasant Places');
        await expect(page.locator('#overlay-verse')).toContainText('Psalm\u00a016:6');
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
        await expect(page.locator('#btn-scores')).toBeVisible();
        await expect(page.locator('#picker')).toBeHidden();
    });

    for (const key of ['Space', 'Enter']) {
        test(`${key} starts`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            expect(await stateOf(page)).toBe('playing');
            await expect(page.locator('#overlay')).not.toBeVisible();
        });
    }

    test('Start starts', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        expect(await stateOf(page)).toBe('playing');
    });

    test('any place reached can be chosen, by button or arrow key', async ({ page }) => {
        await open(page, { 'tron-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. Rehoboth');
        await page.locator('#btn-next').click({ force: true }); // greyed out: no more to choose
        await expect(page.locator('#pick-name')).toHaveText('3. Rehoboth');
        await expect(page.locator('#overlay-help')).toContainText('the sides are open'); // not only on the card before it
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('2. Elim');
        await expect(page.locator('#overlay-help')).toContainText('Twelve wells');
        await expect(page.locator('#overlay-sub')).toContainText('Exodus\u00a015:27');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });
});

test.describe('high scores', () => {
    test('are empty at first, and say so', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Pleasant Places');
    });

    test('a top five score is signed, listed and still there after a reload', async ({ page }) => {
        await open(page, { 'tron-scores': FULL });
        await start(page, 1);
        await finish(page, 350);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).nth(2)).toHaveText('3Ruth3501');
        await expect(rows(page).nth(2)).toHaveClass(/mine/);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).nth(2)).toContainText('Ruth');
        await expect(page.locator('#scores')).not.toContainText('Eve');
    });

    test('a score below the five is not asked for a name', async ({ page }) => {
        await open(page, { 'tron-scores': FULL });
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
    });

    test('nothing is listed for no points', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('the last name is offered again, and a blank one becomes Friend', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 50);
        await page.locator('#name-form button').click();
        await expect(rows(page).first()).toContainText('Friend');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        await finish(page, 60);
        await page.locator('#name-input').fill('  Mary   Ann  ');
        await page.keyboard.press('Enter');
        await expect(rows(page).first()).toContainText('Mary Ann');
        await page.locator('#btn-start').click();
        await finish(page, 70);
        await expect(page.locator('#name-input')).toHaveValue('Mary Ann');
    });

    test('a name is shown as text, cut to twelve letters', async ({ page }) => {
        await open(page, { 'tron-scores': list(['<b>bold</b> and more', 90]) });
        await page.locator('#btn-scores').click();
        await expect(rows(page).first().locator('td').nth(1)).toHaveText('<b>bold</b>');
    });

    for (const bad of ['not json', '{"a":1}', '[null,{"name":3,"score":5},{"name":"X","score":-1,"place":1},{"name":"Y","score":9,"place":99}]']) {
        test(`a damaged list is left out: ${bad.slice(0, 12)}`, async ({ page }) => {
            await open(page, { 'tron-scores': bad, 'tron-reached': '99', 'tron-best': 'x' });
            expect(await page.evaluate(() => mostRounds)).toBe(0);
            await page.locator('#btn-scores').click();
            await expect(rows(page)).toHaveCount(0);
            await expect(page.locator('#best')).toHaveText('0');
            expect(await page.evaluate(() => reached)).toBe(1);
        });
    }

    test('the old best is still there, as the most rounds won in one game', async ({ page }) => {
        await open(page, { 'tron-best': '4' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-goal')).toHaveText('Most rounds won in one game: 4');
        await expect(page.locator('#best')).toHaveText('0'); // it was never a score
    });

    test('a score nobody signed, or a game left halfway, is kept', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 80);
        await page.locator('#btn-home').click();
        await page.locator('#btn-start').click();
        await page.evaluate(() => { score = 120; });
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(2);
        await expect(rows(page).first()).toContainText('120');
    });

    test('the game plays when the browser blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await start(page);
        await finish(page, 50);
        await page.keyboard.type('Eli');
        await page.keyboard.press('Enter');
        await expect(rows(page).first()).toContainText('Eli');
        expect(errors).toEqual([]);
    });
});

test.describe('keys', () => {
    test('P pauses and goes on, and nothing moves between', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.press('p');
        const moved = await page.evaluate(() => { step(500); return you().x !== 5; });
        expect(moved).toBe(false);
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.keyboard.press('p');
        expect(await stateOf(page)).toBe('playing');
    });

    test('going on in the middle of a round gives a count first, and nothing jumps', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { step(place().pace * 1.5); });
        await page.keyboard.press('p');
        await page.keyboard.press('p');
        await expect(page.locator('#banner')).toHaveText('Ready');
        const r = await page.evaluate(() => {
            const seen = () => seenAt(you())[0].x;
            const before = seen();
            step(READY_MS - 1);
            const held = seen() === before;
            step(1 + place().pace / 2);
            return [held, you().x];
        });
        expect(r).toEqual([true, 7]);
        await expect(page.locator('#banner')).toBeHidden();
    });

    test('a pause during the count starts the count again', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await page.evaluate(() => step(READY_MS - 1));
        await page.keyboard.press('p');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => { step(READY_MS - 1); return phase; })).toBe('ready');
    });

    test('P does nothing on the menu', async ({ page }) => {
        await open(page);
        await page.keyboard.press('p');
        expect(await stateOf(page)).toBe('idle');
    });

    test('R starts the game over when it is paused, never in play, and Ctrl+R is left to the browser', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await page.evaluate(() => { score = 55; });
        await page.keyboard.press('r'); // it is near the keys that steer
        expect(await page.evaluate(() => [state, score])).toEqual(['playing', 55]);
        await page.keyboard.press('p');
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => score)).toBe(55);
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, score, level])).toEqual(['playing', 0, 1]);
    });

    test('a Space still held does not skip the result', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('Space');
        await finish(page, 0);
        await page.keyboard.down('Space'); // the keyboard repeating
        expect(await stateOf(page)).toBe('over');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('playing');
    });

    test('a fresh press in the first moment after the end is ignored too', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { endGame(false); });
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('over');
    });

    test('leaving the window pauses', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await stateOf(page)).toBe('paused');
    });
});

test.describe('steering', () => {
    for (const [keys, dir] of [[['ArrowUp', 'w', 'W'], 'up'], [['ArrowDown', 's', 'S'], 'down']]) {
        for (const key of keys) {
            test(`${key} turns ${dir}`, async ({ page }) => {
                await open(page);
                await start(page);
                await page.keyboard.press(key);
                expect(await page.evaluate((d) => { stride(); return you().dir === DIRS[d]; }, dir)).toBe(true);
            });
        }
    }

    for (const key of ['ArrowLeft', 'a', 'ArrowRight', 'd']) {
        test(`${key} turns when going up`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.keyboard.press('ArrowUp');
            await page.evaluate(() => stride());
            await page.keyboard.press(key);
            const dir = ['ArrowLeft', 'a'].includes(key) ? 'left' : 'right';
            expect(await page.evaluate((d) => { stride(); return you().dir === DIRS[d]; }, dir)).toBe(true);
        });
    }

    test('an arrow starts the first game', async ({ page }) => {
        await open(page);
        await page.keyboard.press('ArrowUp');
        expect(await page.evaluate(() => [state, turns[0] === DIRS.up])).toEqual(['playing', true]);
    });

    test('an arrow does not skip the result', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 0);
        await page.keyboard.press('ArrowUp');
        expect(await stateOf(page)).toBe('over');
    });
});

test.describe('during play', () => {
    test('a banner says who had the round, in the page and to a screen reader', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { ground[20][33] = 1; stride(); });
        await expect(page.locator('#banner')).toHaveText('Your round');
        await expect(page.locator('#yours')).toHaveText('1');
        await page.evaluate(() => { step(DONE_MS); });
        await expect(page.locator('#banner')).toHaveText('Ready');
        await page.evaluate(() => { step(READY_MS); ground[20][6] = 2; });
        await expect(page.locator('#banner')).toBeHidden();
        await page.evaluate(() => { stride(); });
        await expect(page.locator('#banner')).toHaveText('Your neighbour’s round');
        await expect(page.locator('#live')).toContainText('1 to 1');
    });
});

test.describe('between places', () => {
    test('the card has the verse and what comes next, and Space goes on', async ({ page }) => {
        await open(page);
        await start(page);
        await winPlace(page);
        await page.evaluate(() => step(DONE_MS));
        await expect(page.locator('#overlay-sub')).toContainText('Genesis\u00a013:9');
        await expect(page.locator('#overlay-goal')).toContainText('150');
        await expect(page.locator('#btn-start')).toHaveText('On to Elim');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('a place counts as won at once, though the page closes before its card', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await winPlace(page);
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. Elim');
        await page.locator('#btn-scores').click();
        await expect(rows(page).first()).toContainText('252');
    });

    test('leaving before the card goes on to the next place', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await winPlace(page);
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toHaveText('2. Elim');
    });

    test('what another tab has opened or won since is not lost', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await page.evaluate(() => { localStorage.setItem('tron-reached', '5'); localStorage.setItem('tron-best', '9'); });
        await winPlace(page);
        expect(await page.evaluate(() => [localStorage.getItem('tron-reached'), localStorage.getItem('tron-best'), reached, mostRounds])).toEqual(['5', '9', 5, 9]);
    });

    test('winning is signed with place 12, and play again begins at the first', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await winPlace(page);
        await page.evaluate(() => step(DONE_MS));
        await expect(page.locator('#overlay-sub')).toContainText('Zechariah\u00a02:1');
        await page.waitForTimeout(SETTLE);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page).first()).toHaveText('1Ruth25212');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => level)).toBe(1);
    });
});

test.describe('the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [500, 900], [1024, 400]]) {
        test(`the whole place shows at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const b = await page.locator('#canvas').boundingBox();
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.y).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width).toBeLessThanOrEqual(width);
            expect(b.y + b.height).toBeLessThanOrEqual(height);
            expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight])).toEqual([true, true]);
            expect(Math.max(b.width / width, b.height / height)).toBeGreaterThan(0.6);
        });
    }

    test('a walker crossing an open side is seen leaving and coming in, and never in between', async ({ page }) => {
        await open(page);
        await start(page);
        const r = await page.evaluate(() => {
            place().sides = [18, 21];
            Object.assign(you(), { x: 39, y: 19, dir: DIRS.right, path: [[38, 19], [39, 19]] });
            stride();
            clock = place().pace / 2;
            draw();
            return seenAt(you()).map(({ x, y }) => [x, y]);
        });
        // Half a square past the far edge, and half a square short of the first square.
        expect(r).toEqual([[600, 292.5], [0, 292.5]]);
    });

    test('every place is painted, with its walkers and lines, and nothing throws', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        const colours = await page.evaluate(() => PLACES.map((_, i) => {
            startGame(i + 1);
            step(READY_MS + place().pace * 5.5);
            draw();
            const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            const seen = new Set();
            for (let p = 0; p < d.length; p += 404) seen.add((d[p] << 16) | (d[p + 1] << 8) | d[p + 2]);
            return seen.size;
        }));
        for (const c of colours) expect(c).toBeGreaterThan(20);
        expect(errors).toEqual([]);
    });
});
