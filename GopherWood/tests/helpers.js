const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'gopherwood-scores',
    reached: 'gopherwood-reached',
    name: 'gopherwood-name',
    planks: 'lumberjack-best',
};

/**
 * Opens the game with `stored` in localStorage. It is put there from the page,
 * not by an init script: that runs again on every reload, and could undo what
 * the game has saved since.
 */
async function open(page, stored = {}) {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.goto(GAME_URL);
    if (!Object.keys(stored).length) return;
    await page.evaluate((entries) => {
        for (const [key, value] of Object.entries(entries)) {
            localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
    }, stored);
    await page.reload();
}

/** Starts at a stage (from 0) with the timer held full, so that a test is never a race. */
const begin = (page, stage = 0) => page.evaluate((s) => {
    startGame(s);
    game.grace = 1e6;
}, stage);

/** Presses the arrow for the clear side `n` times. */
async function chopSafely(page, n = 1) {
    for (let i = 0; i < n; i++) {
        await page.keyboard.press(await clearKey(page));
        await page.evaluate(() => { game.grace = 1e6; });
    }
}

const clearKey = (page) => page.evaluate(() => (game.trunk[1] === 'left' ? 'ArrowRight' : 'ArrowLeft'));
const blockedKey = (page) => page.evaluate(() => {
    game.trunk[1] = 'left';
    return 'ArrowLeft';
});

/** Cuts every plank the stage still needs, through the page's own chop. */
const clearStage = (page) => page.evaluate(() => {
    while (game.phase === 'chopping') act(game.trunk[1] === 'left' ? 'right' : 'left');
});

/** Waits until the card listens; it ignores input for a moment after it comes up. */
const settled = (page) => page.locator('#overlay:not(.quiet):not([hidden])').waitFor();

/** Chops into a branch and waits for the result. */
async function lose(page) {
    await page.keyboard.press(await blockedKey(page));
    await settled(page);
}

const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `Player ${i + 1}`, score, stage: 1 }));

module.exports = { GAME_URL, KEYS, open, begin, chopSafely, clearKey, blockedKey, clearStage, settled, lose, five };
