// Shared by the Tents of Abraham specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with these things already saved. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (!Object.keys(saved).length) return;
    await page.evaluate((items) => {
        for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, saved);
    await page.reload();
}

/** Starts a journey at a camp, always with its first deal. */
const start = (page, n = 1) => page.evaluate((level) => {
    startJourney(level);
    openCamp(level, 0);
    saveJourney();
    refresh();
}, n);

const ONE_TENT = ['.#.', '#.#'];

/**
 * Pitches a camp of known cards: ranks in reading order, the rank face up beside
 * the pack, then the pack in the order it will be turned. All are spades, which the
 * rules ignore.
 */
const lay = (page, ranks, up, pack = [], shape = ONE_TENT) => page.evaluate(([cards, top, p, s]) => {
    if (state !== 'playing') startJourney(1);
    openCamp(1, 0);
    table = layOut(s, 0, 1);
    table.spots.forEach((spot, i) => { spot.id = cards[i] - 1; });
    table.first = top - 1;
    table.pack = p.map((rank) => rank - 1);
    at = opening(table);
    refresh();
}, [ranks, up, pack, shape]);

/** Plays the camp in hand to its end, leaving out the last `leave` moves. */
const clear = (page, leave = 0) => page.evaluate((n) => {
    const way = findWay(table, at);
    for (const move of n ? way.slice(0, -n) : way) makeMove(move);
}, leave);

/** The button of a card on the tents, in reading order. */
const card = (page, i) => page.locator('#board .card:not(#stock):not(#waste)').nth(i);

module.exports = { GAME_URL, open, start, lay, clear, card };
