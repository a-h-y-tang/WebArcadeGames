// The page on a computer: cards, mouse, keys, scores and window sizes.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open, begin, pass, strike, lose, clearPlace, settle, stored } = require('./helpers');

test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

const get = (page, what) => page.evaluate(what);

/** Where a point of the field is on the page. */
async function onPage(page, x, y) {
    const box = await page.locator('#canvas').boundingBox();
    return [box.x + (x / 600) * box.width, box.y + (y / 500) * box.height];
}

test.describe('menu', () => {
    test('says what to do, and starts the first place', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Shield of Faith');
        await expect(page.locator('h1')).toHaveText('Shield of Faith');
        await expect(page.locator('#overlay-verse')).toContainText('fiery darts');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await get(page, () => [screen, run.place, run.score, run.rays, run.beams.length])).toEqual(['playing', 0, 0, 25, 0]);
        await expect(page.locator('#place')).toHaveText('1/12');
        await expect(page.locator('#villages')).toHaveText('6');
        await expect(page.locator('#rays')).toHaveText('25');
        await expect(page.locator('#darts')).toHaveText('8');
    });

    test('Space starts it too, without raising a shield', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        expect(await get(page, () => [screen, run.beams.length])).toEqual(['playing', 0]);
    });

    test('shows the high scores, or says there are none', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await open(page, { [KEYS.scores]: five });
        await expect(page.locator('#best')).toHaveText('9000');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toHaveText(/Player 1\s*9000\s*1/);
        await page.locator('#btn-home').click();
        await expect(page.locator('h1')).toHaveText('Shield of Faith');
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('starts from any place that has been reached, and no other', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-forward').click({ force: true }); // aria-disabled, not disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-back').click();
        await page.locator('#btn-start').click();
        await expect(page.locator('#place')).toHaveText('2/12');
    });
});

test.describe('mouse and keys', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a click raises a shield at the very point', async ({ page }) => {
        for (const [x, y] of [[300, 100], [50, 300], [580, 20]]) {
            await page.evaluate(() => { run.beams = []; });
            await page.mouse.click(...await onPage(page, x, y));
            const [b] = await get(page, () => run.beams.map((b) => [b.toX, b.toY]));
            expect(Math.abs(b[0] - x) + Math.abs(b[1] - y)).toBeLessThan(3);
        }
        await expect(page.locator('#rays')).toHaveText('22');
    });

    test('the other mouse buttons raise nothing', async ({ page }) => {
        const at = await onPage(page, 300, 100);
        await page.mouse.click(...at, { button: 'right' });
        await page.mouse.click(...at, { button: 'middle' });
        expect(await get(page, () => run.beams.length)).toBe(0);
    });

    test('arrows or W A S D move the aim, and Space raises a shield there', async ({ page }) => {
        for (const keys of [['ArrowUp', 'ArrowLeft'], ['w', 'a']]) {
            await page.evaluate(() => { aim.x = 300; aim.y = 250; run.beams = []; });
            for (const k of keys) await page.keyboard.down(k);
            await pass(page, 0.3);
            for (const k of keys) await page.keyboard.up(k);
            const at = await get(page, () => ({ ...aim }));
            expect(at.x).toBeLessThan(260);
            expect(at.y).toBeLessThan(210);
            await pass(page, 0.3);
            expect(await get(page, () => ({ ...aim }))).toEqual(at);
            await page.keyboard.press('Space');
            expect(await get(page, () => run.beams.map((b) => ({ x: b.toX, y: b.toY })))).toMatchObject([{ x: at.x, y: at.y }]);
        }
    });

    test('the aim stays in the sky', async ({ page }) => {
        for (const [key, want] of [['ArrowLeft', 'x === 0'], ['ArrowUp', 'y === 0'], ['ArrowRight', 'x === WIDTH'], ['ArrowDown', 'y < GROUND']]) {
            await page.keyboard.down(key);
            await pass(page, 5);
            await page.keyboard.up(key);
            expect(await page.evaluate((w) => { const { x, y } = aim; void x; void y; return eval(w); }, want), key).toBe(true);
        }
    });

    test('holding Space raises one shield, and never starts the game again', async ({ page }) => {
        await page.evaluate(() => showCard('menu'));
        await page.locator('#btn-start').click(); // leaves the focus on the button, as it used to
        await page.evaluate(() => { run.score = 500; });
        await page.keyboard.down('Space');
        await page.keyboard.down('Space');
        await page.keyboard.up('Space');
        expect(await get(page, () => [screen, run.score, run.beams.length])).toEqual(['playing', 500, 1]);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const taken = await page.evaluate(() => ['r', 'p', 'a', 's', 'd', 'w'].map((key) => {
            const e = new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return e.defaultPrevented;
        }));
        expect(taken).toEqual(Array(6).fill(false));
        expect(await get(page, () => screen)).toBe('playing');
    });

    test('P, Escape and the pause button pause; P and Escape go on', async ({ page }) => {
        for (const key of ['p', 'Escape']) {
            await page.keyboard.press(key);
            await expect(page.locator('h1')).toHaveText('Paused');
            await page.keyboard.press(key);
            await expect(page.locator('#overlay')).toBeHidden();
        }
        await page.locator('#btn-pause').click();
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('leaving the window pauses, and nothing moves until the game goes on', async ({ page }) => {
        await page.evaluate(() => { run.darts.push(dartAt(100, 100)); autoRun = true; });
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(page.locator('h1')).toHaveText('Paused');
        const y = await get(page, () => run.darts[0].y);
        await page.waitForTimeout(150);
        expect(await get(page, () => run.darts[0].y)).toBe(y);
        await page.locator('#btn-start').click();
        await expect.poll(() => get(page, () => run.darts[0].y)).toBeGreaterThan(y);
    });
});

test.describe('a journey', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a dart that comes through darkens a village, and says so', async ({ page }) => {
        await strike(page, 2);
        await expect(page.locator('#villages')).toHaveText('5');
        await expect(page.locator('#live')).toContainText('Villages left: 5');
        expect(await get(page, () => screen)).toBe('playing');
    });

    test('a kept place shows its verse, what it paid, and leads to the next', async ({ page }) => {
        await strike(page, 2);
        await page.evaluate(() => { run.rays = 10; });
        await clearPlace(page);
        await expect(page.locator('h1')).toContainText('Hebron');
        await expect(page.locator('#overlay-verse')).toContainText('I am thy shield');
        await expect(page.locator('#overlay-score')).toHaveText('550 points');
        await expect(page.locator('#overlay-sub')).toContainText('5 villages');
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await get(page, () => [screen, run.place, run.score, run.rays, run.lit.filter(Boolean).length])).toEqual(['playing', 1, 550, 25, 5]);
    });

    test('the third place lights a dark village again, and says so', async ({ page }) => {
        await begin(page, 2);
        await strike(page, 4);
        await clearPlace(page);
        await expect(page.locator('#overlay-sub')).toContainText('lit again');
        await settle(page);
        await page.locator('#btn-start').click();
        await expect(page.locator('#villages')).toHaveText('6');
    });

    test('losing the last village says where, and trying again begins that place', async ({ page }) => {
        await begin(page, 2);
        await lose(page, 0);
        await expect(page.locator('#overlay-sub')).toContainText('place 3, Goshen');
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await stored(page, KEYS.save)).toBe(null);
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await get(page, () => [screen, run.place, run.score, run.lit.filter(Boolean).length])).toEqual(['playing', 2, 0, 6]);
    });

    test('the last place ends the journey', async ({ page }) => {
        await begin(page, 11);
        await clearPlace(page);
        await expect(page.locator('#overlay-verse')).toContainText('Quenched the violence of fire');
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });

    test('clicks meant for the game do not press the card that comes up', async ({ page }) => {
        await lose(page, 100);
        const button = await page.locator('#btn-start').boundingBox();
        await page.mouse.click(button.x + 5, button.y + 5);
        await page.keyboard.press('Space');
        expect(await get(page, () => screen)).toBe('over');
        await expect(page.locator('#name-input')).toHaveValue('');
    });
});

test.describe('saving', () => {
    test('a game closed halfway goes on from the start of its place, without what was lost coming back', async ({ page }) => {
        await open(page);
        await begin(page, 1);
        await page.evaluate(() => { run.score = 400; });
        await strike(page, 0);
        await clearPlace(page);
        await settle(page);
        await page.locator('#btn-start').click();
        const score = await get(page, () => run.score);
        await page.evaluate(() => { run.score += 75; });
        await strike(page, 3);
        await open(page);
        await expect(page.locator('#btn-continue')).toBeVisible();
        await page.locator('#btn-continue').click();
        expect(await get(page, () => [run.place, run.score, run.lit])).toEqual([2, score, [false, true, true, false, true, true]]);
    });

    test('a game left for a new one still counts', async ({ page }) => {
        await open(page, { [KEYS.save]: { place: 3, score: 1700, lit: Array(6).fill(true) } });
        await expect(page.locator('#btn-start')).toHaveText('New game');
        await page.locator('#btn-start').click();
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Watchman', score: 1700, place: 4 }]);
    });
});

test.describe('signing', () => {
    test('a top five score is stored at once and signed after', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 7500);
        expect((await stored(page, KEYS.scores))[2]).toEqual({ name: 'Watchman', score: 7500, place: 1 });
        await expect(page.locator('#name-input')).toBeFocused();
        await settle(page);
        await page.keyboard.type('Deborah wasdp');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Deborah wasd');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr').nth(2)).toContainText('Deborah wasd');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('a name typed but not saved is kept when the card is left', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 100);
        await settle(page);
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#btn-home').click();
        expect((await stored(page, KEYS.scores))[0].name).toBe('Ruth');
        await begin(page);
        await lose(page, 50);
        await expect(page.locator('#name-input')).toHaveValue('Ruth');
    });

    test('a score below the five asks for no name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 4000);
        await expect(page.locator('#name-form')).toBeHidden();
        expect((await stored(page, KEYS.scores)).map((s) => s.score)).toEqual(five.map((s) => s.score));
    });

    test('a name is text, whatever is in it', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 10, place: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
    });
});

test.describe('any window', () => {
    for (const [width, height] of [[1920, 1080], [1280, 720], [800, 1000], [700, 400], [500, 700]]) {
        test(`${width}×${height}: all of it shows, as large as it can, and sharp`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await begin(page);
            const box = await page.locator('#game').boundingBox();
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
            expect(box.y + box.height).toBeLessThanOrEqual(height);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.width / board.height).toBeCloseTo(1.2, 1);
            expect(Math.max(board.width / width, board.height / height)).toBeGreaterThan(0.8);
            expect(await get(page, () => canvas.width / canvas.clientWidth / devicePixelRatio)).toBeCloseTo(1, 1);
        });
    }

    test('runs by itself', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.evaluate(() => { autoRun = true; });
        await expect.poll(() => get(page, () => run.darts.length)).toBeGreaterThan(0);
        await expect(page.locator('#darts')).toHaveText('8'); // those still to come and those in the sky
    });
});
