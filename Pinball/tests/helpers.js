const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'pinball-scores',
    reached: 'pinball-reached',
    name: 'pinball-name',
    save: 'pinball-save',
    mute: 'pinball-mute',
};

const five = [9000, 8000, 7000, 6000, 5000].map((score, i) => ({ name: `Player ${i + 1}`, score, table: i + 1 }));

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

/** Starts a run with the clock stopped, so nothing moves unless a test says so. */
async function begin(page, table = 0) {
    await page.evaluate((t) => { autoRun = false; startRun(t); }, table);
}

/** Loses the ball in play, with no time left on its saver. */
async function dropBall(page) {
    await page.evaluate(() => {
        run.ball = { x: 179, y: 611, vx: 0, vy: 600, held: false, out: true };
        run.saver = 0;
        tick();
    });
}

/** Loses the run on its last ball. */
async function lose(page, score) {
    await page.evaluate((s) => { if (s !== undefined) run.score = s; run.balls = 1; }, score);
    await dropBall(page);
}

/** Lights the last lamp of the table. */
async function clearTable(page) {
    await page.evaluate(() => {
        run.lit.fill(true);
        run.lit[0] = false;
        const [x, y] = TABLES[run.table].lamps[0];
        run.ball = { x, y, vx: 0, vy: 0, held: false, out: true };
        tick();
    });
}

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, dropBall, lose, clearTable, settle, stored };
