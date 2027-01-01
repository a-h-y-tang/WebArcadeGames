// Gopher Wood in a desktop browser, with keyboard and mouse.
const { test, expect } = require('@playwright/test');
const { KEYS, open, begin, chopSafely, clearKey, blockedKey, clearStage, settled, lose, five } = require('./helpers');

const overlay = (page) => page.locator('#overlay');
const phase = (page) => page.evaluate(() => game.phase);

test.afterEach(({ page }) => { expect(page.gameErrors || []).toEqual([]); });

test.describe('the menu', () => {
    test('shows the name of the game, the verse as the King James has it, and what to do', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Gopher Wood');
        await expect(page.locator('#overlay-title')).toHaveText('Gopher Wood');
        await expect(page.locator('#overlay-verse')).toContainText('Make thee an ark of gopher wood');
        await expect(page.locator('#btn-start')).toBeFocused();
        await expect(page.locator('#picker')).toBeHidden();
        await expect(page.locator('#btn-continue')).toBeHidden();
    });

    for (const key of ['Enter', 'Space', 'ArrowLeft', 'd']) {
        test(`${key} starts the game without chopping`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            await expect(overlay(page)).toBeHidden();
            expect(await page.evaluate(() => [game.phase, game.cut])).toEqual(['chopping', 0]);
        });
    }

    test('any stage already reached can be chosen, and no other', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toContainText('3. Pitch Within and Without');
        await page.locator('#btn-forward').click({ force: true }); // marked as disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-back').click();
        await expect(page.locator('#pick-name')).toContainText('2. Rooms in the Ark');
        await page.locator('#btn-start').click();
        await expect(page.locator('#stage')).toHaveText('2/12');
        await expect(page.locator('#planks')).toHaveText('0/12');
        await expect(page.locator('#score')).toHaveText('0');
    });
});

test.describe('chopping', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('arrows and A and D chop on their side, and the read-outs follow', async ({ page }) => {
        for (const [key, side] of [['ArrowLeft', 'left'], ['ArrowRight', 'right'], ['a', 'left'], ['D', 'right']]) {
            await page.evaluate(() => { game.trunk[1] = 'none'; });
            await page.keyboard.press(key);
            expect(await page.evaluate(() => game.side)).toBe(side);
        }
        await expect(page.locator('#planks')).toHaveText('4/10');
        await expect(page.locator('#score')).toHaveText('40');
        await expect(page.locator('#best')).toHaveText('40');
    });

    test('a click chops on the side of the trunk it lands on', async ({ page }) => {
        const box = await page.locator('#canvas').boundingBox();
        for (const [x, side] of [[0.8, 'right'], [0.2, 'left']]) {
            await page.evaluate(() => { game.trunk[1] = 'none'; });
            await page.mouse.click(box.x + box.width * x, box.y + box.height * 0.6);
            expect(await page.evaluate(() => game.side)).toBe(side);
        }
        await page.evaluate(() => { game.trunk[1] = 'none'; });
        await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.6, { button: 'right' });
        expect(await page.evaluate(() => game.cut)).toBe(2);
    });

    test('a key held down chops once', async ({ page }) => {
        await page.evaluate(() => { game.trunk = game.trunk.map(() => 'none'); });
        await page.keyboard.down('ArrowLeft');
        for (let i = 0; i < 5; i++) await page.keyboard.down('ArrowLeft'); // auto-repeat
        await page.keyboard.up('ArrowLeft');
        expect(await page.evaluate(() => game.cut)).toBe(1);
    });

    test('shortcuts of the browser are left alone', async ({ page }) => {
        const r = await page.evaluate(() => ['ctrlKey', 'metaKey', 'altKey'].map((mod) => {
            const e = new KeyboardEvent('keydown', { key: 'ArrowLeft', [mod]: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return [e.defaultPrevented, game.cut];
        }));
        expect(r).toEqual([[false, 0], [false, 0], [false, 0]]);
    });

    test('the bars show the light and the planks', async ({ page }) => {
        await chopSafely(page, 5);
        await expect(page.locator('#planks-bar')).toHaveCSS('transform', /matrix\(0\.5,/);
        await page.evaluate(() => { game.grace = 0; });
        await expect.poll(() => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('#light-bar')).transform).a))
            .toBeLessThan(0.98);
    });
});

test.describe('clearing a stage', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); await clearStage(page); });

    test('tells what was won and what comes next, with its verse', async ({ page }) => {
        await expect(page.locator('#overlay-title')).toHaveText('Gopher Wood is done');
        await expect(page.locator('#overlay-score')).toContainText(/\+\d+ for light to spare/);
        await expect(page.locator('#overlay-sub')).toContainText('2. Rooms in the Ark');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 6:14');
    });

    test('the next stage starts on a key, but not on a chop meant for the last plank', async ({ page }) => {
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Enter');
        expect(await phase(page)).toBe('cleared');
        await settled(page);
        await page.keyboard.press('ArrowLeft');
        expect(await page.evaluate(() => [game.phase, game.stage, game.planks])).toEqual(['chopping', 1, 0]);
        await expect(page.locator('#stage')).toHaveText('2/12');
        await expect(page.locator('#stage-name')).toContainText('Rooms in the Ark');
    });

    test('the menu is a break, and Continue goes on from there', async ({ page }) => {
        await settled(page);
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay-title')).toHaveText('Gopher Wood');
        await page.locator('#btn-continue').click();
        await expect(page.locator('#overlay-title')).toHaveText('Gopher Wood is done');
        await settled(page);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [game.phase, game.stage, game.cut])).toEqual(['chopping', 1, 10]);
    });

    test('the stage reached is still open after a reload', async ({ page }) => {
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('2. Rooms in the Ark');
    });
});

test.describe('a break', () => {
    for (const how of ['Escape', 'p', 'button', 'hidden tab', 'lost focus']) {
        test(`${how} stops the clock, and Continue goes on`, async ({ page }) => {
            await open(page);
            await begin(page);
            await chopSafely(page, 2);
            await page.evaluate(() => { game.grace = 0; });
            if (how === 'button') await page.locator('#btn-menu').click();
            else if (how === 'lost focus') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            else if (how === 'hidden tab') {
                await page.evaluate(() => {
                    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                    document.dispatchEvent(new Event('visibilitychange'));
                });
            } else await page.keyboard.press(how);

            await expect(page.locator('#btn-continue')).toBeFocused();
            const timer = await page.evaluate(() => game.timer);
            await page.waitForTimeout(200);
            expect(await page.evaluate(() => game.timer)).toBe(timer);

            await page.keyboard.press('Enter');
            await expect(overlay(page)).toBeHidden();
            const now = await page.evaluate(() => ({ cut: game.cut, grace: game.grace }));
            expect(now.cut).toBe(2);
            expect(now.grace, 'a moment to look before the light drains again').toBeGreaterThan(0);
        });
    }

    test('a new game asks first when one is in hand', async ({ page }) => {
        await open(page);
        await begin(page);
        await chopSafely(page, 3);
        await page.keyboard.press('Escape');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay-sub')).toContainText('30 points');
        expect(await page.evaluate(() => game.cut)).toBe(3);
        await page.locator('#btn-start').click();
        await expect(overlay(page)).toBeHidden();
        expect(await page.evaluate(() => game.cut)).toBe(0);
    });
});

test.describe('the end of a game', () => {
    test('a branch and the dark are told apart', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page);
        await expect(page.locator('#overlay-title')).toHaveText('A branch in the way');
        await page.locator('#btn-start').click();
        await page.evaluate(() => { game.grace = 0; game.timer = 0.01; });
        await expect(page.locator('#overlay-title')).toHaveText('Out of daylight');
    });

    test('keys pressed in haste do not skip the result', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press(await blockedKey(page));
        for (const key of ['ArrowRight', 'Space', 'Enter', 'd']) await page.keyboard.press(key);
        expect(await phase(page)).toBe('over');
        await expect(overlay(page)).toBeVisible();
    });

    test('nor does a click', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { game.trunk[1] = 'left'; act('left'); });
        const box = await page.locator('#btn-start').boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        expect(await phase(page)).toBe('over');
    });

    test('playing again starts from the stage this game began with', async ({ page }) => {
        await open(page, { [KEYS.reached]: '4' });
        await begin(page, 1);
        await clearStage(page);
        await settled(page);
        await page.keyboard.press('Enter');
        await page.keyboard.press('Escape');              // the menu shows stage 3 now
        await page.keyboard.press('Escape');
        await lose(page);
        await page.locator('#btn-start').click();
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [game.phase, game.stage, game.score])).toEqual(['chopping', 1, 0]);
    });

    test('the finished ark', async ({ page }) => {
        await open(page);
        await begin(page, 11);
        await clearStage(page);
        await settled(page);
        await expect(page.locator('#overlay-title')).toHaveText('The ark is finished');
        await expect(page.locator('#overlay-verse')).toContainText('Thus did Noah');
    });
});

test.describe('the top five', () => {
    test('a good score is kept under the name given, and the name is remembered', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await page.evaluate(() => { game.score = 740; });
        await chopSafely(page, 1);
        await lose(page);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Adah');                 // the a and d must not chop or start
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores .mine')).toHaveText(/3\s*Adah\s*750\s*1/);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr').nth(2)).toContainText('Adah');
        await expect(page.locator('#scores')).not.toContainText('Player 5');
        await page.keyboard.press('Escape');
        await begin(page);
        await page.evaluate(() => { game.score = 2000; });
        await lose(page);
        await expect(page.locator('#name-input')).toHaveValue('Adah');
    });

    test('a score below the fifth is not asked for a name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await chopSafely(page, 1);
        await lose(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('no points, no name', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    for (const [how, button] of [['Play again', '#btn-start'], ['Menu', '#btn-home']]) {
        test(`${how} without pressing Save keeps the score too, once`, async ({ page }) => {
            await open(page);
            await begin(page);
            await chopSafely(page, 2);
            await lose(page);
            await page.locator(button).click();
            expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 20, stage: 1 }]);
        });
    }

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 5, stage: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody')).toContainText('<b>x</b>');
    });

    test('the list can be opened empty, and shows the old record of planks', async ({ page }) => {
        await open(page, { [KEYS.planks]: '87' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await expect(page.locator('#overlay-sub')).toContainText('87');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toBeFocused();
    });

    test('the game plays on when the browser stores nothing', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await begin(page);
        await chopSafely(page, 1);
        await lose(page);
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });
});

test.describe('the page', () => {
    const sizes = [[1440, 900], [1024, 620], [800, 360], [360, 780], [320, 480]];
    for (const [width, height] of sizes) {
        test(`fits ${width} × ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page, { [KEYS.reached]: '12', [KEYS.scores]: five });
            const fits = () => page.evaluate(() => {
                const d = document.documentElement;
                const card = document.querySelector('.card').getBoundingClientRect();
                return d.scrollWidth <= innerWidth && d.scrollHeight <= innerHeight && card.right <= innerWidth && card.left >= 0;
            });
            expect(await fits(), 'the menu').toBe(true);
            await begin(page);
            expect(await fits(), 'the game').toBe(true);
            const m = await page.evaluate(() => {
                const r = document.querySelector('#canvas').getBoundingClientRect();
                return { h: r.height, bottom: r.bottom, right: r.right, inner: [innerWidth, innerHeight], view, sharp: canvas.width / r.width };
            });
            expect(m.h).toBeGreaterThan(height * 0.6);
            expect(m.bottom).toBeLessThanOrEqual(m.inner[1] + 1);
            // Room for the whole trunk and for both branches with their leaves.
            expect(m.view.h).toBeGreaterThanOrEqual(8 * 60 + 44);
            expect(m.view.w).toBeGreaterThanOrEqual(230);
            expect(m.view.w * m.view.scale).toBeCloseTo(m.right, 0);
        });
    }

    test('the picture follows the window when it changes', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.setViewportSize({ width: 500, height: 700 });
        await expect.poll(() => page.evaluate(() => Math.round(view.w * view.scale))).toBe(500);
    });

    test('no stage name is cut off on a narrow phone, and the picture keeps its size when a game starts', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await open(page);
        const height = () => page.evaluate(() => document.querySelector('#canvas').getBoundingClientRect().height);
        const before = await height();
        const cut = await page.evaluate(() => STAGES.filter((_, i) => {
            startGame(i);
            const el = document.querySelector('#stage-name');
            return el.scrollWidth > el.clientWidth;
        }).map((s) => s.name));
        expect(cut).toEqual([]);
        expect(await height()).toBe(before);
    });

    test('nothing behind the card can be reached', async ({ page }) => {
        await open(page);
        for (let i = 0; i < 4; i++) {
            await page.keyboard.press('Tab');
            expect(await page.evaluate(() => document.activeElement.closest('#game'))).toBeNull();
        }
    });

    test('what happens is told to a screen reader', async ({ page }) => {
        await open(page);
        await begin(page);
        await expect(page.locator('#live')).toContainText('Stage 1');
        await clearStage(page);
        await expect(page.locator('#live')).toContainText('Gopher Wood is done');
    });

    test('a whole stage can be played in real time with the keyboard', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Enter');
        for (let i = 0; i < 10; i++) {
            await page.keyboard.press(await clearKey(page));
            await page.waitForTimeout(60);
        }
        expect(await phase(page)).toBe('cleared');
    });
});
