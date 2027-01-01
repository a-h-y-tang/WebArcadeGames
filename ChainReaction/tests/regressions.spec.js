// Bugs found in review, each kept from coming back.
const { test, expect } = require('@playwright/test');
const { open, begin, setUp, position, planted, click, waitForTurn, WINNING, URL } = require('./helpers');

test('the keyboard cursor does not carry over to the next field', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    await begin(page, 2); // 36 plots, and field 3 has 32
    await setUp(page, WINNING);
    await page.keyboard.press('ArrowRight');
    for (let n = 0; n < 5; n++) await page.keyboard.press('ArrowDown');
    for (let n = 0; n < 5; n++) await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => cursor)).toBe(35);
    await page.evaluate(() => choose(0));
    await page.locator('#btn-start').click();
    await expect(page.locator('#field')).toHaveText('3/12');
    expect(await page.evaluate(() => cursor)).toBe(-1);
    expect(errors).toEqual([]);
});

test('closing the menu during bursts does not let Blue cut them short', async ({ page }) => {
    await open(page);
    await begin(page);
    await setUp(page, { 0: 1, 1: 2, 2: 2, 24: -1 });
    await page.evaluate(() => { pace.wave = 300; });
    await click(page, 0);
    await page.keyboard.press('m');
    await page.keyboard.press('m');
    const before = await planted(page);
    await page.waitForTimeout(150);
    expect(await planted(page)).toBe(before);
    await expect.poll(() => planted(page)).toBe(before + 1);
});

test('undoing a restart made while Blue was thinking keeps the turn just played', async ({ page }) => {
    await open(page);
    await begin(page);
    await page.evaluate(() => { pace.reply = 60000; });
    await click(page, 12);
    await page.keyboard.press('r');
    expect(await planted(page)).toBe(0);
    await page.evaluate(() => { pace.reply = 0; });
    await page.keyboard.press('u');
    expect((await position(page))[12]).toBe(1);
    await waitForTurn(page);
    expect(await planted(page)).toBe(2);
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
