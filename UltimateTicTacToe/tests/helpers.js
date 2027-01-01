const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with no waiting before O's reply or the result. */
async function open(page) {
    await page.goto(GAME_URL);
    await page.evaluate(() => { pace.reply = pace.result = 0; });
}

/** Sets up a position one move from its end and plays the move. */
async function finishWith(page, winner) {
    await page.evaluate((how) => {
        if (how === 'x') {
            game.setUp({ marks: { 0: '111220000', 1: '111220000', 2: '110220000' }, active: 2 });
            choose(2, 2);
        } else if (how === 'o') {
            game.setUp({ marks: { 0: '222110000', 1: '222110000', 2: '220110000' }, active: 2, turn: O });
            game.aiMove();
        } else {
            game.setUp({
                marks: ['111000000', '222000000', '111000000', '222000000', '222000000', '111000000',
                    '111000000', '111000000', '121122210'],
                active: 8,
            });
            choose(8, 8);
        }
    }, winner);
}

module.exports = { GAME_URL, open, finishWith };
