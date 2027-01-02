const path = require('path');
const { pathToFileURL } = require('url');
const { expect } = require('@playwright/test');
const rules = require('./solver');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SAVE = 'tangStudios_neonDash_v37';
const SCORES = 'leaped-over-a-wall-scores';

/** Opens the game with these things saved. Fails the test if the page throws. */
async function open(page, saved = {}) {
    page.on('pageerror', (e) => { throw e; });
    await page.goto(GAME_URL);
    if (!Object.keys(saved).length) return;
    await page.evaluate((items) => {
        for (const [key, value] of Object.entries(items)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    }, saved);
    await page.reload();
}

/** Opens a level, by its number from 1, and leaves it waiting for the first press. */
const openLevel = (page, number = 1) => page.evaluate((n) => openLevelAt(n - 1), number);

/** The choices that clear a level, worked out by the solver. */
function wayThrough(number, options) {
    const level = rules.LEVELS[number - 1];
    const course = rules.buildCourse(level);
    return rules.solve(course, rules.startRun(level, course), options);
}

/** Plays choices in the page, without waiting for the clock. Starts the run if it has not begun. */
const play = (page, way) => page.evaluate(([choices, ticks]) => {
    for (const holding of choices) {
        if (state.status !== 'ready' && state.status !== 'running') break;
        if (state.status === 'ready') { state.status = 'running'; layPrompt(); }
        if (holding && !state.holding) pressDown();
        if (!holding && state.holding) letGo();
        for (let i = 0; i < ticks; i++) tickGame();
    }
    letGo();
}, [way, rules.TICKS_PER_CHOICE]);

/** Lets game time pass at once. */
const pass = (page, seconds) => page.evaluate((s) => { for (let i = 0; i < s * 120; i++) tickGame(); }, seconds);

/** Clears a level as a player would, and waits for the result. */
async function clearLevel(page, number = 1, options) {
    await openLevel(page, number);
    await play(page, wayThrough(number, options));
    await pass(page, 6);
    await expect(page.locator('#clear-overlay')).toBeVisible();
}

/** Starts the run and lets it hit the first thing it meets. */
async function fall(page) {
    await page.evaluate(() => {
        if (state.status === 'ready') { state.status = 'running'; layPrompt(); }
        for (let i = 0; i < 6000 && state.status === 'running'; i++) tickGame();
    });
    expect(await page.evaluate(() => state.status)).toBe('hurt');
}

module.exports = { ...rules, GAME_URL, SAVE, SCORES, open, openLevel, wayThrough, play, pass, clearLevel, fall };
