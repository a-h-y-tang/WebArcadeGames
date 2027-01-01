const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'hardquestions-scores',
    name: 'hardquestions-name',
    save: 'hardquestions-save',
};

/** The classic game: four places, six stones, repeats allowed, ten guesses. */
const CLASSIC = 3;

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

/** Starts a game at a question (from 0) with a known row hidden. */
async function begin(page, code = [0, 1, 2, 3], question = CLASSIC) {
    await page.evaluate(([q, c]) => startGame(q, c), [question, code]);
}

/** Types a row on the keyboard and presses Enter. */
async function guess(page, row) {
    for (const stone of row) await page.keyboard.press(String(stone + 1));
    await page.keyboard.press('Enter');
}

/** Guesses wrongly, never the same row twice, until the question is missed. */
async function miss(page) {
    await page.evaluate(() => {
        const { stones, places } = QUESTIONS[game.question];
        for (let n = 0; game.phase === 'ask'; n++) {
            const row = Array.from({ length: places }, (_, i) => Math.floor(n / stones ** i) % stones);
            if (row.join() === game.code.join()) continue;
            row.forEach((s) => press(String(s + 1)));
            press('Enter');
        }
    });
}

/** Goes on from the panel that follows a question. */
async function goOn(page) {
    await page.locator('#btn-next').click();
}

const five = [5000, 4000, 3000, 2000, 1000].map((score, i) => ({ name: `Player ${i + 1}`, score, question: 1 }));
const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(game)));

module.exports = { GAME_URL, KEYS, CLASSIC, open, begin, guess, miss, goOn, five, state };
