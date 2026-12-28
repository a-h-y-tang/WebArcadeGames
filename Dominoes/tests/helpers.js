const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game with the friend held still, and collects page errors. */
async function open(page, { storage } = {}) {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(GAME_URL);
    if (storage) {
        // Not with addInitScript: on file:// pages, touching storage that early
        // sometimes makes Chromium lose what was saved when the page is reloaded.
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) {
                localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
            }
        }, storage);
        await page.reload();
    }
    await holdFriend(page);
    return errors;
}

const holdFriend = (page) => page.evaluate(() => { friendWaits = true; });

/** Begins a journey and drops it into an exact position. */
const setUp = (page, position, road = 1) => page.evaluate(([p, n]) => {
    beginJourney(n);
    closePanel();
    Object.assign(match, {
        points: [0, 0], hands: [[], []], pile: [], road: [], first: 0, turn: 0, passes: 0, lacks: [[], []], result: null, winner: null,
    }, p);
    render();
}, [position, road]);

const bone = (page, a, b) => page.locator(`#hand button[data-bone="${a}-${b}"]`);

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, open, holdFriend, setUp, bone, stored };
