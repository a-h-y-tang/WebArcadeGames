// The page on a computer.
const { test, expect } = require('@playwright/test');
const { GAME_URL, KEYS, watchErrors, open, begin, hang, lay, lose, five } = require('./helpers');

const laid = (page) => page.evaluate(() => game.tower.length - 1);
const phase = (page) => page.evaluate(() => game.phase);

test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('menu', () => {
    test('opens on it, with nothing running', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Ark Builder');
        await expect(page.locator('#overlay-title')).toHaveText('Ark Builder');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 6:14');
        await expect(page.locator('#picker')).toBeHidden();
        await expect(page.locator('#btn-continue')).toBeHidden();
        await page.clock.runFor(3000);
        expect(await phase(page)).toBe('idle');
    });

    test('Space starts the first stage and drops nothing yet', async ({ page }) => {
        await open(page);
        await page.keyboard.press(' ');
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#stage')).toHaveText('1/12');
        expect([await phase(page), await laid(page)]).toEqual(['building', 0]);
    });

    test('any stage reached can be chosen, and no other', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. The Pitch');
        await page.locator('#btn-forward').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('3. The Pitch');
        await page.locator('#btn-back').click();
        await page.locator('#btn-start').click();
        await expect(page.locator('#stage')).toHaveText('2/12');
        await expect(page.locator('#stage-name')).toContainText('The Rooms');
    });

    test('high scores are reached from it, and say so when there are none', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toBeVisible();
    });

    test('high scores show name, score and stage', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toHaveText(/1\s*Player 1\s*90\s*1/);
    });

    test('a new game over one in hand has to be asked for twice', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, 2);
        await page.keyboard.press('Escape');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay-sub')).toContainText('again');
        expect(await laid(page)).toBe(2);
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await laid(page)).toBe(0);
    });
});

test.describe('building', () => {
    test('the timber moves as time goes by', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.clock.runFor(1000);
        const x = await page.evaluate(() => game.timber.x);
        expect(x).toBeGreaterThan(100);
        expect(x).toBeLessThan(160);
    });

    test('Space, Enter, the down arrow and a click each drop one timber', async ({ page }) => {
        await open(page);
        await begin(page);
        for (const key of [' ', 'Enter', 'ArrowDown']) {
            await hang(page);
            await page.keyboard.press(key);
        }
        expect(await laid(page)).toBe(3);
        await hang(page);
        await page.locator('#canvas').click();
        expect(await laid(page)).toBe(4);
        await page.clock.runFor(50);
        await expect(page.locator('#score')).toHaveText('8');
        await expect(page.locator('#laid')).toHaveText('4/8');
    });

    test('a held Space drops one, and browser shortcuts and the right button none', async ({ page }) => {
        await open(page);
        await begin(page);
        await hang(page);
        await page.keyboard.press('Control+Enter');
        await page.locator('#canvas').click({ button: 'right' });
        expect(await laid(page)).toBe(0);
        await page.keyboard.down(' ');
        await hang(page);
        await page.keyboard.down(' ');
        await page.keyboard.up(' ');
        expect(await laid(page)).toBe(1);
    });

    test('a whole stage can be played with one key and a good eye', async ({ page }) => {
        await open(page);
        await page.keyboard.press(' ');
        for (let i = 0; i < 8; i++) {
            for (let n = 0; n < 300; n++) {
                await page.clock.runFor(16);
                if (await page.evaluate(() => Math.abs(game.timber.x - topOf(game.tower).x) < 5)) break;
            }
            await page.keyboard.press(' ');
        }
        await page.clock.runFor(3000);
        await expect(page.locator('#overlay-score')).toHaveText('+26 points');
    });

    test('a cleared stage shows its verse, and leads to the next', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, 7);
        await hang(page);
        await page.keyboard.press(' ');
        await page.clock.runFor(200);
        await expect(page.locator('#overlay')).toBeHidden(); // the last timber can be seen first
        await page.clock.runFor(2500);
        await expect(page.locator('#overlay-title')).toContainText('The Keel');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 6:14');
        await expect(page.locator('#overlay-score')).toContainText('26');
        await page.keyboard.press(' ');
        await expect(page.locator('#stage')).toHaveText('2/12');
        expect(await phase(page)).toBe('building');
    });

    test('a Space or click meant for the yard does not dismiss the card', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, 8);
        for (let i = 0; i < 40 && await page.locator('#overlay').isHidden(); i++) await page.clock.runFor(50);
        await page.keyboard.press(' ');
        const box = await page.locator('#btn-continue').boundingBox();
        await page.mouse.click(box.x + 10, box.y + 10);
        await expect(page.locator('#overlay')).toBeVisible();
        await page.clock.runFor(1000);
        await page.keyboard.press(' ');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('Esc stops the timber, and starts it again', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.clock.runFor(500);
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeVisible();
        const x = await page.evaluate(() => game.timber.x);
        await page.clock.runFor(5000);
        expect(await page.evaluate(() => game.timber.x)).toBe(x);
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
        await page.clock.runFor(300);
        expect(await page.evaluate(() => game.timber.x)).toBeGreaterThan(x);
    });

    test('leaving the window stops the timber', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(page.locator('#btn-continue')).toBeVisible();
    });

    test('a game goes on after the page is closed', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, 3);
        await page.reload();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#laid')).toHaveText('3/8');
        await expect(page.locator('#score')).toHaveText('6');
    });

    test('a stage cleared just before the page is closed stays cleared', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, 8);
        await page.reload();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#stage')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText('26');
    });

    test('a screen reader hears how each timber landed', async ({ page }) => {
        await open(page);
        await begin(page);
        await hang(page);
        await page.keyboard.press(' ');
        await expect(page.locator('#live')).toHaveText(/perfect.*1 of 8/i);
        await hang(page, 30);
        await page.keyboard.press(' ');
        await expect(page.locator('#live')).toHaveText(/sawn.*2 of 8/i);
    });

    test('the timber on show stays inside the picture, however high the stack', async ({ page }) => {
        await open(page);
        await begin(page, 3);
        await lay(page, 15);
        await page.clock.runFor(2000);
        const y = await page.evaluate(() => rowY(game.tower.length));
        expect(y).toBeGreaterThan(20);
        expect(y).toBeLessThan(await page.evaluate(() => view.h - 2 * ROW_H));
    });
});

test.describe('the end of a game', () => {
    test('a miss can be seen before the card comes', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, 2);
        await hang(page, 200);
        await page.keyboard.press(' ');
        await page.clock.runFor(200);
        await expect(page.locator('#overlay')).toBeHidden();
        await page.clock.runFor(2000);
        await expect(page.locator('#overlay-title')).toContainText(/missed/i);
        await expect(page.locator('#overlay-score')).toHaveText('4 points');
        await expect(page.locator('#overlay-sub')).toHaveText('You came to stage 1, with 2 of 8 timbers laid.');
    });

    test('a top five score is saved with a name, which is remembered', async ({ page }) => {
        await open(page, { [KEYS.scores]: five.slice(0, 4).map((s) => ({ ...s, score: s.score + 10 })) });
        await lose(page, 7);
        await page.locator('#name-input').fill('Japheth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toHaveText(/5\s*Japheth\s*14\s*1/);
        await expect(page.locator('#name-form')).toBeHidden();
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Japheth');
        await page.locator('#btn-home').click();
        await lose(page, 7);
        await expect(page.locator('#name-form')).toBeHidden(); // 14 again is sixth
        expect(await page.evaluate((key) => localStorage.getItem(key), KEYS.name)).toBe('Japheth');
    });

    test('a name cannot put markup in the page', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.locator('#name-input').fill('<b>x</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('<b>x</b>');
        await expect(page.locator('#scores b')).toHaveCount(0);
    });

    test('a score that is not in the top five asks for no name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await lose(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('no points at all ask for no name', async ({ page }) => {
        await open(page);
        await lose(page, 0);
        await expect(page.locator('#overlay-score')).toHaveText('0 points');
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('going on without saving keeps the score all the same, once', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.locator('#btn-start').click();
        await page.keyboard.press('Escape');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('Friend');
    });

    test('closing the page at the name box does not lose the score', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.reload();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('Shem');
        await page.locator('#name-form button').click();
        await page.reload();
        await expect(page.locator('#overlay-title')).toHaveText('Ark Builder');
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Shem', score: 8, stage: 1 }]);
    });

    test('the twelfth stage has an ending of its own', async ({ page }) => {
        await open(page);
        await begin(page, 11);
        await page.evaluate(() => { while (game.phase === 'building') { game.timber.x = topOf(game.tower).x; drop(); } });
        await page.clock.runFor(3000);
        await expect(page.locator('#overlay-title')).toContainText(/finished/i);
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 9:13');
        await expect(page.locator('#btn-start')).toHaveText('Play again');
    });
});

test('works without storage', async ({ page }) => {
    watchErrors(page);
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
    });
    await page.clock.install({ time: 0 });
    await page.goto(GAME_URL);
    await page.clock.pauseAt(60_000);
    await lose(page);
    await page.locator('#name-input').fill('Asa');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores .mine')).toContainText('Asa');
});

for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 600], [768, 1024], [390, 664], [360, 560], [320, 480], [740, 340], [568, 280]]) {
    test(`fits a window of ${width} by ${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        await begin(page);
        await page.clock.runFor(100);
        const m = await page.evaluate(() => ({
            boxes: ['canvas', 'btn-menu', 'stage-name', 'score', 'laid', 'stage'].map((id) => {
                const { left, top, right, bottom } = document.getElementById(id).getBoundingClientRect();
                return [id, { left, top, right, bottom }];
            }),
            scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        }));
        expect(m.scroll[0]).toBeLessThanOrEqual(width);
        expect(m.scroll[1]).toBeLessThanOrEqual(height);
        for (const [id, b] of m.boxes) {
            expect(b.left, id).toBeGreaterThanOrEqual(0);
            expect(b.top, id).toBeGreaterThanOrEqual(0);
            expect(b.right, id).toBeLessThanOrEqual(width);
            expect(b.bottom, id).toBeLessThanOrEqual(height);
        }
        for (const [i, [a, p]] of m.boxes.entries()) for (const [b, q] of m.boxes.slice(i + 1)) {
            const apart = p.right <= q.left + 1 || q.right <= p.left + 1 || p.bottom <= q.top + 1 || q.bottom <= p.top + 1;
            expect(apart, `${a} over ${b}`).toBe(true);
        }
        const canvas = m.boxes[0][1];
        expect(canvas.right - canvas.left).toBeGreaterThanOrEqual(280);
        expect(canvas.bottom - canvas.top).toBeGreaterThanOrEqual(250);
    });
}
