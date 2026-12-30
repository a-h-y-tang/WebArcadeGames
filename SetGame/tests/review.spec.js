// Faults found in review, each with the steps that showed it.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, start, lay, piece, weaveUntil } = require('./helpers');

const finishWith = (page, points) => page.evaluate((p) => {
    startJourney(1);
    game.earned = p;
    endJourney();
}, points);
const names = (page) => page.evaluate(() => loadScores().map((s) => `${s.name} ${s.score}`));

test('ending a journey begun in another tab keeps its score, even after winning here', async ({ page, context }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    await start(page, 12);
    await weaveUntil(page);
    await page.click('#btn-home');
    const other = await context.newPage();
    await other.goto(GAME_URL);
    await start(other, 1);
    await weaveUntil(other, 2);
    await expect.poll(() => page.evaluate(() => game.cloth.length)).toBe(2);
    await page.click('#btn-end');
    await expect(page.locator('#overlay-title')).toHaveText('Journey’s end');
    expect(await page.evaluate(() => loadScores().length)).toBe(2);
    expect(errors).toEqual([]);
});

test('a new journey keeps the score of one that another tab had going', async ({ page, context }) => {
    await open(page);
    await finishWith(page, 5000);
    const other = await context.newPage();
    await other.goto(GAME_URL);
    await start(other, 1);
    await weaveUntil(other, 2);
    const points = await other.evaluate(() => score());
    await page.click('#btn-start');
    expect(await names(page)).toEqual(['Friend 5000', `Friend ${points}`]);
});

test('the keyboard focus shows on a hinted piece', async ({ page }) => {
    await open(page);
    await lay(page);
    await page.keyboard.press('h');
    const lit = piece(page, (await page.evaluate(() => game.target))[0]);
    const look = () => lit.evaluate((b) => { const c = getComputedStyle(b); return [c.outline, c.outlineOffset].join(); });
    await page.locator('#btn-menu').focus();
    const without = await look();
    await lit.focus();
    expect(await look()).not.toBe(without);
});

test('saving an empty name does not use the last player’s', async ({ page }) => {
    await open(page, { 'setgame-name': 'Bob' });
    await finishWith(page, 300);
    await page.fill('#name-input', '');
    await page.keyboard.press('Enter');
    expect(await names(page)).toEqual(['Friend 300']);
});

test('a name finds its score after another tab has added a better one', async ({ page }) => {
    await open(page);
    await finishWith(page, 300);
    await page.evaluate(() => addScore('Ruth', 900, 1));
    await page.fill('#name-input', 'Naomi');
    await page.keyboard.press('Enter');
    expect(await names(page)).toEqual(['Ruth 900', 'Naomi 300']);
    await expect(page.locator('#scores .mine')).toContainText('Naomi');
});

test('a hint says what the trio will pay, with what was asked for', async ({ page }) => {
    await open(page);
    await lay(page, { order: { feature: 'stitch', same: false } });
    await page.evaluate(() => { giveHint(); giveHint(); giveHint(); });
    const said = Number((await page.locator('#status').textContent()).match(/\d+/)[0]);
    await page.evaluate(() => [...game.target].forEach(pickPiece));
    expect(await page.evaluate(() => score())).toBe(said);
});
