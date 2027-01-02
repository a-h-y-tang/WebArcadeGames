// High scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, KEYS, open, start, finish, placeHands } = require('./helpers');

const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, mountain: 1 })));
const savedScores = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEYS.scores);
const scoreRows = (page) => page.locator('#scores tbody tr');
const state = (page) => page.evaluate(() => state);

test('the menu has the name, the verse and how to play', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Clefts of the Rock');
    await expect(page.locator('#overlay-title')).toHaveText('Clefts of the Rock');
    await expect(page.locator('#overlay-sub')).toContainText('Song of Solomon');
    await expect(page.locator('#overlay-goal')).toContainText('one hand at a time');
    await expect(page.locator('#controls-hint')).toContainText('left hand');
    await expect(page.locator('#controls-hint')).toContainText('right hand');
});

for (const how of ['Space', 'Enter', 'click']) {
    test(`the game starts with ${how}`, async ({ page }) => {
        await open(page);
        if (how === 'click') await page.locator('#btn-start').click();
        else await page.keyboard.press(how);
        expect(await state(page)).toBe('running');
        await expect(page.locator('#overlay')).toBeHidden();
    });
}

test.describe('the top five', () => {
    test('can be read from the menu, even when empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Clefts of the Rock');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { [KEYS.scores]: list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Jonathan');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toHaveText('2Jonathan5003');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, mountain: 1 }, { name: 'Jonathan', score: 500, mountain: 3 }, { name: 'P2', score: 300, mountain: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Jonathan');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { [KEYS.scores]: list(900, 800, 700, 600, 500) });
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

    test('the keys of the climb do not write in the name box', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('w');
        await page.evaluate(() => { score = 100; endGame(); });
        await page.keyboard.press('d');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('w'); // still held
        await expect(page.locator('#name-input')).toHaveValue('');
        await expect(page.locator('#name-form')).toBeVisible();
        await page.keyboard.up('w');
        await page.keyboard.type('Wanda');
        await expect(page.locator('#name-input')).toHaveValue('Wanda');
    });

    for (const where of ['over', 'cleared', 'paused', 'running']) {
        test(`the score is kept when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
                if (s === 'cleared') state = 'cleared';
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, mountain: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('the best score of the first version still counts', async ({ page }) => {
        await open(page, { [KEYS.oldBest]: '640' });
        await expect(page.locator('#best')).toHaveText('640');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('640');
    });

    test('a damaged save is passed over', async ({ page }) => {
        const bad = [null, 7, { name: 'x' }, { name: 'A', score: -5, mountain: 1 }, { name: 'B', score: 9, mountain: 99 }, { name: 'Ruth', score: 50, mountain: 2 }];
        await open(page, { [KEYS.scores]: JSON.stringify(bad), [KEYS.best]: 'lots', [KEYS.reached]: '99' });
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveText(['1Ruth502']);
        expect(await page.evaluate(() => [best, reached])).toEqual([50, 1]);
        await page.evaluate((k) => localStorage.setItem(k, '{oops'), KEYS.scores);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveCount(0);
    });

    test('everything works when the browser refuses storage', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('no'); } }));
        await page.goto(GAME_URL);
        await page.evaluate(() => { autoStep = false; });
        await start(page);
        await finish(page, 300);
        await page.locator('#name-input').fill('Caleb');
        await page.keyboard.press('Enter');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveText(['1Caleb3001']);
    });
});

test.describe('the mountains on the menu', () => {
    test('a mountain reached can be started from, and the choice stays in range', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
        await start(page);
        await placeHands(page, 20);
        await page.evaluate(() => checkSummit());
        await page.reload();
        await page.evaluate(() => { autoStep = false; });
        await expect(page.locator('#pick-name')).toHaveText('2. Moriah');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toHaveText('2. Moriah');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText('1. Ararat');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, roofRow])).toEqual(['running', 2, 25]);
    });

    test('a summit shows its verse, and waits a moment before it takes a press', async ({ page }) => {
        await open(page);
        await start(page);
        await placeHands(page, 20);
        await page.evaluate(() => checkSummit());
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 8:4');
        await page.keyboard.press('Space');
        expect(await state(page)).toBe('cleared');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });

    test('after a game over the same mountain is offered again, from nothing', async ({ page }) => {
        await open(page);
        await start(page, 4);
        await finish(page, 900);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['running', 4, 0, 3]);
    });
});

test('keys with Ctrl, Alt or Cmd are left to the browser', async ({ page }) => {
    await open(page);
    await start(page);
    for (const combo of ['Control+ArrowUp', 'Alt+w', 'Meta+ArrowUp', 'Control+p']) {
        const taken = await page.evaluate((c) => {
            const [mod, key] = c.split('+');
            return !document.body.dispatchEvent(new KeyboardEvent('keydown', { key, [{ Control: 'ctrlKey', Alt: 'altKey', Meta: 'metaKey' }[mod]]: true, bubbles: true, cancelable: true }));
        }, combo);
        expect(taken, combo).toBe(false);
    }
    expect(await page.evaluate(() => [state, leftHand.row, rightHand.row])).toEqual(['running', 0, 0]);
});

for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 600], [800, 1000], [600, 400], [360, 640]]) {
    test(`everything fits a window of ${width}×${height}, and the picture is sharp`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        await page.keyboard.press('Space');
        await page.waitForTimeout(80);
        const seen = await page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            return {
                scroll: [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight],
                ratio: c.width / c.height, pixels: canvas.width / c.width / devicePixelRatio, fills: Math.max(c.width / innerWidth, c.height / innerHeight),
            };
        });
        expect(seen.scroll).toEqual([true, true]);
        expect(seen.ratio).toBeCloseTo(7 / 6, 1);
        expect(seen.pixels).toBeCloseTo(1, 1);
        expect(seen.fills).toBeGreaterThan(0.7);
        for (const id of ['#score', '#level', '#lives', '#height', '#best']) {
            const box = await page.locator(id).boundingBox();
            expect(box.x, id).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width, id).toBeLessThanOrEqual(width);
        }
    });
}

test('Tab stays off the pause button while a menu covers it', async ({ page }) => {
    await open(page);
    await page.locator('#btn-pause').evaluate((b) => b.focus());
    await expect(page.locator('#btn-pause')).not.toBeFocused();
    await page.keyboard.press('Space');
    expect(await state(page)).toBe('running');
    await page.locator('#btn-pause').click();
    await page.locator('#btn-pause').evaluate((b) => b.focus());
    await expect(page.locator('#btn-pause')).not.toBeFocused();
});
