// Bugs found in review, here or in a sister game, each kept from coming back.
const { test, expect } = require('@playwright/test');
const { open, begin, setUp, position, drawn, click, waitForTurn, WINNING, URL } = require('./helpers');

test('the keyboard cursor does not carry over to the next field', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    await begin(page);
    await setUp(page, WINNING);
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => cursor)).toBe(0);
    await page.keyboard.press('Enter');
    await page.locator('#btn-start').click();
    await expect(page.locator('#field')).toHaveText('2/12');
    expect(await page.evaluate(() => cursor)).toBe(-1);
    expect(errors).toEqual([]);
});

test('undoing a restart made while Red was thinking keeps the line just drawn', async ({ page }) => {
    await open(page);
    await begin(page);
    await page.evaluate(() => { pace.reply = 60000; });
    await click(page, 4);
    await page.keyboard.press('r');
    expect(await drawn(page)).toBe(0);
    await page.evaluate(() => { pace.reply = 0; });
    await page.keyboard.press('u');
    expect((await position(page)).lines[4]).toBe(1);
    await waitForTurn(page);
    expect(await drawn(page)).toBe(2);
});

async function endWith(page, score) {
    await begin(page);
    await page.evaluate((s) => { journey.score = s; showMenu(); }, score);
    await page.locator('#btn-end').click();
}

test('one journey is listed once, even if a second tab signs it first', async ({ page, context }) => {
    await open(page);
    await endWith(page, 500);
    const other = await context.newPage();
    await other.goto(URL);
    await page.locator('#name-input').fill('Ruth');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([500]);
});

test('a name typed but not saved is remembered with its score', async ({ page }) => {
    await open(page, { name: 'Old' });
    await endWith(page, 250);
    await page.locator('#name-input').fill('Ruth');
    await page.locator('#btn-home').click();
    expect(await page.evaluate(() => [loadScores()[0].name, store.get(NAME_KEY)])).toEqual(['Ruth', 'Ruth']);
});
