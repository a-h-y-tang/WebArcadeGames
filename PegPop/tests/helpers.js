const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'pegpop-scores',
    reached: 'pegpop-reached',
    name: 'pegpop-name',
    save: 'pegpop-save',
    oldBest: 'pegpop-best',
};

const five = [9000, 8000, 7000, 6000, 5000].map((score, i) => ({ name: `Player ${i + 1}`, score, camp: i + 1 }));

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
async function begin(page, camp = 0) {
    await page.evaluate((c) => { autoRun = false; startRun(c); }, camp);
}

/** Puts a ball in flight just above the floor, where the basket is not, so that the next ticks lose it. */
async function dropBall(page) {
    await page.evaluate(() => {
        run.basket.x = 0;
        run.ball = { x: 400, y: H - 20, vx: 0, vy: 600, age: 1 };
        for (let i = 0; i < 20 && run.ball; i++) tick();
    });
}

/** Loses the run on its last ball. */
async function lose(page, score) {
    await page.evaluate((s) => { if (s !== undefined) run.score = s; run.balls = 0; }, score);
    await dropBall(page);
}

/** Clears the camp, with `balls` still in hand. */
async function clearCamp(page, balls = 0) {
    await page.evaluate((n) => { run.pegs = run.pegs.filter((p) => p.type !== 'brass'); run.balls = n; }, balls);
    await dropBall(page);
}

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, dropBall, lose, clearCamp, settle, stored };
