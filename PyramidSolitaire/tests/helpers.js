// Shared by the Unto the Hills specs.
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

/** Starts a journey at a hill, always with its first deal. */
const start = (page, n = 1) => page.evaluate((level) => {
    startJourney(level);
    openHill(level, 0);
    saveJourney();
    refresh();
}, n);

/**
 * Puts a hill of known cards on the board: ranks from the top down, then the pack
 * in the order it will be turned. One suit is used for all, which the rules ignore.
 */
const lay = (page, hill, pack = [], turns = 3) => page.evaluate(([h, p, t]) => {
    if (state !== 'playing') startJourney(1);
    const rows = [];
    for (let left = h.length; left > 0; left -= rows.length) rows.push('#'.repeat(rows.length + 1));
    openHill(1, 0);
    table = layOut(rows, t, 1);
    table.spots.forEach((spot, i) => { spot.id = h[i] - 1; });
    table.pack = p.map((rank) => rank - 1);
    at = opening(table);
    refresh();
}, [hill, pack, turns]);

/** Plays the hill in hand to the top, leaving out the last `leave` moves. */
const climb = (page, leave = 0) => page.evaluate((n) => {
    const way = findWay(table, at);
    for (const move of n ? way.slice(0, -n) : way) makeMove(move);
}, leave);

/** The button of a card on the hill, counted from the top. */
const card = (page, i) => page.locator('#board .card:not(#stock):not(#waste)').nth(i);

module.exports = { GAME_URL, open, start, lay, climb, card };
