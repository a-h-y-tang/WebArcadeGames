// The page around the game: menus, high scores, saves, keys, mouse, window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, begin, settle } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

const state = (page) => page.evaluate(() => window.eval('state'));
const finish = async (page, points) => {
    await page.evaluate((p) => { startGame(0); score = p; endGame(); }, points);
    await settle(page);
};
const LIST = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i + 1}`, score, hour: i + 1 }));
const save = (page, key, value) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, typeof value === 'string' ? value : JSON.stringify(value)]);

test.describe('menu', () => {
    test('names the game and its verse, with no trademarked title left', async ({ page }) => {
        await expect(page).toHaveTitle('Abram\'s Watch');
        await expect(page.locator('#overlay-title')).toHaveText('Abram\'s Watch');
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 15:11');
        expect(await page.content()).not.toMatch(/galaga|alien|fighter/i);
    });

    test('Space starts, P pauses and resumes', async ({ page }) => {
        await page.keyboard.press('Space');
        expect(await state(page)).toBe('running');
        await expect(page.locator('#overlay')).toBeHidden();
        await page.keyboard.press('p');
        expect(await state(page)).toBe('paused');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.keyboard.press('p');
        expect(await state(page)).toBe('running');
    });

    test('any hour reached can be chosen, and none beyond', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await save(page, 'abramswatch-reached', '3');
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-next').click({ force: true }); // it is aria-disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => hour)).toBe(1);
        await expect(page.locator('#hour')).toHaveText('2/12');
    });

    test('a cleared hour shows its verse and leads to the next', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { clearSky(); step(16); });
        await expect(page.locator('#overlay-sub')).toContainText('Genesis');
        await settle(page);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, hour])).toEqual(['running', 1]);
    });

    test('strength is said to return only when some does', async ({ page }) => {
        for (const [strength, says] of [[2, true], [3, false]]) {
            await begin(page);
            await page.evaluate((n) => { lives = n; clearSky(); step(16); }, strength);
            await expect(page.locator('#overlay-help')).toContainText('5 of 5 pieces kept: +250.');
            expect((await page.locator('#overlay-help').textContent()).includes('strength returns')).toBe(says);
        }
    });

    test('a spoiled piece is told to screen readers', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spoil(0); });
        await expect(page.locator('#live')).toHaveText('A piece is spoiled. 4 left.');
    });

    test('the end tells of the covenant', async ({ page }) => {
        await begin(page, 11);
        await page.evaluate(() => { clearSky(); step(16); });
        await expect(page.locator('#overlay-sub')).toContainText('covenant with Abram');
        await settle(page);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Abram\'s Watch');
    });
});

test.describe('high scores', () => {
    test('a first score is signed, kept, and found on the menu after a reload', async ({ page }) => {
        await finish(page, 730);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toContainText('Miriam');
        await page.reload();
        await expect(page.locator('#best')).toHaveText('730');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores tbody tr')).toContainText('730');
    });

    test('only five are kept, best first; a sixth pushes the last out', async ({ page }) => {
        await save(page, 'abramswatch-scores', LIST);
        await page.reload();
        await page.evaluate(() => { autoStep = false; });
        await finish(page, 250);
        await page.keyboard.type('New');
        await page.keyboard.press('Enter');
        const rows = await page.locator('#scores tbody tr').allInnerTexts();
        expect(rows.map((r) => r.split('\t')[1])).toEqual(['P1', 'P2', 'P3', 'New', 'P4']);
    });

    test('a score below the fifth, or equal to it, or of nothing, asks for no name', async ({ page }) => {
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
        await save(page, 'abramswatch-scores', LIST);
        for (const points of [50, 100]) {
            await finish(page, points);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        }
    });

    test('a name is trimmed, cut to twelve letters and shown as plain text', async ({ page }) => {
        await finish(page, 100);
        await page.evaluate(() => { nameInput.value = '  <b>Zipporah the Second</b> '; });
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>Zipporah');
        expect(await page.locator('#scores b').count()).toBe(0);
    });

    test('an unsigned score is kept when the player goes on', async ({ page }) => {
        await finish(page, 640);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => loadScores())).toMatchObject([{ score: 640, hour: 1 }]);
        expect(await state(page)).toBe('running');
    });

    test('leaving a watch half way, or closing the page, keeps its score', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 90; pauseGame(); });
        await page.locator('#btn-home').click();
        expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([90]);
        await begin(page);
        await page.evaluate(() => { score = 120; });
        await page.reload();
        expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([120, 90]);
    });

    test('damaged saves are ignored', async ({ page }) => {
        for (const bad of ['{', 'null', '[null, 4, {"name":"x"}]', '[{"name":"x","score":-4,"hour":1}]', '[{"name":"x","score":5,"hour":99}]']) {
            await save(page, 'abramswatch-scores', bad);
            await save(page, 'abramswatch-reached', '99');
            await page.reload();
            await expect(page.locator('#best')).toHaveText('0');
            await expect(page.locator('#picker')).toBeHidden();
        }
    });

    test('the game plays and keeps scores for the visit when storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.evaluate(() => { autoStep = false; });
        await finish(page, 70);
        await page.keyboard.type('Ana');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toContainText('Ana');
    });
});

test.describe('keys', () => {
    test('keys still held when the watch ends do not start another', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => { score = 0; endGame(); });
        await page.keyboard.down('Space'); // a repeat
        await page.keyboard.press('ArrowLeft');
        expect(await state(page)).toBe('over');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const press = (key) => page.evaluate((k) => {
            const e = new KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return [e.defaultPrevented, state];
        }, key);
        for (const k of ['a', 'd', 'p']) expect(await press(k)).toEqual([false, 'idle']);
        await begin(page);
        expect(await press('p')).toEqual([false, 'running']);
    });

    test('letting go of A with Shift down stops him', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('a');
        await page.keyboard.down('Shift');
        await page.keyboard.up('A');
        expect(await page.evaluate(() => steering())).toBe(0);
    });

    test('leaving the window pauses and lets go of every key', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('ArrowLeft');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, steering()])).toEqual(['paused', 0]);
    });

    test('Space throws and does not press a button left behind', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.keyboard.press('Space');
        await page.evaluate(() => step(1));
        expect(await page.evaluate(() => [state, shots.length])).toEqual(['running', 1]);
    });
});

test('with the mouse held on the field he walks to it and throws', async ({ page }) => {
    await begin(page);
    const box = await page.locator('#canvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.8);
    await page.mouse.down();
    const got = await page.evaluate(() => {
        let thrown = false;
        for (let i = 0; i < 120; i++) { step(16); thrown = thrown || shots.length > 0; }
        return [abram.x + abram.w / 2, WIDTH * 0.9, thrown];
    });
    expect(Math.abs(got[0] - got[1])).toBeLessThan(8);
    expect(got[2]).toBe(true);
    await page.mouse.up();
    expect(await page.evaluate(() => steering())).toBe(0);
});

test('the whole game fits windows of many sizes', async ({ page }) => {
    for (const [width, height] of [[1280, 720], [800, 600], [1920, 1080], [600, 400], [360, 740], [1000, 320]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(120);
        const m = await page.evaluate(() => ({
            w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
            board: canvas.getBoundingClientRect().toJSON(),
        }));
        expect(m.w, `${width}×${height}`).toBeLessThanOrEqual(width);
        expect(m.h, `${width}×${height}`).toBeLessThanOrEqual(height);
        expect(m.board.height).toBeGreaterThan(Math.min(height, width * 1.25) * 0.6);
        expect(m.board.width / m.board.height).toBeCloseTo(0.8, 1);
    }
});

test('the figures above the field follow the game', async ({ page }) => {
    await begin(page);
    await page.evaluate(() => { twigs.push({ x: abram.x + 8, y: abram.y + 4, w: 6, h: 12 }); step(1); });
    await expect(page.locator('#lives')).toHaveText('2');
    await expect(page.locator('#hour')).toHaveText('1/12');
});

test('every hour, and the end, can be drawn', async ({ page }) => {
    await page.evaluate(() => {
        HOURS.forEach((h, i) => {
            startGame(i);
            for (let t = 0; t < 6000; t += 16) { grace = 1000; step(16); if (t % 480 === 0) draw(); }
        });
        clearSky();
        step(16);
        draw();
    });
    expect(await state(page)).toBe('won');
});
