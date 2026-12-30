const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'biblewords-scores',
    reached: 'biblewords-reached',
    name: 'biblewords-name',
    save: 'biblewords-save',
    streak: 'wordguess-streak',
    longest: 'wordguess-best',
};

/** Opens the game, with `stored` put in localStorage before its scripts run (first load only). */
async function open(page, stored = {}, reducedMotion = 'reduce') {
    await page.emulateMedia({ reducedMotion }); // tiles that turn cost a second a guess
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

/** Starts a game at a scroll (from 0) with three known words. */
async function begin(page, words = ['light', 'earth', 'night'], scroll = 0) {
    await page.evaluate(([s, w]) => startGame(s, w), [scroll, words]);
}

/** Types a word on the keyboard and presses Enter. */
async function guess(page, word) {
    await page.keyboard.type(word);
    await page.keyboard.press('Enter');
}

/** Six wrong guesses. */
async function miss(page) {
    for (let i = 0; i < 6; i++) await guess(page, 'moldy');
}

/** Waits for the panel that follows a word, and goes on. */
async function goOn(page) {
    await page.locator('#btn-next').waitFor();
    await page.keyboard.press('Enter');
}


const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `Player ${i + 1}`, score, scroll: 1 }));

module.exports = { GAME_URL, KEYS, open, begin, guess, miss, goOn, five };
