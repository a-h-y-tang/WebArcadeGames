const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens one board, numbered from 1, for practice. */
const playBoard = (page, number) => page.evaluate((n) => startPractice(n - 1), number);

/** Lays the deck out in order: cards 0 and 1 are a pair, 2 and 3 the next... */
const setDeck = (page) => page.evaluate(() => {
    const kinds = [...new Set(board.deck)];
    board.deck = kinds.flatMap((id) => [id, id]);
    render();
});

/** Clears the board in hand, after `slips` avoidable misses. */
async function clearBoard(page, slips = 0) {
    await setDeck(page);
    await page.evaluate((n) => {
        if (n) { flipAt(0); flipAt(2); settleMiss(); }          // both seen, no slip yet
        for (let k = 0; k < n; k++) { flipAt(0); flipAt(2); settleMiss(); }
        for (let i = 0; i < board.deck.length; i++) flipAt(i);
    }, slips);
}

module.exports = { GAME_URL, playBoard, setDeck, clearBoard };
