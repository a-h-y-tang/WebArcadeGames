const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'peg-blast-scores',
    reached: 'peg-blast-reached',
    name: 'peg-blast-name',
    save: 'peg-blast-save',
    sound: 'peg-blast-sound',
    oldBest: 'peg-blast-best',
};

const five = [90000, 80000, 70000, 60000, 50000].map((score, i) => ({ name: `Player ${i + 1}`, score, call: i + 1 }));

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

/** Starts a run at a call (from 0) with the clock stopped, so nothing moves unless a test says so. */
async function begin(page, call = 0) {
    await page.evaluate((c) => { autoRun = false; startRun(c); }, call);
}

/** Puts a ball in flight just above the floor, where the bucket is not, so that the next ticks lose it. */
async function dropBall(page) {
    await page.evaluate(() => {
        run.bucket.x = BUCKET.w / 2;
        run.ball = { x: 500, y: H - 5, vx: 0, vy: 600, age: 1, rest: { x: 500, y: H - 5, age: 1 } };
        for (let i = 0; i < 40 && run.ball; i++) tick();
    });
}

/** Loses the run on its last ball. */
async function lose(page, score) {
    await page.evaluate((s) => { if (s !== undefined) run.score = s; run.balls = 0; }, score);
    await dropBall(page);
}

/** Answers the call, with `balls` still in hand. */
async function clearCall(page, balls = 0) {
    await page.evaluate((n) => { run.pegs = run.pegs.filter((p) => p.type !== 'gold'); run.balls = n; }, balls);
    await dropBall(page);
}

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, dropBall, lose, clearCall, settle, stored };
