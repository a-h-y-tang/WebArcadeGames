// The page on a computer: cards, keys, scores and window sizes.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open, begin, pass, sting, lose, clearField, settle, stored } = require('./helpers');

test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

const get = (page, what) => page.evaluate(what);

test.describe('menu', () => {
    test('says what to do, and starts the first field', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Thorns and Thistles');
        await expect(page.locator('h1')).toHaveText('Thorns and Thistles');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await get(page, () => [screen, run.field, run.score, run.lives])).toEqual(['playing', 0, 0, 3]);
        await expect(page.locator('#field')).toHaveText('1/12');
    });

    test('Space starts it too, without throwing', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await pass(page, 0.1);
        expect(await get(page, () => [screen, run.cord])).toEqual(['playing', null]);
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
        await expect(page.locator('h1')).toHaveText('Thorns and Thistles');
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('starts from any field that has been reached, and no other', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-forward').click({ force: true }); // aria-disabled, not disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-back').click();
        await page.locator('#btn-start').click();
        await expect(page.locator('#field')).toHaveText('2/12');
    });
});

test.describe('keys', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    const walked = async (page, seconds) => {
        const from = await get(page, () => run.hand.x);
        await pass(page, seconds);
        return (await get(page, () => run.hand.x)) - from;
    };

    for (const [left, right] of [['ArrowLeft', 'ArrowRight'], ['a', 'd'], ['A', 'D']]) {
        test(`${left} and ${right} walk for as long as they are held`, async ({ page }) => {
            await page.keyboard.down(right);
            await page.keyboard.down(right); // the keyboard repeats; the walk does not jump
            expect(await walked(page, 0.2)).toBeCloseTo(60, 0);
            await page.keyboard.up(right);
            expect(await walked(page, 0.2)).toBe(0);
            await page.keyboard.down(left);
            expect(await walked(page, 0.2)).toBeCloseTo(-60, 0);
        });
    }

    test('the later of two keys wins, and the earlier takes over again', async ({ page }) => {
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('ArrowRight');
        expect(await walked(page, 0.1)).toBeGreaterThan(0);
        await page.keyboard.up('ArrowRight');
        expect(await walked(page, 0.1)).toBeLessThan(0);
    });

    for (const key of ['Space', 'ArrowUp', 'w']) {
        test(`${key} throws the cord`, async ({ page }) => {
            await page.keyboard.press(key); // shorter than a frame, and still counted
            await pass(page, 0.05);
            expect(await get(page, () => run.cord !== null)).toBe(true);
            await pass(page, 2);
            expect(await get(page, () => run.cord)).toBe(null); // once
        });
    }

    test('held, it throws again when the cord is back', async ({ page }) => {
        await page.evaluate(() => { run.thistles = [{ tier: 0, x: 40, y: 100, vx: 1, vy: 0 }]; });
        await page.keyboard.down('Space');
        await pass(page, 1);
        expect(await get(page, () => run.cord !== null)).toBe(true);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const taken = await page.evaluate(() => ['r', 'p', 'a', 'd', 'w'].map((key) => {
            const e = new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return e.defaultPrevented;
        }));
        expect(taken).toEqual([false, false, false, false, false]);
        expect(await get(page, () => screen)).toBe('playing');
        expect(await walked(page, 0.1)).toBe(0);
    });

    test('P and Escape pause and go on', async ({ page }) => {
        for (const key of ['p', 'Escape']) {
            await page.keyboard.press(key);
            await expect(page.locator('h1')).toHaveText('Paused');
            await page.keyboard.press(key);
            await expect(page.locator('#overlay')).toBeHidden();
        }
    });

    test('leaving the window pauses and lets go of the keys', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(page.locator('h1')).toHaveText('Paused');
        await page.locator('#btn-start').click();
        expect(await walked(page, 0.1)).toBe(0);
    });
});

test.describe('a journey', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a sting costs a life and the field begins again', async ({ page }) => {
        await sting(page);
        await expect(page.locator('#lives')).toHaveText('2');
        await pass(page, 3);
        expect(await get(page, () => [screen, run.field, run.thistles.length])).toEqual(['playing', 0, 1]);
    });

    test('a cleared field shows its verse and leads to the next', async ({ page }) => {
        await clearField(page);
        await expect(page.locator('h1')).toContainText('Gerar');
        await expect(page.locator('#overlay-sub')).not.toContainText('one more life');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 26:12');
        const score = await get(page, () => run.score);
        await page.keyboard.press('Space'); // left over from play
        await expect(page.locator('#overlay')).toBeVisible();
        await settle(page);
        await page.keyboard.press('Space');
        expect(await get(page, () => [screen, run.field, run.score])).toEqual(['playing', 1, score]);
        expect(await stored(page, KEYS.reached)).toBe(2);
    });

    test('a life that is given is told of, and is there in the next field', async ({ page }) => {
        await begin(page, 3);
        await clearField(page);
        await expect(page.locator('#overlay-sub')).toContainText('one more life');
        await settle(page);
        await page.locator('#btn-start').click();
        await expect(page.locator('#lives')).toHaveText('4');
    });

    test('the last field ends it, and it is kept', async ({ page }) => {
        await begin(page, 11);
        await clearField(page);
        await expect(page.locator('h1')).toHaveText('The harvest is home!');
        await expect(page.locator('#overlay-verse')).toContainText('Isaiah 55:13');
        await expect(page.locator('#name-form')).toBeVisible();
        expect((await stored(page, KEYS.scores))[0]).toMatchObject({ field: 12 });
        expect(await stored(page, KEYS.save)).toBe(null);
    });

    test('it can be continued after the page is closed, at the start of its field', async ({ page }) => {
        await clearField(page);
        await settle(page);
        await page.locator('#btn-start').click();
        await sting(page);
        const score = await get(page, () => run.base);
        await page.reload();
        await expect(page.locator('#btn-continue')).toBeVisible();
        await page.locator('#btn-continue').click();
        expect(await get(page, () => [run.field, run.score, run.lives])).toEqual([1, score, 2]);
    });

    test('closing the page on the card of a cleared field loses nothing', async ({ page }) => {
        await clearField(page);
        const score = await get(page, () => run.score);
        await page.reload();
        await page.locator('#btn-continue').click();
        expect(await get(page, () => [run.field, run.score])).toEqual([1, score]);
    });

    test('a journey left for a new one still counts', async ({ page }) => {
        await clearField(page);
        const score = await get(page, () => run.score);
        await settle(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-start').click();
        expect(await stored(page, KEYS.scores)).toMatchObject([{ score, field: 2 }]);
    });
});

test.describe('high scores', () => {
    test('a top five score is stored at once and takes the name it is given', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 7500);
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#name-input')).toBeFocused();
        expect((await stored(page, KEYS.scores))[2].score).toBe(7500);
        await settle(page);
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toHaveText(/3\s*Ruth\s*7500\s*1/);
        expect((await stored(page, KEYS.scores)).map((s) => s.name)).toEqual(['Player 1', 'Player 2', 'Ruth', 'Player 3', 'Player 4']);
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Ruth');
    });

    test('the last name is offered again', async ({ page }) => {
        await open(page, { [KEYS.name]: 'Naomi' });
        await begin(page);
        await lose(page, 100);
        await expect(page.locator('#name-input')).toHaveValue('Naomi');
    });

    test('a name in the box is kept even without Save', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 100);
        await settle(page);
        await page.locator('#name-input').fill('Boaz');
        await page.locator('#btn-start').click();
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Boaz', score: 100, field: 1 }]);
    });

    test('a name is shown as text, whatever is in it', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 5, field: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
    });

    test('a score below the five, or none, asks for no name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 4000);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('keys left over from play do not get into the name', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 100);
        await page.keyboard.press('d');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#name-input')).toHaveValue('');
    });
});

test.describe('the window', () => {
    test('play does not keep going back to storage', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        const reads = await page.evaluate(() => {
            let n = 0;
            const read = Storage.prototype.getItem;
            Storage.prototype.getItem = function (key) { n++; return read.call(this, key); };
            for (let i = 0; i < 60; i++) tick();
            return n;
        });
        expect(reads).toBe(0);
        await expect(page.locator('#best')).toHaveText('9000');
    });

    test('the whole game fits, sharp and undistorted, whatever its size', async ({ page }) => {
        await open(page);
        await begin(page, 11);
        for (const size of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 800, height: 450 }, { width: 500, height: 900 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(100);
            const m = await get(page, () => {
                const b = canvas.getBoundingClientRect();
                return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, shape: b.width / b.height, pixels: canvas.width / b.width, doc: [document.documentElement.scrollWidth, document.documentElement.scrollHeight] };
            });
            const at = `${size.width}×${size.height}`;
            expect(m.top, at).toBeGreaterThan(0);
            expect(m.bottom, at).toBeLessThanOrEqual(size.height);
            expect(m.shape, at).toBeCloseTo(await get(page, () => W / VIEW_H), 1);
            expect(m.pixels, at).toBeCloseTo(1, 1);
            expect(m.doc[0], at).toBeLessThanOrEqual(size.width);
            expect(m.doc[1], at).toBeLessThanOrEqual(size.height);
            expect(Math.max((m.right - m.left) / size.width, (m.bottom - m.top) / size.height), at).toBeGreaterThan(0.75);
        }
    });

    test('the clock runs by itself', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { autoRun = true; });
        const y = await get(page, () => run.thistles[0].y);
        await expect.poll(() => get(page, () => run.thistles[0].y)).not.toBe(y);
    });
});
