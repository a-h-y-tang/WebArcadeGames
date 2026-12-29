// Menus, pausing, and what the browser remembers.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, startCalm, finish } = require('./helpers');

const five = [500, 400, 300, 200, 100].map((score, i) => ({ name: `Hand ${i + 1}`, score, work: 1 }));
const saved = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const clear = (page) => page.evaluate(() => {
    timber = work.need;
    for (let i = 0; i < 5; i++) hop(-1);
});

test('the menu tells the story, and Space or the button starts', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Cedars to Joppa');
    await expect(page.locator('#overlay-title')).toHaveText('Cedars to Joppa');
    await expect(page.locator('#overlay-sub')).toContainText('1 Kings 5:9');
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
    await startCalm(page);
    await page.keyboard.press('p');
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    expect(await page.evaluate(() => { const d = daylight; step(500); hop(-1); return [daylight - d, player.row]; })).toEqual([0, 5]);
    await page.keyboard.press('P');
    await expect(page.locator('#overlay')).toBeHidden();
    expect(await page.evaluate(() => state)).toBe('running');
});

test('leaving the window pauses', async ({ page }) => {
    await open(page);
    await startCalm(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await page.evaluate(() => state)).toBe('paused');
});

test('finishing a work opens the next, and it can be started from the menu', async ({ page }) => {
    await open(page);
    await startCalm(page);
    await clear(page);
    expect(await saved(page, 'frostbite-reached')).toBe('2');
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

test('a work opened in another tab is not shut again', async ({ page }) => {
    await open(page);
    await startCalm(page);
    await page.evaluate(() => localStorage.setItem('frostbite-reached', '6'));
    await clear(page);
    expect(await saved(page, 'frostbite-reached')).toBe('6');
    expect(await page.evaluate(() => reached)).toBe(6);
});

test('the score is kept from work to work, and starts again after a loss', async ({ page }) => {
    await open(page);
    await startCalm(page);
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
    await startCalm(page);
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
    await expect(page.locator('#overlay-title')).toHaveText('Cedars to Joppa');
});

test('the last name is offered again', async ({ page }) => {
    await open(page, { 'frostbite-name': 'Boaz' });
    await startCalm(page);
    await finish(page, 10);
    await expect(page.locator('#name-input')).toHaveValue('Boaz');
});

test('only the best five are kept, and an equal score comes after the older', async ({ page }) => {
    await open(page, { 'frostbite-scores': five });
    await startCalm(page);
    await finish(page, 300);
    await page.locator('#name-input').fill('New');
    await page.keyboard.press('Enter');
    expect(JSON.parse(await saved(page, 'frostbite-scores')).map((s) => s.name)).toEqual(['Hand 1', 'Hand 2', 'Hand 3', 'New', 'Hand 4']);
});

test('a score below the fifth, or of nothing, is not asked about', async ({ page }) => {
    await open(page, { 'frostbite-scores': five });
    for (const points of [100, 0]) {
        await startCalm(page);
        await finish(page, points);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    }
});

test('a name is shown as text, never as markup', async ({ page }) => {
    await open(page, { 'frostbite-scores': [{ name: '<b>x</b>', score: 5, work: 1 }] });
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
});

test('a score nobody signs is kept, whether play goes on or the page closes', async ({ page }) => {
    await open(page, { 'frostbite-name': 'Anna' });
    await startCalm(page);
    await finish(page, 50);
    await page.locator('#btn-start').click();
    expect(JSON.parse(await saved(page, 'frostbite-scores'))).toEqual([{ name: 'Anna', score: 50, work: 1 }]);
    await page.evaluate(() => { score = 90; });
    await page.goto('about:blank');
    await page.goto(GAME_URL);
    expect(JSON.parse(await saved(page, 'frostbite-scores')).map((s) => s.score)).toEqual([90, 50]);
});

test('leaving a paused game keeps its score, and the best is up to date at once', async ({ page }) => {
    await open(page);
    await startCalm(page);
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
        'frostbite-scores': [null, 7, { name: 'A', score: 'x', work: 1 }, { name: 'B', score: 5, work: 99 }, { name: 'Good', score: 9, work: 2 }],
        'frostbite-reached': '999',
    });
    expect(await page.evaluate(() => [loadScores(), reached])).toEqual([[{ name: 'Good', score: 9, work: 2 }], 1]);
    await page.evaluate(() => localStorage.setItem('frostbite-scores', '{oops'));
    await page.reload();
    expect(await page.evaluate(() => loadScores())).toEqual([]);
    expect(errors).toEqual([]);
});

test('the game plays on when the browser refuses storage', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
    });
    await open(page);
    await startCalm(page);
    await finish(page, 77);
    await page.locator('#name-input').fill('Job');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores tbody tr')).toHaveText(['1Job771']);
});

test('keys still held when the game ends do not type a name or start again', async ({ page }) => {
    await open(page);
    await startCalm(page);
    await page.evaluate(() => { score = 60; endGame(); });
    await page.keyboard.press('d');
    await page.keyboard.press('Enter');
    await expect(page.locator('#name-form')).toBeVisible();
    await expect(page.locator('#name-input')).toHaveValue('');
});

test('the mouse plays too: click a row to hop, drag to walk', async ({ page }) => {
    await open(page);
    await startCalm(page);
    const box = await page.locator('#canvas').boundingBox();
    const at = (row) => page.evaluate((r) => ROW_Y[r] / H, row).then((f) => box.y + box.height * f);
    await page.mouse.click(box.x + 100, await at(2)); // towards it, one row at a time
    expect(await page.evaluate(() => player.row)).toBe(4);
    await page.mouse.click(box.x + 100, await at(4)); // the row you are on: nothing
    expect(await page.evaluate(() => player.row)).toBe(4);
    await page.mouse.click(box.x + 100, await at(5));
    expect(await page.evaluate(() => player.row)).toBe(5);
    await page.mouse.move(box.x + 100, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 150, box.y + 100, { steps: 3 });
    expect(await page.evaluate(() => walking)).toBe(1);
    await page.mouse.move(box.x + 60, box.y + 100, { steps: 3 });
    expect(await page.evaluate(() => walking)).toBe(-1);
    await page.mouse.up();
    expect(await page.evaluate(() => [walking, player.row])).toEqual([0, 5]);
});

test('the arrows and WASD hop and walk, and a held key hops once', async ({ page }) => {
    await open(page);
    await startCalm(page);
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('ArrowUp');
    expect(await page.evaluate(() => player.row)).toBe(4);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.press('s');
    expect(await page.evaluate(() => player.row)).toBe(5);
    await page.keyboard.down('d');
    expect(await page.evaluate(() => walking)).toBe(1);
    await page.keyboard.down('ArrowLeft'); // the later key wins
    expect(await page.evaluate(() => walking)).toBe(-1);
    await page.keyboard.up('ArrowLeft');
    expect(await page.evaluate(() => walking)).toBe(1);
    await page.keyboard.up('d');
    expect(await page.evaluate(() => walking)).toBe(0);
});

test('a key let go while the game is paused is not still held afterwards', async ({ page }) => {
    await open(page);
    await startCalm(page);
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('p');
    expect(await page.evaluate(() => { const { x } = player; step(500); return [state, player.x - x]; })).toEqual(['running', 0]);
});

test('a press cut off by a pause does not block the next one', async ({ page }) => {
    await open(page);
    await startCalm(page);
    const send = (type, id) => page.evaluate(([t, pointerId]) => {
        canvas.setPointerCapture = () => {}; // made-up pointers cannot be captured
        const b = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new PointerEvent(t, { pointerId, button: 0, bubbles: true, clientX: b.left + 50, clientY: b.top + 50 }));
    }, [type, id]);
    await send('pointerdown', 7);
    await page.evaluate(() => { pauseGame(); resumeGame(); });
    await send('pointerup', 7);
    expect(await page.evaluate(() => player.row)).toBe(5);
    await send('pointerdown', 7); // its release never comes
    await page.evaluate(() => { pauseGame(); resumeGame(); });
    await send('pointerdown', 8);
    await send('pointerup', 8);
    expect(await page.evaluate(() => player.row)).toBe(4);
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
        expect(m.ratio, where).toBeCloseTo(400 / 520, 1);
        expect(m.h, where).toBeGreaterThan(height * 0.55);
    }
});
