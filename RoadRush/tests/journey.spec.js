// Menus, pausing, and what the browser remembers.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, startEmpty, finish } = require('./helpers');

const five = [500, 400, 300, 200, 100].map((score, i) => ({ name: `Rider ${i + 1}`, score, road: 1 }));
const saved = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const clear = (page) => page.evaluate(() => {
    road = { ...road, things: [], letters: [], length: dist + 1 };
    while (state === 'running') step(10);
});

test('the menu tells the story, and Space or the button starts', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Riders in Haste');
    await expect(page.locator('#overlay-title')).toHaveText('Riders in Haste');
    await expect(page.locator('#overlay-sub')).toContainText('Esther 8:14');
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
    await startEmpty(page);
    await page.keyboard.press('p');
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    expect(await page.evaluate(() => { const d = dist; step(500); hop(1); return [dist - d, player.lane]; })).toEqual([0, 1]);
    await page.keyboard.press('P');
    await expect(page.locator('#overlay')).toBeHidden();
    expect(await page.evaluate(() => state)).toBe('running');
});

test('leaving the window pauses', async ({ page }) => {
    await open(page);
    await startEmpty(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await page.evaluate(() => state)).toBe('paused');
});

test('clearing a road opens the next, and it can be started from the menu', async ({ page }) => {
    await open(page);
    await startEmpty(page);
    await clear(page);
    expect(await saved(page, 'roadrush-reached')).toBe('2');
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

test('the score is kept from road to road, and starts again after a loss', async ({ page }) => {
    await open(page);
    await startEmpty(page);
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
    await startEmpty(page);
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
    await expect(page.locator('#overlay-title')).toHaveText('Riders in Haste');
});

test('the last name is offered again', async ({ page }) => {
    await open(page, { 'roadrush-name': 'Boaz' });
    await startEmpty(page);
    await finish(page, 10);
    await expect(page.locator('#name-input')).toHaveValue('Boaz');
});

test('only the best five are kept, and an equal score comes after the older', async ({ page }) => {
    await open(page, { 'roadrush-scores': five });
    await startEmpty(page);
    await finish(page, 300);
    await page.locator('#name-input').fill('New');
    await page.keyboard.press('Enter');
    expect(JSON.parse(await saved(page, 'roadrush-scores')).map((s) => s.name)).toEqual(['Rider 1', 'Rider 2', 'Rider 3', 'New', 'Rider 4']);
});

test('a score below the fifth, or of nothing, is not asked about', async ({ page }) => {
    await open(page, { 'roadrush-scores': five });
    for (const points of [100, 0]) {
        await startEmpty(page);
        await finish(page, points);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    }
});

test('a name is shown as text, never as markup', async ({ page }) => {
    await open(page, { 'roadrush-scores': [{ name: '<b>x</b>', score: 5, road: 1 }] });
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
});

test('a score nobody signs is kept, whether play goes on or the page closes', async ({ page }) => {
    await open(page, { 'roadrush-name': 'Anna' });
    await startEmpty(page);
    await finish(page, 50);
    await page.locator('#btn-start').click();
    expect(JSON.parse(await saved(page, 'roadrush-scores'))).toEqual([{ name: 'Anna', score: 50, road: 1 }]);
    await page.evaluate(() => { score = 90; });
    await page.goto('about:blank');
    await page.goto(GAME_URL);
    expect(JSON.parse(await saved(page, 'roadrush-scores')).map((s) => s.score)).toEqual([90, 50]);
});

test('leaving a paused game keeps its score, and the best is up to date at once', async ({ page }) => {
    await open(page);
    await startEmpty(page);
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
        'roadrush-scores': [null, 7, { name: 'A', score: 'x', road: 1 }, { name: 'B', score: 5, road: 99 }, { name: 'Good', score: 9, road: 2 }],
        'roadrush-reached': '999',
    });
    expect(await page.evaluate(() => [loadScores(), reached])).toEqual([[{ name: 'Good', score: 9, road: 2 }], 1]);
    await page.evaluate(() => localStorage.setItem('roadrush-scores', '{oops'));
    await page.reload();
    expect(await page.evaluate(() => loadScores())).toEqual([]);
    expect(errors).toEqual([]);
});

test('the game plays on when the browser refuses storage', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
    });
    await open(page);
    await startEmpty(page);
    await finish(page, 77);
    await page.locator('#name-input').fill('Job');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores tbody tr')).toHaveText(['1Job771']);
});

test('keys still held when the game ends do not type a name or start again', async ({ page }) => {
    await open(page);
    await startEmpty(page);
    await page.evaluate(() => { score = 60; endGame(); });
    await page.keyboard.press('d');
    await page.keyboard.press('Enter');
    await expect(page.locator('#name-form')).toBeVisible();
    await expect(page.locator('#name-input')).toHaveValue('');
});

test('the mouse steers: click a lane, or drag', async ({ page }) => {
    await open(page);
    await startEmpty(page);
    const box = await page.locator('#canvas').boundingBox();
    const at = (lane) => box.x + (box.width * (40 + 80 * (lane + 0.5))) / 400;
    await page.mouse.click(at(3), box.y + 100);
    expect(await page.evaluate(() => player.lane)).toBe(3);
    await page.mouse.move(at(2), box.y + 100);
    await page.mouse.down();
    await page.mouse.move(at(2) - 30, box.y + 100);
    await page.mouse.up();
    expect(await page.evaluate(() => player.lane)).toBe(2);
});

test('a press cut off by a pause neither steers later nor blocks the next one', async ({ page }) => {
    await open(page);
    await startEmpty(page);
    const send = (type, id, lane) => page.evaluate(([t, pointerId, l]) => {
        const b = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new PointerEvent(t, { pointerId, button: 0, bubbles: true, clientX: b.left + (b.width * (40 + 80 * (l + 0.5))) / 400, clientY: b.top + 50 }));
    }, [type, id, lane]);
    await page.evaluate(() => { canvas.setPointerCapture = () => {}; }); // made-up pointers cannot be captured
    await send('pointerdown', 7, 3);
    await page.evaluate(() => { pauseGame(); resumeGame(); });
    await send('pointerup', 7, 3);
    expect(await page.evaluate(() => player.lane)).toBe(1);
    await send('pointerdown', 7, 3); // its release never comes
    await page.evaluate(() => { pauseGame(); resumeGame(); });
    await send('pointerdown', 8, 2);
    await send('pointerup', 8, 2);
    expect(await page.evaluate(() => player.lane)).toBe(2);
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
        expect(m.ratio, where).toBeCloseTo(2 / 3, 1);
        expect(m.h, where).toBeGreaterThan(height * 0.55);
    }
});
