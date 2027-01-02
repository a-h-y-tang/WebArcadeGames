const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'arkbuilder-scores',
    reached: 'arkbuilder-reached',
    name: 'arkbuilder-name',
    save: 'arkbuilder-save',
};

function watchErrors(page) {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
}

/**
 * Opens the game with `stored` put in localStorage before its scripts run (first load only).
 * The clock stands still, so a test moves time itself with page.clock.runFor().
 */
async function open(page, stored = {}) {
    watchErrors(page);
    await page.addInitScript((entries) => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        for (const [key, value] of Object.entries(entries)) {
            localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
    }, stored);
    await page.clock.install({ time: 0 });
    await page.goto(GAME_URL);
    await page.clock.pauseAt(60_000);
}

/** Starts a stage (from 0) through the page: the yard is on show and time counts. */
const begin = (page, stage = 0) => page.evaluate((n) => startGame(n), stage);

/** Holds the timber `offset` from the top of the stack, past the moment in which a stray tap is forgiven. */
const hang = (page, offset = 0) => page.evaluate((by) => {
    game.timber.t = 1000;
    game.timber.x = topOf(game.tower).x + by;
}, offset);

/** Lays `count` timbers by the rules, each `offset` from the one below. */
const lay = (page, count, offset = 0) => page.evaluate(([n, by]) => {
    for (let i = 0; i < n; i++) {
        game.timber.x = topOf(game.tower).x + by;
        drop();
    }
}, [count, offset]);

/** Lays `count` timbers in the first stage and misses with the next, up to the card. */
async function lose(page, count = 4) {
    await begin(page);
    await lay(page, count);
    await hang(page, 200);
    await page.keyboard.press(' ');
    await page.clock.runFor(3000);
}

const five = [90, 80, 70, 60, 50].map((score, i) => ({ name: `Player ${i + 1}`, score, stage: 1 }));

module.exports = { GAME_URL, KEYS, watchErrors, open, begin, hang, lay, lose, five };
