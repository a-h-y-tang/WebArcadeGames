const { test, expect } = require('@playwright/test');
const { GAME_URL, open, start, lay, clear, tile } = require('./helpers');

// Cases found in review.
test.beforeEach(({ page }) => open(page));

test('Enter held down on the last pair does not sign the score', async ({ page }) => {
    await start(page);
    await clear(page, 1);
    await page.evaluate(() => { const [a, b] = findPairs(tiles, deal.faces, gone)[0]; chooseTile(a); buttons[b].focus(); });
    for (let n = 0; n < 4; n++) await page.keyboard.down('Enter');
    await expect(page.locator('#name-input')).toBeFocused();
    await page.keyboard.up('Enter');
    await expect(page.locator('#name-form')).toBeVisible();
    await page.keyboard.type('Ruth');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
});

test('a game put aside by a restart is asked about before it is given up', async ({ page }) => {
    await start(page);
    await clear(page, 10);
    await page.keyboard.press('r');
    await page.keyboard.press('n');
    await expect(page.locator('#btn-deal')).toHaveText('Give up your game?');
    await page.locator('#btn-start').click();
    await page.keyboard.press('u');
    await expect(page.locator('#left')).toHaveText('20');
});

test('Next does not lay a new board over a game begun in another tab', async ({ page, context }) => {
    await start(page);
    await clear(page);
    const other = await context.newPage();
    await other.goto(GAME_URL);
    await other.evaluate(() => { newGame(1); way[0].forEach(chooseTile); });
    await page.waitForTimeout(550);
    await page.locator('#btn-start').click();
    await expect(page.locator('#overlay-score')).toHaveText('Altar of Stones, 62 tiles left');
});

for (const [key, tiles] of [['u', '5'], ['Control+z', '5'], ['r', '5'], ['Escape', '3']]) {
    test(`${key} works when no pair is left, but not at once`, async ({ page }) => {
        await lay(page, ['1.1.1.1.1'], 'fish bee fish sun lion');
        await tile(page, 0).click();
        await tile(page, 2).click();
        const title = page.locator('#overlay-title');
        await page.keyboard.press(key);
        await expect(title).toHaveText('No pairs left');
        await page.waitForTimeout(550);
        await page.keyboard.press(key);
        if (key === 'Escape') await expect(title).toHaveText('Mahjong Solitaire');
        else await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#left')).toHaveText(tiles);
    });
}

test('a hint is still there, and paid for, after the menu and after a reload', async ({ page }) => {
    await start(page);
    await page.keyboard.press('h');
    const hinted = page.locator('.tile.hinted');
    await page.keyboard.press('Escape');
    await page.locator('#btn-start').click();
    await expect(hinted).toHaveCount(2);
    await page.reload();
    await page.locator('#btn-start').click();
    await expect(hinted).toHaveCount(2);
    await page.keyboard.press('h');
    expect(await page.evaluate(() => game.hints)).toBe(1);
});
