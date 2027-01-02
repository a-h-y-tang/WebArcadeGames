// The page on a computer: cards, the mouse, keys, scores and window sizes.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open, begin, hang, pass, drop, lose, stroke, at, fillBasket, settle, stored } = require('./helpers');

test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

const get = (page, what) => page.evaluate(what);

test.describe('menu', () => {
    test('says what to do, and starts the first orchard', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Fruit Slice');
        await expect(page.locator('h1')).toHaveText('Fruit Slice');
        await expect(page.locator('#overlay-sub')).toContainText(/stone/i);
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await get(page, () => [screen, run.orchard, run.score, run.lives])).toEqual(['playing', 0, 0, 3]);
        await expect(page.locator('#orchard')).toHaveText('1/12');
    });

    for (const key of ['Space', 'Enter']) {
        test(`${key} starts it too`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            expect(await get(page, () => screen)).toBe('playing');
        });
    }

    test('shows the high scores, or says there are none', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await open(page, { [KEYS.scores]: five });
        await expect(page.locator('#best')).toHaveText('900');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toHaveText(/Player 1\s*900\s*1/);
        await page.locator('#btn-home').click();
        await expect(page.locator('h1')).toHaveText('Fruit Slice');
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('starts from any orchard that has been reached, and no other', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-forward').click({ force: true }); // aria-disabled, not disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-back').click();
        await page.locator('#btn-start').click();
        await expect(page.locator('#orchard')).toHaveText('2/12');
    });
});

test.describe('the mouse', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a stroke cuts what it passes through', async ({ page }) => {
        await hang(page, ['fig', 300, 300], ['fig', 300, 500]);
        await stroke(page, [200, 300], [400, 300]);
        await expect(page.locator('#score')).toHaveText('1');
        await expect(page.locator('#fruit')).toHaveText(/^1\/\d+$/);
        expect(await get(page, () => run.things.length)).toBe(1);
    });

    test('a real stroke through three fruit is a combo', async ({ page }) => {
        // The old game only saw a combo when one mouse event crossed both fruit.
        await hang(page, ['fig', 150, 300], ['fig', 300, 300], ['fig', 450, 300]);
        await stroke(page, [60, 300], [540, 300]);
        await expect(page.locator('#score')).toHaveText('7');
    });

    test('two strokes are not a combo', async ({ page }) => {
        await hang(page, ['fig', 150, 300], ['fig', 450, 300]);
        await stroke(page, [90, 300], [210, 300]);
        await stroke(page, [390, 300], [510, 300]);
        await expect(page.locator('#score')).toHaveText('2');
    });

    test('moving without the button down cuts nothing', async ({ page }) => {
        await hang(page, ['fig', 300, 300]);
        await page.mouse.move(...await at(page, 200, 300));
        await page.mouse.move(...await at(page, 400, 300), { steps: 5 });
        await expect(page.locator('#score')).toHaveText('0');
    });

    test('a stroke may begin outside the board', async ({ page }) => {
        await hang(page, ['fig', 40, 300]);
        const [x, y] = await at(page, -30, 300);
        expect(x).toBeGreaterThan(0);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(...await at(page, 100, 300), { steps: 6 });
        await page.mouse.up();
        await expect(page.locator('#score')).toHaveText('1');
    });

    test('a button let go outside the window ends the stroke', async ({ page }) => {
        await hang(page, ['fig', 300, 300]);
        const [x1, y] = await at(page, 200, 300);
        const [x2] = await at(page, 400, 300);
        await page.evaluate(([a, b, c]) => {
            const send = (type, x, buttons) => document.getElementById('canvas').dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: c, buttons, button: 0, bubbles: true }));
            send('pointerdown', a, 1);
            send('pointermove', b, 0);
        }, [x1, x2, y]);
        await expect(page.locator('#score')).toHaveText('0');
    });

    test('a stone ends it, and the card says why', async ({ page }) => {
        await hang(page, ['stone', 300, 300]);
        await stroke(page, [200, 300], [400, 300]);
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText(/stone/i);
        expect(await get(page, () => screen)).toBe('over');
    });
});

test.describe('keys', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('P and Escape pause and go on', async ({ page }) => {
        for (const key of ['p', 'P', 'Escape']) {
            await page.keyboard.press(key);
            await expect(page.locator('h1')).toHaveText('Paused');
            await page.keyboard.press(key);
            await expect(page.locator('#overlay')).toBeHidden();
        }
    });

    test('nothing can be cut while it is paused', async ({ page }) => {
        await hang(page, ['fig', 300, 300]);
        await page.keyboard.press('p');
        await stroke(page, [200, 300], [400, 300]);
        await pass(page, 1);
        expect(await get(page, () => [run.score, run.things[0].y])).toEqual([0, 300]);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const taken = await page.evaluate(() => {
            const e = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return e.defaultPrevented;
        });
        expect(taken).toBe(false);
        expect(await get(page, () => screen)).toBe('playing');
    });

    test('leaving the window pauses, and drops the blade', async ({ page }) => {
        await hang(page, ['fig', 300, 300]);
        await page.mouse.move(...await at(page, 200, 300));
        await page.mouse.down();
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.keyboard.press('p');
        await page.mouse.move(...await at(page, 400, 300), { steps: 5 });
        await expect(page.locator('#score')).toHaveText('0');
    });
});

test.describe('a harvest', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a dropped fruit costs a life', async ({ page }) => {
        await drop(page);
        await expect(page.locator('#lives')).toHaveText('2');
        expect(await get(page, () => screen)).toBe('playing');
    });

    test('a full basket shows the verse and leads to the next orchard', async ({ page }) => {
        await fillBasket(page);
        await expect(page.locator('h1')).toContainText('The Good Land');
        await expect(page.locator('#overlay-verse')).toContainText('Deuteronomy');
        const score = await get(page, () => run.score);
        await page.keyboard.press('Space'); // left over from play
        await expect(page.locator('#overlay')).toBeVisible();
        await settle(page);
        await page.keyboard.press('Space');
        expect(await get(page, () => [screen, run.orchard, run.score])).toEqual(['playing', 1, score]);
        expect(await stored(page, KEYS.reached)).toBe(2);
    });

    test('a life that comes back is told of', async ({ page }) => {
        await drop(page);
        await fillBasket(page);
        await expect(page.locator('#overlay-sub')).toContainText(/life back/i);
        await expect(page.locator('#lives')).toHaveText('3');
    });

    test('the last orchard ends it, and it is kept', async ({ page }) => {
        await begin(page, 11);
        await drop(page);
        await fillBasket(page);
        await expect(page.locator('h1')).toHaveText('The harvest is in!');
        await expect(page.locator('#overlay-verse')).toContainText('Micah');
        await expect(page.locator('#overlay-sub')).not.toContainText(/life back/i);
        await expect(page.locator('#name-form')).toBeVisible();
        expect((await stored(page, KEYS.scores))[0]).toMatchObject({ orchard: 12 });
        expect(await stored(page, KEYS.save)).toBe(null);
    });

    test('it can be continued after the page is closed, at the start of its orchard', async ({ page }) => {
        await fillBasket(page);
        await settle(page);
        await page.locator('#btn-start').click();
        await drop(page);
        const score = await get(page, () => run.base);
        await page.reload();
        await page.locator('#btn-continue').click();
        expect(await get(page, () => [run.orchard, run.score, run.lives])).toEqual([1, score, 2]);
    });

    test('points from an orchard left halfway still count, but are not there to be won twice', async ({ page }) => {
        const leave = async () => {
            await page.evaluate(() => { run.score = 45; });
            await page.keyboard.press('p');
            await page.locator('#btn-home').click();
        };
        await leave();
        await page.locator('#btn-continue').click();
        expect(await get(page, () => run.score)).toBe(0);
        await leave();
        await page.locator('#btn-start').click();
        expect(await stored(page, KEYS.scores)).toMatchObject([{ score: 45, orchard: 1 }]);
    });

    test('a harvest left for a new one still counts', async ({ page }) => {
        await fillBasket(page);
        const score = await get(page, () => run.score);
        await settle(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-start').click();
        expect(await stored(page, KEYS.scores)).toMatchObject([{ score, orchard: 2 }]);
    });
});

test.describe('high scores', () => {
    test('a top five score is stored at once and takes the name it is given', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 750);
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#name-input')).toBeFocused();
        expect((await stored(page, KEYS.scores))[2].score).toBe(750);
        await settle(page);
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toHaveText(/3\s*Ruth\s*750\s*1/);
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Ruth');
    });

    test('a name in the box is kept even without Save, and offered again', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 20);
        await settle(page);
        await page.locator('#name-input').fill('Naomi');
        await page.locator('#btn-start').click();
        expect((await stored(page, KEYS.scores))[0].name).toBe('Naomi');
        await begin(page);
        await lose(page, 30);
        await expect(page.locator('#name-input')).toHaveValue('Naomi');
    });

    test('a score that is not in the top five is not asked for a name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 400);
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await stored(page, KEYS.scores)).toEqual(five);
    });

    test('a name is shown as text, never as HTML', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>hi</b>', score: 5, orchard: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('<b>hi</b>');
    });
});

test.describe('any window', () => {
    for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 500], [800, 600], [360, 740], [320, 480]]) {
        test(`fits ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page, { [KEYS.scores]: five, [KEYS.reached]: '12' });
            await begin(page);
            await page.waitForTimeout(100);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
            expect(box.y + box.height).toBeLessThanOrEqual(height);
            expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
            expect(Math.max(box.width / width, box.height / height)).toBeGreaterThan(0.75);
            // Every part of the longest card can be reached.
            await lose(page, 950);
            await page.locator('#btn-home').scrollIntoViewIfNeeded();
            await expect(page.locator('#btn-home')).toBeInViewport();
            const card = await page.locator('.card').evaluate((c) => [c.scrollWidth, c.clientWidth]);
            expect(card[0]).toBeLessThanOrEqual(card[1]);
        });
    }
});

test('the game runs by itself from start to dropped fruit', async ({ page }) => {
    test.setTimeout(30_000);
    await open(page);
    await page.evaluate(() => { autoRun = true; });
    await page.locator('#btn-start').click();
    await expect.poll(() => get(page, () => run.things.length), { timeout: 5000 }).toBeGreaterThan(0);
    await page.evaluate(() => { run.lives = 1; });
    await expect.poll(() => get(page, () => screen), { timeout: 15_000 }).toBe('over');
});
