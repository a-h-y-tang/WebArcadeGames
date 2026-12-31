// Menus, pausing, and what the browser remembers.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, stage, finish } = require('./helpers');

const five = [500, 400, 300, 200, 100].map((score, i) => ({ name: `Hand ${i + 1}`, score, ground: 1 }));
const saved = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const clear = (page) => page.evaluate(() => { moles = []; finishGround(); });

test('the menu tells the story, and Space or the button starts', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Founded upon a Rock');
    await expect(page.locator('#overlay-title')).toHaveText('Founded upon a Rock');
    await expect(page.locator('#overlay-sub')).toContainText('Luke 6:48');
    await expect(page.locator('#picker')).toBeHidden();
    await page.keyboard.press('Space');
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#level')).toHaveText('1/12');
    await page.reload();
    await page.locator('#btn-start').click();
    await expect(page.locator('#overlay')).toBeHidden();
});

test('P pauses and goes on, and nothing moves meanwhile', async ({ page }) => {
    await open(page);
    await stage(page);
    await page.keyboard.press('p');
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    expect(await page.evaluate(() => { const t = clock; step(500); return [clock - t, movePlayer('down'), pump(), player.r]; })).toEqual([0, false, false, 0]);
    await page.keyboard.press('P');
    await expect(page.locator('#overlay')).toBeHidden();
    expect(await page.evaluate(() => state)).toBe('running');
});

test('leaving the window pauses', async ({ page }) => {
    await open(page);
    await stage(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await page.evaluate(() => state)).toBe('paused');
});

test('finishing a ground opens the next, and it can be started from the menu', async ({ page }) => {
    await open(page);
    await stage(page);
    await clear(page);
    expect(await saved(page, 'digdug-reached')).toBe('2');
    await page.keyboard.press('Space'); // still held from play: ignored
    expect(await page.evaluate(() => state)).toBe('cleared');
    await page.waitForTimeout(SETTLE);
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    await page.reload();
    await expect(page.locator('#pick-name')).toContainText('2. ');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#pick-name')).toContainText('1. ');
    await page.keyboard.press('ArrowRight');
    await page.locator('#btn-start').click();
    expect(await page.evaluate(() => level)).toBe(2);
});

test('a ground opened in another tab is not shut again', async ({ page }) => {
    await open(page);
    await stage(page);
    await page.evaluate(() => localStorage.setItem('digdug-reached', '6'));
    await clear(page);
    expect(await saved(page, 'digdug-reached')).toBe('6');
    expect(await page.evaluate(() => reached)).toBe(6);
});

test('the score is kept from ground to ground, and starts again after a loss', async ({ page }) => {
    await open(page);
    await stage(page);
    await page.evaluate(() => { score = 700; });
    await clear(page);
    await page.waitForTimeout(SETTLE);
    await page.locator('#btn-start').click();
    expect(await page.evaluate(() => score)).toBeGreaterThanOrEqual(800);
    await finish(page, 0);
    await page.locator('#btn-start').click();
    expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['running', 2, 0, 3]);
});

test('a top five score is signed, listed, and there from the menu after a reload', async ({ page }) => {
    await open(page);
    await stage(page);
    await finish(page, 1234);
    await expect(page.locator('#name-form')).toBeVisible();
    await page.locator('#name-input').fill('  Ruth   of Moab the gleaner ');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores tr.mine')).toHaveText('1Ruth of Moab12341');
    await page.reload();
    await expect(page.locator('#best')).toHaveText('1234');
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody tr')).toHaveText(['1Ruth of Moab12341']);
    await page.locator('#btn-home').click();
    await expect(page.locator('#overlay-title')).toHaveText('Founded upon a Rock');
});

test('the last name is offered again', async ({ page }) => {
    await open(page, { 'digdug-name': 'Boaz' });
    await stage(page);
    await finish(page, 10);
    await expect(page.locator('#name-input')).toHaveValue('Boaz');
});

test('only the best five are kept, and an equal score comes after the older', async ({ page }) => {
    await open(page, { 'digdug-scores': five });
    await stage(page);
    await finish(page, 300);
    await page.locator('#name-input').fill('New');
    await page.keyboard.press('Enter');
    expect(JSON.parse(await saved(page, 'digdug-scores')).map((s) => s.name)).toEqual(['Hand 1', 'Hand 2', 'Hand 3', 'New', 'Hand 4']);
});

test('a score below the fifth, or of nothing, is not asked about', async ({ page }) => {
    await open(page, { 'digdug-scores': five });
    for (const points of [100, 0]) {
        await stage(page);
        await finish(page, points);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    }
});

test('a name is shown as text, never as markup', async ({ page }) => {
    await open(page, { 'digdug-scores': [{ name: '<b>x</b>', score: 5, ground: 1 }] });
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
});

test('a score nobody signs is kept, whether play goes on or the page closes', async ({ page }) => {
    await open(page, { 'digdug-name': 'Anna' });
    await stage(page);
    await finish(page, 50);
    await page.locator('#btn-start').click();
    expect(JSON.parse(await saved(page, 'digdug-scores'))).toEqual([{ name: 'Anna', score: 50, ground: 1 }]);
    await page.evaluate(() => { score = 90; });
    await page.goto('about:blank');
    await page.goto(GAME_URL);
    expect(JSON.parse(await saved(page, 'digdug-scores')).map((s) => s.score)).toEqual([90, 50]);
});

test('leaving a paused game keeps its score, and the best is up to date at once', async ({ page }) => {
    await open(page);
    await stage(page);
    await page.evaluate(() => { score = 640; pauseGame(); });
    await page.locator('#btn-home').click();
    await expect(page.locator('#best')).toHaveText('640');
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody tr')).toHaveText(['1Friend6401']);
});

test('damaged saves are ignored', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, {
        'digdug-scores': [null, 7, { name: 'A', score: 'x', ground: 1 }, { name: 'B', score: 5, ground: 99 }, { name: 'Good', score: 9, ground: 2 }],
        'digdug-reached': '999',
    });
    expect(await page.evaluate(() => [loadScores(), reached])).toEqual([[{ name: 'Good', score: 9, ground: 2 }], 1]);
    await page.evaluate(() => localStorage.setItem('digdug-scores', '{oops'));
    await page.reload();
    expect(await page.evaluate(() => loadScores())).toEqual([]);
    expect(errors).toEqual([]);
});

test('the game plays on when the browser refuses storage', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
    });
    await open(page);
    await stage(page);
    await finish(page, 77);
    await page.locator('#name-input').fill('Job');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores tbody tr')).toHaveText(['1Job771']);
});

test('keys still held when the game ends do not type a name or start again', async ({ page }) => {
    await open(page);
    await stage(page);
    await page.evaluate(() => { score = 60; endGame(); });
    await page.keyboard.press('d');
    await page.keyboard.press('Enter');
    await expect(page.locator('#name-form')).toBeVisible();
    await expect(page.locator('#name-input')).toHaveValue('');
});

test('the mouse plays too: drag to dig that way, click to puff', async ({ page }) => {
    await open(page);
    await stage(page, { at: [5, 5] });
    const box = await page.locator('#canvas').boundingBox();
    const at = () => page.evaluate(() => [player.r, player.c]);
    await page.mouse.move(box.x + 100, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + 105, { steps: 4 });
    expect(await at()).toEqual([5, 6]);
    await page.evaluate(() => step(PLAYER_STEP_MS + 5));
    expect(await at()).toEqual([5, 7]);
    await page.mouse.move(box.x + 160, box.y + 165, { steps: 4 }); // without letting go
    await page.evaluate(() => step(PLAYER_STEP_MS + 5));
    expect(await at()).toEqual([6, 7]);
    await page.mouse.up();
    await page.evaluate(() => { step(500); gust = null; });
    expect(await at()).toEqual([6, 7]);
    await page.mouse.click(box.x + 100, box.y + 100);
    expect(await page.evaluate(() => gust !== null)).toBe(true);
    expect(await at()).toEqual([6, 7]);
});

test('Space on a menu button presses it once, and does not also puff', async ({ page }) => {
    await open(page);
    await page.locator('#btn-start').focus();
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => [state, gust])).toEqual(['running', null]);
});

test('keys let go while the game is paused are not still held afterwards', async ({ page }) => {
    await open(page);
    await stage(page);
    await page.keyboard.down('ArrowDown');
    await page.keyboard.down('Space');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.keyboard.up('ArrowDown');
    await page.keyboard.up('Space');
    await page.keyboard.press('p');
    expect(await page.evaluate(() => { const { r } = player; gust = null; step(800); return [state, player.r - r, gust]; })).toEqual(['running', 0, null]);
});

test('browser shortcuts are left alone', async ({ page }) => {
    await open(page);
    await stage(page);
    await page.keyboard.press('Control+s');
    await page.keyboard.press('Alt+ArrowLeft');
    expect(await page.evaluate(() => [player.r, player.c, state])).toEqual([0, 6, 'running']);
});

test('a press cut off by a pause does not block the next one', async ({ page }) => {
    await open(page);
    await stage(page);
    const send = (type, id) => page.evaluate(([t, pointerId]) => {
        canvas.setPointerCapture = () => {}; // made-up pointers cannot be captured
        const b = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new PointerEvent(t, { pointerId, button: 0, bubbles: true, clientX: b.left + 50, clientY: b.top + 50 }));
    }, [type, id]);
    await send('pointerdown', 7); // its release never comes
    await page.evaluate(() => { pauseGame(); resumeGame(); });
    await send('pointerdown', 8);
    await send('pointerup', 8);
    expect(await page.evaluate(() => gust !== null)).toBe(true);
});

test('the game fits windows of every shape without scrolling', async ({ page }) => {
    await open(page);
    for (const [width, height] of [[1280, 720], [1920, 1080], [500, 900], [900, 420], [360, 640]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(100);
        const m = await page.evaluate(() => {
            const b = canvas.getBoundingClientRect();
            return { top: b.top, bottom: b.bottom, ratio: b.width / b.height, h: b.height, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
        });
        const where = `${width}×${height}`;
        expect(m.top, where).toBeGreaterThanOrEqual(0);
        expect(m.bottom, where).toBeLessThanOrEqual(height);
        expect(m.sw, where).toBeLessThanOrEqual(width);
        expect(m.sh, where).toBeLessThanOrEqual(height);
        expect(m.ratio, where).toBeCloseTo(390 / 520, 1);
        expect(m.h, where).toBeGreaterThan(height * 0.55);
    }
});
