// Cases found in review.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');

const { open, openLevel, clearLevel, pass, fall, SAVE, SCORES } = H;
const get = (page, what) => page.evaluate(what);

test('a key held through a pause or a fall is still held after it', async ({ page }) => {
    await open(page);
    await openLevel(page);
    await page.keyboard.down('Space');
    await page.keyboard.press('p');
    expect(await get(page, () => state.holding)).toBe(false);
    await page.keyboard.press('p');
    expect(await get(page, () => state.holding)).toBe(true);
    await page.evaluate(() => stumble());
    await pass(page, 0.85);
    expect(await get(page, () => [state.status, state.holding])).toEqual(['running', true]);
    await page.keyboard.up('Space');
    expect(await get(page, () => state.holding)).toBe(false);
});

test('letting go of one key does not let go of another, nor does a right click', async ({ page }) => {
    await open(page);
    await openLevel(page);
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('Space');
    await page.keyboard.up('ArrowUp');
    expect(await get(page, () => state.holding)).toBe(true);
    await page.keyboard.up('Space');
    await page.mouse.move(600, 400);
    await page.mouse.down();
    await page.mouse.click(600, 400, { button: 'right' });
    expect(await get(page, () => state.holding)).toBe(true);
});

test('the list of levels keeps its place', async ({ page }) => {
    await open(page);
    const card = page.locator('.level-card').nth(59);
    await card.click();
    await page.locator('#hamburger').click();
    await expect(card).toBeInViewport();
    const list = page.locator('#level-list-wrapper');
    await list.evaluate((el) => { el.scrollTop = 1500; });
    await page.locator('#level-select-shop-btn').click();
    await page.locator('#close-shop').click();
    expect(await list.evaluate((el) => el.scrollTop)).toBe(1500);
});

for (const [how, leave] of [
    ['Next level', (page) => page.locator('#clear-next-btn').click()],
    ['Escape', (page) => page.keyboard.press('Escape')],
]) {
    test(`a name that was typed is kept when the player leaves with ${how}`, async ({ page }) => {
        await open(page);
        await clearLevel(page);
        await page.locator('#name-input').fill('Ruth');
        await leave(page);
        expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key))[0].name, SCORES)).toBe('Ruth');
    });
}

test('asking again about a locked level does not pile up notes', async ({ page }) => {
    await open(page);
    for (const n of [100, 100, 101, 102, 103, 100]) await page.locator('.level-card').nth(n).click();
    expect(await get(page, () => notes.length)).toBeLessThanOrEqual(2);
});

test('coins that come from anywhere count for trophies and hidden levels', async ({ page }) => {
    await open(page, { [SAVE]: { coins: 600 } });
    expect(await get(page, () => game.trophies)).toEqual(expect.arrayContaining(['rich', 'richer']));
    await open(page, { [SAVE]: {} });
    await clearLevel(page);
    expect(await get(page, () => game.open[100])).toBe(true);
});

test('the picture is still when the run is', async ({ page }) => {
    await open(page);
    await openLevel(page);
    await fall(page);
    await pass(page, 0.1);
    expect(await get(page, () => state.before.scroll === state.run.scroll)).toBe(true);
});

test('pause opens before the first press, and nothing can spoil a clear', async ({ page }) => {
    await open(page);
    await openLevel(page);
    await page.locator('#pause-btn').click();
    await expect(page.locator('#pause-overlay')).toBeVisible();
    await page.locator('#pause-resume-btn').click();
    expect(await get(page, () => [menu, state.status, state.paused])).toEqual([null, 'ready', false]);
    await H.play(page, H.wayThrough(1));
    await expect(page.locator('#practice-btn')).toBeDisabled();
    await expect(page.locator('#pause-btn')).toBeDisabled();
    await pass(page, 6);
    await page.locator('#clear-again-btn').click();
    await expect(page.locator('#practice-btn')).toBeEnabled();
});

test('a mark that cannot be set in the air says so', async ({ page }) => {
    await open(page);
    await openLevel(page);
    await page.locator('#practice-btn').click();
    await page.keyboard.press('Space');
    await page.evaluate(() => { for (let i = 0; i < 12; i++) tickGame(); addMark(); });
    await expect(page.locator('#toast')).toContainText('ground');
});

for (const [width, height] of [[740, 300], [640, 280], [1280, 280], [480, 360], [400, 400], [360, 560], [400, 560], [320, 480], [320, 320]]) {
    test(`everything has room at ${width}x${height}, in practice too`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        await openLevel(page);
        const picture = await page.locator('#stage').boundingBox();
        if (width >= 480) expect(picture.height).toBeGreaterThan(height * 0.7);
        for (const practice of [false, true]) {
            await page.evaluate((on) => { setPractice(on); showSwitches(); }, practice);
            const boxes = await page.evaluate(() => ['hamburger', 'stats', 'pause-btn', 'shop-btn', 'biome-name', 'coin-count', 'mark-btn', 'unmark-btn', 'rotate-hint', 'tang-brand-signature']
                .map((id) => ({ id, r: document.getElementById(id).getBoundingClientRect() }))
                .filter(({ r }) => r.width).map(({ id, r }) => ({ id, l: r.left, t: r.top, r: r.right, b: r.bottom })));
            expect(boxes.map((b) => b.id)).toEqual(expect.arrayContaining(practice ? ['pause-btn', 'mark-btn', 'unmark-btn'] : ['pause-btn']));
            const wrong = [];
            boxes.forEach((a, i) => {
                if (a.l < -1 || a.t < -1 || a.r > width + 1 || a.b > height + 1) wrong.push(`${a.id} is cut off`);
                for (const b of boxes.slice(i + 1)) if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) wrong.push(`${a.id} is on ${b.id}`);
            });
            expect(wrong, practice ? 'in practice' : 'outside practice').toEqual([]);
        }
    });
}

for (const [width, height] of [[1280, 720], [844, 390], [740, 300], [390, 664], [360, 560]]) {
    test(`the practice buttons do not cover the runner at ${width}x${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        await openLevel(page);
        await page.evaluate(() => {
            setPractice(true);
            showSwitches();
            state.course.solids = [];
            state.status = 'running';
            for (let i = 0; i < 240; i++) tickGame();
            pause();
        });
        const covered = await page.evaluate(() => {
            const box = document.getElementById('stage').getBoundingClientRect();
            const { scale, y } = state.camera;
            const foot = box.top + box.height / 720 * (360 + (GROUND_Y - 360 - y) * scale);
            return foot - document.getElementById('mark-btn').getBoundingClientRect().top;
        });
        expect(covered).toBeLessThanOrEqual(1);
    });
}
