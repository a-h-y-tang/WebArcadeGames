const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with no waiting before Yellow's reply or the result. */
async function open(page) {
    await page.goto(GAME_URL);
    await page.evaluate(() => { pace.reply = pace.result = 0; });
}

/** Sets up a position one move from its end, on the voyage under way, and plays the move. */
async function finishWith(page, winner) {
    await page.evaluate((how) => {
        if (how === 'red') {
            game.setUp({ rows: ['2220000', '1110000'], turn: RED });
            choose(3);
        } else if (how === 'yellow') {
            game.setUp({ rows: ['1110000', '2220000'], turn: YELLOW });
            game.computerMove();
        } else {
            game.setUp({
                rows: ['0121121', '2112111', '1211212', '2112212', '2221221', '1121122'], turn: RED,
            });
            choose(0);
        }
    }, winner);
}

module.exports = { GAME_URL, open, finishWith };
