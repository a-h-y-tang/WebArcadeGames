// Menus, high scores, saving, keys, the mouse, pausing and fitting the window.
const { test, expect } = require('@playwright/test');
const { open, start, winMatch, finish, SETTLE } = require('./helpers');

const NAME = 'Streets of the City';
const list = (...scores) => JSON.stringify(scores.map(([name, score, street = 1]) => ({ name, score, street })));
const FULL = list(['Ann', 500], ['Ben', 400], ['Cat', 300], ['Dan', 200], ['Eve', 100]);
const rows = (page) => page.locator('#scores tbody tr');
const stateOf = (page) => page.evaluate(() => state);

test.describe('the menu', () => {
    test('has the name, the verse, Start and High scores', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle(NAME);
        await expect(page.locator('#overlay-title')).toHaveText(NAME);
        await expect(page.locator('#overlay-verse')).toContainText('Zechariah\u00a08:5');
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
        await expect(page.locator('#btn-scores')).toBeVisible();
        await expect(page.locator('#picker')).toBeHidden();
    });

    for (const key of ['Space', 'Enter', 'ArrowUp', 's']) {
        test(`${key} starts`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            expect(await stateOf(page)).toBe('playing');
            await expect(page.locator('#overlay')).not.toBeVisible();
        });
    }

    test('any street reached can be chosen, by button or arrow key', async ({ page }) => {
        await open(page, { 'pong-reached': '3' });
        const names = await page.evaluate(() => STREETS.map((s, i) => `${i + 1}. ${s.name}`));
        await expect(page.locator('#pick-name')).toHaveText(names[2]);
        await page.locator('#btn-next').click({ force: true }); // greyed out: no more to choose
        await expect(page.locator('#pick-name')).toHaveText(names[2]);
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText(names[1]);
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText(names[0]);
        await page.keyboard.press('ArrowRight');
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
        await expect(page.locator('#overlay-title')).toHaveText(NAME);
    });

    test('a top five score is signed, listed and still there after a reload', async ({ page }) => {
        await open(page, { 'pong-scores': FULL });
        await start(page);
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

    test('a score below the five, or of nothing, is not asked for a name', async ({ page }) => {
        await open(page, { 'pong-scores': FULL });
        await start(page);
        await finish(page, 100); // equal to the fifth, which came first
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await page.evaluate(() => localStorage.removeItem('pong-scores'));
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
        await page.locator('#btn-start').click();
        await finish(page, 60);
        await page.locator('#name-input').fill('  Mary   Ann  ');
        await page.keyboard.press('Enter');
        await expect(rows(page).first()).toContainText('Mary Ann');
        await page.locator('#btn-start').click();
        await finish(page, 70);
        await expect(page.locator('#name-input')).toHaveValue('Mary Ann');
    });

    test('a second player types over the last name', async ({ page }) => {
        await open(page, { 'pong-name': 'Hannah' });
        await start(page);
        await finish(page, 50);
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page).first().locator('td').nth(1)).toHaveText('Ruth');
    });

    test('a name with W, S or P in it is typed, not played', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 50);
        await page.keyboard.type('Wes P');
        await expect(page.locator('#name-input')).toHaveValue('Wes P');
        expect(await stateOf(page)).toBe('over');
    });

    test('a name is shown as text, cut to twelve letters', async ({ page }) => {
        await open(page, { 'pong-scores': list(['<b>bold</b> and more', 90]) });
        await page.locator('#btn-scores').click();
        await expect(rows(page).first().locator('td').nth(1)).toHaveText('<b>bold</b>');
    });

    for (const bad of ['not json', '{"a":1}', '[null,{"name":3,"score":5},{"name":"X","score":-1,"street":1},{"name":"Y","score":9,"street":99}]']) {
        test(`a damaged list is left out: ${bad.slice(0, 12)}`, async ({ page }) => {
            await open(page, { 'pong-scores': bad, 'pong-reached': '99', 'pong-best': 'x' });
            expect(await page.evaluate(() => [bestRally, reached])).toEqual([0, 1]);
            await expect(page.locator('#best')).toHaveText('0');
            await page.locator('#btn-scores').click();
            await expect(rows(page)).toHaveCount(0);
        });
    }

    test('the old best rally is still there, beside the scores', async ({ page }) => {
        await open(page, { 'pong-best': '17' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-goal')).toHaveText('Longest rally: 17');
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

test.describe('keys and the mouse', () => {
    for (const [key, way] of [['ArrowUp', -1], ['w', -1], ['W', -1], ['ArrowDown', 1], ['s', 1], ['S', 1]]) {
        test(`${key} moves the bat ${way < 0 ? 'up' : 'down'} until it is let go`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.keyboard.down(key);
            await page.evaluate(() => step(100));
            await page.keyboard.up(key);
            const r = await page.evaluate(() => { const y = you.y; step(100); return [y, you.y]; });
            expect(Math.sign(r[0] - 250)).toBe(way);
            expect(r[1]).toBe(r[0]);
        });
    }

    test('letting go of a key with Shift now held still stops the bat', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('w');
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'W', shiftKey: true, bubbles: true })));
        expect(await page.evaluate(() => held.up)).toBe(false);
    });

    test('the bat follows the mouse, off the board too', async ({ page }) => {
        await open(page);
        await start(page);
        const b = await page.locator('#canvas').boundingBox();
        await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.25);
        expect(await page.evaluate(() => you.y)).toBeCloseTo(0.25 * 532 - 16, 0);
        await page.mouse.move(2, b.y + b.height * 0.75);
        expect(await page.evaluate(() => you.y)).toBeCloseTo(0.75 * 532 - 16, 0);
    });

    test('Space in play changes nothing, even after Start was clicked', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.evaluate(() => { points.yours = 5; });
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, points.yours])).toEqual(['playing', 5]);
    });

    test('an arrow while paused does not throw the match away', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { points.yours = 5; });
        await page.keyboard.press('p');
        await page.keyboard.press('ArrowUp');
        expect(await page.evaluate(() => [state, points.yours])).toEqual(['paused', 5]);
    });

    test('an arrow still held as the match ends does not skip the result', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowUp');
        await finish(page, 0);
        await page.keyboard.down('ArrowUp'); // the keyboard repeating
        expect(await stateOf(page)).toBe('over');
        await page.keyboard.up('ArrowUp');
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('playing');
    });

    test('a press in the first moment after the end is ignored', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { endGame(false); });
        await page.keyboard.press('Space');
        expect(await stateOf(page)).toBe('over');
    });

    test('a key held across a pause or a card still moves the bat', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowDown');
        await page.keyboard.press('p');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => { step(100); return you.y; })).toBeGreaterThan(280);
        await page.keyboard.up('ArrowDown');
        await winMatch(page);
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('ArrowUp');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => { step(100); return [level, you.y < 220]; })).toEqual([2, true]);
    });

    test('Ctrl+S and the like are left to the browser', async ({ page }) => {
        await open(page);
        await start(page);
        const r = await page.evaluate(() => {
            const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return [e.defaultPrevented, held.down];
        });
        expect(r).toEqual([false, false]);
    });
});

test.describe('pausing', () => {
    test('P pauses and goes on, after a short count, and nothing moves between', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        const at = () => page.evaluate(() => { step(100); return ball.x; });
        const x = await at();
        expect(await at()).toBe(x);
        await page.keyboard.press('p');
        await expect(page.locator('#banner')).toHaveText('Ready');
        expect(await at()).toBe(x);
        const r = await page.evaluate(() => { step(RESUME_MS); return [state, ball.x]; });
        expect(r[0]).toBe('playing');
        expect(r[1]).not.toBe(x);
        await expect(page.locator('#banner')).toBeHidden();
    });

    test('a card takes the focus when it opens, for a screen reader', async ({ page }) => {
        await open(page);
        const inside = () => page.evaluate(() => overlay.contains(document.activeElement));
        await start(page);
        expect(await inside()).toBe(false);
        await page.keyboard.press('p');
        expect(await inside()).toBe(true);
        await page.locator('#btn-home').click();
        expect(await inside()).toBe(true);
    });

    test('P does nothing on the menu', async ({ page }) => {
        await open(page);
        await page.keyboard.press('p');
        expect(await stateOf(page)).toBe('idle');
    });

    test('leaving the window pauses, and lets go of the keys', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowUp');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, held.up])).toEqual(['paused', false]);
    });
});

test.describe('during play', () => {
    test('the figures and a banner say who had the point, in the page and to a screen reader', async ({ page }) => {
        await open(page);
        await start(page);
        const friendName = await page.evaluate(() => street().friend);
        await expect(page.locator('#friend-name')).toHaveText(friendName);
        await page.evaluate(() => endPoint('yours'));
        await expect(page.locator('#yours')).toHaveText('1');
        await expect(page.locator('#banner')).toHaveText('Your point');
        await page.evaluate(() => endPoint('theirs'));
        await expect(page.locator('#theirs')).toHaveText('1');
        await expect(page.locator('#banner')).toHaveText(`${friendName}’s point`);
        await expect(page.locator('#live')).toContainText('1 to 1');
        await page.evaluate(() => step(SERVE_MS));
        await expect(page.locator('#banner')).toBeHidden();
    });
});

test.describe('between streets', () => {
    test('the card has the verse and what comes next, and Space goes on', async ({ page }) => {
        await open(page);
        await start(page);
        await winMatch(page, 3);
        const [here, next] = await page.evaluate(() => STREETS);
        await expect(page.locator('#overlay-sub')).toContainText(here.ref.replaceAll(' ', '\u00a0'));
        await expect(page.locator('#overlay-goal')).toHaveText('7 points to 3: 200 more for the margin.');
        await expect(page.locator('#btn-start')).toHaveText(`On to ${next.name}`);
        await expect(page.locator('#overlay-help')).toContainText(next.note);
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('a match won stays won when the page is closed, with its score', async ({ page }) => {
        await open(page);
        await start(page);
        await winMatch(page);
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
        await page.locator('#btn-scores').click();
        await expect(rows(page).first()).toContainText('450');
    });

    test('losing offers the same street again, with a new score', async ({ page }) => {
        await open(page, { 'pong-reached': '4' });
        await start(page, 4);
        await finish(page, 0);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score])).toEqual(['playing', 4, 0]);
    });

    test('what another tab has opened or won since is not lost', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { localStorage.setItem('pong-reached', '5'); localStorage.setItem('pong-best', '30'); rally = 8; countHit('yours'); });
        await winMatch(page);
        expect(await page.evaluate(() => [localStorage.getItem('pong-reached'), localStorage.getItem('pong-best'), reached, bestRally])).toEqual(['5', '30', 5, 30]);
    });

    test('winning is signed with street 12, and play again begins at the first', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await winMatch(page);
        await expect(page.locator('#overlay-sub')).toContainText(await page.evaluate(() => STREETS[11].ref.replaceAll(' ', '\u00a0')));
        await page.waitForTimeout(SETTLE);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page).first()).toHaveText('1Ruth45012');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => level)).toBe(1);
    });
});

test.describe('the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [500, 900], [1024, 400]]) {
        test(`the whole street shows at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const b = await page.locator('#canvas').boundingBox();
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.y).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width).toBeLessThanOrEqual(width);
            expect(b.y + b.height).toBeLessThanOrEqual(height);
            expect(b.width / b.height).toBeCloseTo(700 / 532, 1);
            expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight])).toEqual([true, true]);
            expect(Math.max(b.width / width, b.height / height)).toBeGreaterThan(0.6);
        });
    }

    test('every street is painted and nothing throws', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        const colours = await page.evaluate(() => STREETS.map((_, i) => {
            startGame(i + 1);
            step(100);
            draw();
            const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            const seen = new Set();
            for (let p = 0; p < d.length; p += 404) seen.add((d[p] << 16) | (d[p + 1] << 8) | d[p + 2]);
            return seen.size;
        }));
        for (const c of colours) expect(c).toBeGreaterThan(15);
        expect(errors).toEqual([]);
    });
});
