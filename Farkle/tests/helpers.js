// Shared by the desktop and phone tests of Handfuls of Purpose.
const { gameUrl } = require('../../shared/test-helpers/touch');

const URL = gameUrl('Farkle');

/** Results come at once and no press is ignored for being too soon. */
const quick = (page) => page.evaluate(() => { Object.assign(pace, { settle: 0, result: 0 }); });

/** Opens the game with this much in localStorage. */
async function open(page, saved = {}) {
    await page.goto(URL);
    if (Object.keys(saved).length) {
        await page.evaluate((s) => {
            for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
    await quick(page);
}

const begin = (page, field = 1) => page.evaluate((n) => newRun('fields', n), field);
const race = (page) => page.evaluate(() => newRun('race'));

/** The next throws, such as '123456', in order. A throw of the wrong size fails the test. */
const throwing = (page, ...throws) => page.evaluate((list) => {
    const queue = list.map((t) => [...t].map(Number));
    rollDice = (n) => {
        const dice = queue.shift();
        if (!dice || dice.length !== n) throw new Error(`asked for ${n} dice, had ${dice}`);
        return dice;
    };
}, throws);

/** Changes the run under way, as if it had been played to there. */
const setRun = (page, changes) => page.evaluate((c) => { Object.assign(run, c); render(); }, changes);

const getRun = (page) => page.evaluate(() => run);
const press = async (page, keys) => { for (const k of keys) await page.keyboard.press(k); };

module.exports = { URL, quick, open, begin, race, throwing, setRun, getRun, press };
