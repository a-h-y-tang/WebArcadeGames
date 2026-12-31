// The twelve flights, high scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, advance, finish, flyFlight } = require('./helpers');

const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, flight: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('scramble-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');

test.describe('the twelve flights', () => {
    test.beforeEach(({ page }) => open(page));

    test('each has its own name, verse and ravine, and they get harder', async ({ page }) => {
        const flights = await page.evaluate(() => FLIGHTS);
        expect(flights.length).toBe(12);
        for (const key of ['name', 'ref', 'seed']) expect(new Set(flights.map((f) => f[key])).size, key).toBe(12);
        flights.slice(1).forEach((f, i) => {
            expect(f.speed).toBeGreaterThanOrEqual(flights[i].speed);
            expect(f.gap).toBeLessThanOrEqual(flights[i].gap);
            expect(f.brook).toBeLessThan(flights[i].brook); // it is drying up
        });
    });

    test('each ravine is the same every time, and no two are alike', async ({ page }) => {
        const r = await page.evaluate(() => {
            const make = (n) => { startGame(n); return JSON.stringify([ravine, things]); };
            const all = FLIGHTS.map((_, i) => make(i + 1));
            return [new Set(all).size, all.every((one, i) => one === make(i + 1))];
        });
        expect(r).toEqual([12, true]);
    });

    test('there is always room to fly, with open air to set out in and to land in', async ({ page }) => {
        const r = await page.evaluate(() => FLIGHTS.map((f, i) => {
            startGame(i + 1);
            let least = Infinity;
            for (let x = 0; x <= f.cols * COL_W; x += 5) least = Math.min(least, floorAt(x) - roofAt(x));
            const end = finishX() + 40;
            return { gap: f.gap, least, sky: roofAt(raven.x), floor: VIEW_H - floorAt(raven.x), roofEnd: roofAt(end) };
        }));
        for (const { gap, least, sky, floor, roofEnd } of r) {
            expect(least).toBeGreaterThanOrEqual(gap - 0.01);
            expect(gap).toBeGreaterThanOrEqual(130);
            expect(sky).toBe(0);
            expect(floor).toBe(70);
            expect(roofEnd).toBeLessThan(20);
        }
    });

    test('trees and partridges stand on the ground, and hawks are in the open', async ({ page }) => {
        const bad = await page.evaluate(() => FLIGHTS.flatMap((_, i) => {
            startGame(i + 1);
            return things.filter((t) => (t.type === 'hawk'
                ? hitsRock(t.x, t.y, t.w, t.h)
                : Math.abs(t.y + t.h - floorAt(t.x + t.w / 2)) > 0.01));
        }));
        expect(bad).toEqual([]);
    });

    test('no flight can be flown on one meal, and the next fig tree is never far', async ({ page }) => {
        const r = await page.evaluate(() => FLIGHTS.map((f, i) => {
            startGame(i + 1);
            const figs = [raven.x, ...things.filter((t) => t.type === 'fig').map((t) => t.x), finishX()];
            const need = ((finishX() - raven.x) / f.speed) * f.burn;
            return { need, have: (figs.length - 2) * FIG_MEAL, far: Math.max(...figs.slice(1).map((x, k) => x - figs[k])) };
        }));
        for (const { need, have, far } of r) {
            expect(need).toBeGreaterThan(105);
            expect(have).toBeGreaterThan(need); // more than twice what is missing
            expect(far).toBeLessThanOrEqual(640);
        }
    });

    for (let n = 1; n <= 12; n++) {
        test(`a careful player can fly flight ${n} with three ravens`, async ({ page }) => {
            test.setTimeout(40_000);
            for (const slow of [6, 12, 16]) { // a tenth to a quarter of a second to react
                const r = await page.evaluate(flyFlight, { n, slow });
                expect(r.cleared, JSON.stringify(r)).toBe(true);
                expect(r.lost, JSON.stringify({ slow, ...r })).toBeLessThanOrEqual(2);
            }
        });
    }

    test('someone who never drops a pebble runs out of strength', async ({ page }) => {
        for (const n of [1, 12]) {
            const r = await page.evaluate(flyFlight, { n, pebbles: false });
            expect(r.lost).toBeGreaterThan(0);
        }
    });

    test('reaching Elijah pays 1000 and 5 for each part of strength left', async ({ page }) => {
        await start(page, 2);
        const r = await page.evaluate(() => {
            score = 100; strength = 40;
            raven.x = finishX() - 0.01;
            camX = raven.x - 200;
            step(0.001);
            return [state, score, reached];
        });
        expect(r).toEqual(['cleared', 1300, 3]);
        await expect(page.locator('#overlay-score')).toHaveText('1300 pts');
        await expect(page.locator('#way')).toHaveText('100%');
    });

    test('goes on to the next, keeping score and ravens, with one more every fourth flight', async ({ page }) => {
        await start(page, 3);
        await page.evaluate(() => { score = 500; lives = 2; strength = 0; finishFlight(); });
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, lives, strength, ledge])).toEqual(['playing', 4, 1500, 2, 100, 0]);
        await page.evaluate(() => finishFlight());
        expect(await page.evaluate(() => lives)).toBe(3);
        await expect(page.locator('#overlay-goal')).toContainText('raven more');
    });

    test('the twelfth finishes the game', async ({ page }) => {
        await open(page, { 'scramble-reached': '12' });
        await start(page, 12);
        await page.evaluate(() => { score = 9000; finishFlight(); });
        expect(await page.evaluate(() => [state, won, reached])).toEqual(['over', true, 12]);
        await expect(page.locator('#overlay-title')).toHaveText('Elijah is fed!');
        await expect(page.locator('#overlay-sub')).toContainText('1 Kings 17:7');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('flights reached can be chosen, by button or arrow key, and are remembered', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await open(page, { 'scramble-reached': '3' });
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft'); // no further than the first
        await expect(page.locator('#pick-name')).toContainText('1.');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('after a game over the same flight is tried again, from nothing', async ({ page }) => {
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
        await expect(page.locator('#overlay-title')).toHaveText('Ravens of Cherith');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'scramble-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, flight: 1 }, { name: 'Miriam', score: 500, flight: 3 }, { name: 'P2', score: 300, flight: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'scramble-scores': list(900, 800, 700, 600, 500) });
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

    for (const where of ['over', 'cleared', 'paused', 'playing', 'down']) {
        test(`the score is kept when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
                if (s === 'down') fall();
                if (s === 'cleared') { strength = 0; score = -300; finishFlight(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, flight: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'scramble-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, flight: 1 }]);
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
        await open(page, { 'scramble-best': '4820' });
        await expect(page.locator('#best')).toHaveText('4820');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('4820');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'scramble-best': 'lots', 'scramble-reached': '99.5',
            'scramble-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"flight":2},{"name":"No","score":5,"flight":77}]',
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

    test('call and drop can be held together, and each let go alone', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await page.keyboard.down('b');
        expect(await page.evaluate(() => [keys.call, keys.drop, calls.length, pebbles.length])).toEqual([true, true, 1, 1]);
        await page.keyboard.up('b');
        expect(await page.evaluate(() => [keys.call, keys.drop])).toEqual([true, false]);
        await page.keyboard.up('Space');
        expect(await page.evaluate(() => keys.call)).toBe(false);
    });

    test('a key still held after a mishap goes on flying', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowUp');
        await page.evaluate(() => fall());
        await advance(page, 75);
        const y = await page.evaluate(() => raven.y);
        await advance(page, 10);
        expect(await page.evaluate(() => raven.y)).toBeLessThan(y);
    });

    test('leaving the window or hiding the tab pauses, and lets go of every key', async ({ page }) => {
        await start(page);
        for (const k of ['ArrowRight', 'Space', 'b']) await page.keyboard.down(k);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.right, keys.call, keys.drop])).toEqual(['paused', false, false, false]);
        await page.evaluate(() => {
            resumeGame();
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('Space between ravens, or Enter in the air, does not start the game again', async ({ page }) => {
        await start(page, 3);
        await page.evaluate(() => { score = 300; });
        await page.keyboard.press('Enter');
        await page.evaluate(() => fall());
        await page.keyboard.press('Space');
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['down', 3, 300, 2]);
    });

    test('Space pressed between ravens and held calls once the next is in the air', async ({ page }) => {
        await start(page);
        await page.evaluate(() => fall());
        await page.keyboard.down('Space');
        await advance(page, 76);
        expect(await page.evaluate(() => [state, keys.call, calls.length > 0])).toEqual(['playing', true, true]);
    });

    test('Space held from play does not skip the card', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => finishFlight());
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('the Space that starts a flight is not a call', async ({ page }) => {
        await page.keyboard.down('Space');
        await advance(page, 2);
        expect(await page.evaluate(() => [state, calls.length])).toEqual(['playing', 0]);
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
        expect(await page.evaluate(() => [state, keys.right, pebbles.length])).toEqual(['playing', false, 0]);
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
                hud: [...document.querySelectorAll('.stat, #strength')].map((el) => el.getBoundingClientRect().toJSON()),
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
            expect(m.r.width / m.r.height).toBeCloseTo(m.viewW / 400, 1);
            expect(m.viewW).toBeGreaterThanOrEqual(520);
            expect(m.viewW).toBeLessThanOrEqual(720);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.75);
        });
    }

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'scramble-scores': list(5, 4, 3, 2, 1), 'scramble-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
