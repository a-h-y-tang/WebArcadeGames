const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'praiseecho-scores',
    name: 'praiseecho-name',
    save: 'praiseecho-save',
    muted: 'praiseecho-muted',
};

const LAST = 11; // the twelfth song, which has no end

/**
 * Opens the game, with `stored` already in localStorage. It is put there from the open page and
 * not by an init script, which on a reload of a file:// page can run before its storage is there.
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

/** Starts at a song (from 0) with a known melody, at the player's turn, without waiting for it to play. */
async function begin(page, song = 0, melody = [0]) {
    await page.evaluate(([s, m]) => { startGame(s, m); takeTurn(); }, [song, melody]);
}

/** Echoes melodies without a slip until the song is done. */
async function finishSong(page) {
    await page.evaluate(() => {
        while (game.phase === 'play') {
            takeTurn();
            strike(game.melody[game.at]);
        }
    });
}

/** Plays wrong notes until the last chance is gone. */
async function lose(page) {
    await page.evaluate(() => {
        while (game.phase === 'play') {
            takeTurn();
            strike((game.melody[game.at] + 1) % 4);
        }
    });
    await page.locator('#overlay').waitFor();
}

const five = [5000, 4000, 3000, 2000, 1000].map((score, i) => ({ name: `Player ${i + 1}`, score, longest: 9 }));
const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(game)));

module.exports = { GAME_URL, KEYS, LAST, open, begin, finishSong, lose, five, state };
