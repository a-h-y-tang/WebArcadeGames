const path = require('path');
const { pathToFileURL } = require('url');
const { expect } = require('@playwright/test');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'countthecost-scores',
    reached: 'countthecost-reached',
    name: 'countthecost-name',
    save: 'countthecost-save',
    oldBest: 'stacker-best',
};

const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `Player ${i + 1}`, score, storey: i + 1 }));

/** Opens the game, with `stored` put in localStorage before its scripts run (first load only). */
async function open(page, stored = {}) {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.addInitScript((entries) => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        for (const [key, value] of Object.entries(entries)) {
            localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
    }, stored);
    await page.goto(GAME_URL);
}

/** Starts a run with the clock stopped, so nothing slides unless a test says so. */
async function begin(page, stage = 0) {
    await page.evaluate((s) => { autoSlide = false; startRun(s); }, stage);
}

/** Lines the block up `off` units to the right of the tower, ready to drop. */
async function aim(page, off = 0) {
    await page.evaluate((d) => { run.active.x = run.tower.at(-1).x + d; }, off);
}

/** Loses every life through the real controls. */
async function lose(page) {
    for (let left = await page.evaluate(() => run.lives); left > 0; left--) {
        await page.evaluate(() => { run.tower.at(-1).x = 0; run.active.x = WIDTH - run.active.w; });
        await page.keyboard.press('Space');
    }
    await expect(page.locator('#overlay')).toBeVisible();
}

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, aim, lose, settle, stored };
