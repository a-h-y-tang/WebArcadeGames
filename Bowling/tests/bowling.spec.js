// The page: aiming, the rolling ball, the cards, the lanes and the high scores.
const { test, expect } = require('@playwright/test');
const { GAME_URL, BALL_MS, open, start, finish, OPEN, PERFECT } = require('./helpers');

const step = (page, ms) => page.evaluate((n) => { for (let t = 0; t < n; t += 20) step(20); }, ms);
const row = (page) => page.locator('#scores tbody tr');

test.describe('the menu', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('shows the name, how to play and a start button', async ({ page }) => {
        await expect(page).toHaveTitle('Bowling');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-title')).toHaveText('Bowling');
        await expect(page.locator('#overlay-verse')).toContainText('1 Corinthians 10:31');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => state)).toBe('aiming');
    });

    test('Space starts a game, without bowling a ball', async ({ page }) => {
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, rolls.length])).toEqual(['aiming', 0]);
    });

    test('only the first lane is open at first', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('High scores is on the menu, and says when there are none', async ({ page }) => {
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Bowling');
    });
});

test.describe('aiming', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('the ball is never set down where it would strike', async ({ page }) => {
        const spots = await page.evaluate(() => LANES.flatMap((_, n) => {
            startGame(n + 1);
            return Array.from({ length: 20 }, () => {
                const x = landing(aim * AIM_RANGE);
                roll(0);
                nextBall();
                return x;
            });
        }));
        for (const x of spots) expect(Math.abs(x)).toBeGreaterThan(0.62);
    });

    test('a tap of an arrow key nudges the ball, holding it slides it at one speed', async ({ page }) => {
        await page.evaluate(() => { aim = 0; });
        await page.keyboard.press('ArrowRight');
        const nudge = await page.evaluate(() => aim);
        expect(nudge).toBeGreaterThan(0);
        expect(nudge).toBeLessThan(0.06);
        await page.keyboard.press('a');
        expect(await page.evaluate(() => aim)).toBeCloseTo(0, 5);
        await page.keyboard.down('ArrowLeft');
        await step(page, 400);
        const once = await page.evaluate(() => aim);
        await page.keyboard.up('ArrowLeft');
        await step(page, 400);
        expect(once).toBeLessThan(-0.2);
        expect(await page.evaluate(() => aim)).toBe(once);
    });

    test('the aim stops at the edge', async ({ page }) => {
        await page.keyboard.down('d');
        await step(page, 5000);
        expect(await page.evaluate(() => aim)).toBe(1);
    });

    test('a key held while the window loses focus is let go', async ({ page }) => {
        await page.keyboard.down('ArrowLeft');
        await page.evaluate(() => { window.dispatchEvent(new Event('blur')); aim = 0; });
        await step(page, 300);
        expect(await page.evaluate(() => aim)).toBe(0);
    });

    test('the ball follows the mouse and a click bowls it from there', async ({ page }) => {
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8);
        expect(await page.evaluate(() => aim)).toBeCloseTo(0, 1);
        await page.mouse.down();
        await page.mouse.up();
        expect(await page.evaluate(() => [state, rolls[0]])).toEqual(['rolling', 10]);
    });

    test('the next ball waits under a resting mouse, until the keys take over', async ({ page }) => {
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.8);
        const there = await page.evaluate(() => aim);
        await page.mouse.down();
        await page.mouse.up();
        await step(page, BALL_MS);
        expect(await page.evaluate(() => [state, aim])).toEqual(['aiming', there]);
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Space');
        await step(page, BALL_MS);
        expect(await page.evaluate(() => aim === startAim())).toBe(true);
    });

    test('the buttons aim and bowl too', async ({ page }) => {
        await page.evaluate(() => { aim = 0; });
        await page.locator('#btn-left').click();
        expect(await page.evaluate(() => aim)).toBeLessThan(0);
        await page.locator('#btn-right').focus();
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => aim)).toBeCloseTo(0, 5);
        await page.locator('#btn-bowl').click();
        expect(await page.evaluate(() => state)).toBe('rolling');
    });

    test('Enter held on the Bowl button bowls once', async ({ page }) => {
        await page.locator('#btn-bowl').focus();
        await page.keyboard.down('Enter');
        await step(page, BALL_MS);
        await page.keyboard.down('Enter');
        expect(await page.evaluate(() => [state, rolls.length])).toEqual(['aiming', 1]);
    });

    test('a key event without a key, as autofill sends, does no harm', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.evaluate(() => { for (const type of ['keydown', 'keyup']) document.dispatchEvent(new Event(type)); });
        expect(errors).toEqual([]);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await page.evaluate(() => { roll(3); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true })); });
        expect(await page.evaluate(() => rolls.length)).toBe(1);
    });
});

test.describe('the rolling ball', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('pins and score wait until the ball gets there', async ({ page }) => {
        await page.evaluate(() => { aim = 0.37; throwBall(); }); // eight pins
        await step(page, 300);
        expect(await page.evaluate(() => shownPins().length)).toBe(10);
        await expect(page.locator('#scorecard .balls td').first()).toHaveText('');
        await step(page, 1400);
        expect(await page.evaluate(() => shownPins().length)).toBe(2);
        await expect(page.locator('#scorecard .balls td').first()).toHaveText('8');
        await expect(page.locator('#message')).toContainText('8 pins');
    });

    test('a strike is called, and the rack is not set again before it is seen', async ({ page }) => {
        await page.evaluate(() => { aim = 0; throwBall(); });
        await step(page, 1700);
        await expect(page.locator('#message')).toContainText('Strike');
        expect(await page.evaluate(() => shownPins().length)).toBe(0);
        await step(page, BALL_MS);
        expect(await page.evaluate(() => [state, shownPins().length])).toEqual(['aiming', 10]);
        await expect(page.locator('#frame-no')).toHaveText('2/10');
    });

    test('no key, click or held Space bowls a second ball meanwhile', async ({ page }) => {
        await page.keyboard.down('Space');
        await page.keyboard.down('Space'); // a repeat
        await step(page, BALL_MS);
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => [state, rolls.length])).toEqual(['aiming', 1]);
        await page.keyboard.up('Space');
        await page.evaluate(() => { throwBall(); throwBall(); });
        expect(await page.evaluate(() => rolls.length)).toBe(2);
    });

    test('takes as long on a fast screen as on a slow one', async ({ page }) => {
        const times = await page.evaluate(() => [8, 16, 40].map((ms) => {
            startGame(1);
            throwBall();
            let t = 0;
            while (state === 'rolling') { step(ms); t += ms; }
            return t;
        }));
        expect(Math.max(...times) - Math.min(...times)).toBeLessThanOrEqual(80);
    });

    test('the result does not show before the last ball is home', async ({ page }) => {
        await page.evaluate(() => { for (let i = 0; i < 19; i++) roll(0); aim = 1; throwBall(); });
        await step(page, 500);
        await expect(page.locator('#overlay')).toBeHidden();
        await step(page, BALL_MS);
        await expect(page.locator('#overlay')).toBeVisible();
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('a whole perfect game by keyboard', async ({ page }) => {
        await page.evaluate(() => { startAim = () => 0; startGame(1); });
        for (let i = 0; i < 12; i++) {
            await page.keyboard.press('Space');
            await step(page, BALL_MS);
        }
        await expect(page.locator('#total')).toHaveText('300');
        await expect(page.locator('#overlay-title')).toHaveText('A Perfect Game!');
    });
});

test.describe('pausing and leaving', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('Esc stops everything and Esc goes on', async ({ page }) => {
        await page.evaluate(() => { aim = 0.37; throwBall(); });
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await step(page, BALL_MS);
        expect(await page.evaluate(() => state)).toBe('rolling');
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
        await step(page, BALL_MS);
        expect(await page.evaluate(() => [state, rolls])).toEqual(['aiming', [8]]);
    });

    test('Menu then Carry on keeps the game, Home gives it up', async ({ page }) => {
        await page.evaluate(() => { roll(4); });
        await page.locator('#btn-menu').click();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => rolls)).toEqual([4]);
        await page.locator('#btn-menu').click();
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Bowling');
        expect(await page.evaluate(() => [state, rolls.length, loadScores().length])).toEqual(['idle', 0, 0]);
    });

    test('R starts the game again, and drops a ball on its way', async ({ page }) => {
        await page.evaluate(() => { roll(4); throwBall(); });
        await page.keyboard.press('r');
        await step(page, BALL_MS);
        expect(await page.evaluate(() => [state, rolls.length])).toEqual(['aiming', 0]);
    });

    test('the keyboard cannot reach the game behind a card', async ({ page }) => {
        await page.keyboard.press('Escape');
        for (let i = 0; i < 8; i++) {
            await page.keyboard.press('Tab');
            expect(await page.evaluate(() => !!document.activeElement.closest('#play'))).toBe(false);
        }
    });
});

test.describe('the lanes', () => {
    test('reaching the target opens the next lane, and the browser remembers', async ({ page }) => {
        await open(page);
        await finish(page, OPEN(9)); // 90
        await expect(page.locator('#btn-start')).toHaveText('On to lane 2');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [lane, state])).toEqual([2, 'aiming']);
        await page.reload();
        await expect(page.locator('#picker')).toBeVisible();
        await expect(page.locator('#pick-name')).toContainText('2.');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toContainText('1.');
        await page.locator('#btn-prev').click({ force: true }); // there is none before
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => lane)).toBe(1);
    });

    test('falling short offers the same lane again', async ({ page }) => {
        await open(page);
        await finish(page, OPEN(2));
        await expect(page.locator('#overlay-sub')).toContainText('to pass');
        await expect(page.locator('#btn-start')).toHaveText('Bowl again');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [lane, rolls.length, reached])).toEqual([1, 0, 1]);
    });

    test('passing an old lane does not close later ones', async ({ page }) => {
        await open(page, { 'bowling-reached': '7' });
        await finish(page, PERFECT, 2);
        expect(await page.evaluate(() => loadReached())).toBe(7);
    });

    test('the last lane ends the year', async ({ page }) => {
        await open(page, { 'bowling-reached': '12' });
        await finish(page, [...Array(11).fill(10), 9], 12);
        await expect(page.locator('#overlay-title')).toHaveText('All Twelve Lanes!');
        await expect(page.locator('#btn-start')).toHaveText('Bowl again');
    });

    test('the lane tells of its slope, its sway and the score to pass', async ({ page }) => {
        await open(page, { 'bowling-reached': '12' });
        for (let n = 1; n <= 12; n++) {
            await start(page, n);
            const l = await page.evaluate(() => LANES[lane - 1]);
            await expect(page.locator('#target')).toHaveText(String(l.target));
            const about = page.locator('#lane-about');
            if (l.slope) await expect(about).toContainText(l.slope > 0 ? 'Slopes right' : 'Slopes left');
            if (l.turns) {
                await page.evaluate(() => { roll(10); nextBall(); });
                await expect(about).toContainText(l.slope > 0 ? 'Slopes left' : 'Slopes right');
            }
        }
    });
});

test.describe('high scores', () => {
    const five = [150, 140, 130, 120, 110].map((score, i) => ({ name: `P${i}`, score, lane: 1 }));
    const saved = { 'bowling-scores': JSON.stringify(five) };

    test('a first score asks for a name and is kept with it', async ({ page }) => {
        await open(page);
        await finish(page, OPEN(9));
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(row(page)).toHaveCount(1);
        await expect(row(page).first()).toContainText('Ruth');
        await expect(row(page).first()).toHaveClass('mine');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(row(page).first()).toContainText(/Ruth\s*90\s*1/);
        // The name is offered next time.
        await finish(page, OPEN(8));
        await expect(page.locator('#name-input')).toHaveValue('Ruth');
    });

    test('the handicap of a harder lane is added', async ({ page }) => {
        await open(page, { 'bowling-reached': '12' });
        await finish(page, OPEN(9), 6);
        const bonus = await page.evaluate(() => handicap(6));
        await expect(page.locator('#overlay-score')).toHaveText(`90 + ${bonus} = ${90 + bonus}`);
        await page.locator('#name-form button').click();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 90 + bonus, lane: 6 }]);
    });

    test('only five are kept, and an equal score goes below the older one', async ({ page }) => {
        await open(page, saved);
        await finish(page, [...Array(18).fill(7).map((n, i) => (i % 2 ? 3 : 7)), 7, 0]); // 9 × 17 + 7 = 160
        await page.locator('#name-input').fill('New');
        await page.locator('#name-form button').click();
        expect(await page.evaluate(() => loadScores().map((s) => s.name))).toEqual(['New', 'P0', 'P1', 'P2', 'P3']);
        expect(await page.evaluate(() => [rankOf(120), rankOf(121), rankOf(140)])).toEqual([-1, 4, 3]);
    });

    test('a score below the five, or of nothing, asks for no name', async ({ page }) => {
        await open(page, saved);
        await finish(page, OPEN(9));
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(row(page)).toHaveCount(5);
        await page.evaluate(() => localStorage.clear());
        await finish(page, OPEN(0));
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a score nobody signed is kept all the same', async ({ page }) => {
        await open(page);
        await finish(page, OPEN(9));
        await page.locator('#btn-home').click();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 90, lane: 1 }]);
    });

    test('so is one whose page is closed on the last ball, once', async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            startGame(1);
            for (let i = 0; i < 19; i++) roll(i % 2 ? 0 : 8);
            aim = 1;
            throwBall();
            window.dispatchEvent(new Event('pagehide'));
            window.dispatchEvent(new Event('pagehide'));
        });
        expect(await page.evaluate(() => loadScores().length)).toBe(1);
        expect(await page.evaluate(() => state)).toBe('idle');
    });

    test('names are trimmed, cut to twelve and never read as HTML', async ({ page }) => {
        await open(page);
        await finish(page, OPEN(9));
        await page.locator('#name-input').evaluate((el) => { el.removeAttribute('maxlength'); el.value = '  <b>Bo</b> of the hall'; });
        await page.locator('#name-form button').click();
        await expect(row(page).first().locator('td').nth(1)).toHaveText('<b>Bo</b> of');
    });

    test('damaged storage is put right', async ({ page }) => {
        for (const bad of ['nonsense', '{}', 'null', '[null,{"name":5,"score":9,"lane":1},{"name":"a","score":-4,"lane":1},{"name":"b","score":50,"lane":99}]']) {
            await open(page, { 'bowling-scores': bad, 'bowling-reached': '1e9' });
            expect(await page.evaluate(() => [loadScores(), loadReached()])).toEqual([[], 1]);
        }
    });

    test('works when the browser keeps nothing', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(GAME_URL);
        await finish(page, OPEN(9));
        await page.locator('#name-form button').click();
        await expect(row(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('the screen', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [600, 900], [1024, 400]]) {
        test(`everything shows without scrolling at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page, 12);
            await page.waitForTimeout(100);
            for (const id of ['#canvas', '#scorecard table', '.hud', '#btn-bowl', '#btn-left', '#btn-menu', '#message']) {
                const b = await page.locator(id).boundingBox();
                expect(b.x >= -0.5 && b.y >= -0.5 && b.x + b.width <= width + 0.5 && b.y + b.height <= height + 0.5, `${id} ${JSON.stringify(b)}`).toBe(true);
            }
            expect((await page.locator('#canvas').boundingBox()).height).toBeGreaterThan(height * 0.5);
        });
    }
});
