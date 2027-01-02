const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = { scores: 'pool.scores', name: 'pool.name', reached: 'pool.reached', journey: 'pool.journey', duo: 'pool.duo' };

/**
 * Opens the game with `stored` already in localStorage. It is put there on a first visit,
 * because a script that touches the storage of a file before the page loads can find it empty.
 * The clock stands still, so a test moves time itself: see play() and settle().
 */
async function open(page, stored = {}) {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.clock.install({ time: 0 });
    await page.goto(GAME_URL);
    if (Object.keys(stored).length) {
        await page.evaluate((entries) => {
            for (const [key, value] of Object.entries(entries)) {
                localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
            }
        }, stored);
        await page.reload();
    }
    await page.clock.pauseAt(60_000);
}

/** Lets `seconds` of the game go by. */
const play = (page, seconds) => page.evaluate((s) => {
    for (let t = 0; t < s; t += 1 / 60) advance(1 / 60);
}, seconds);

/** Plays on until the balls are at rest and the shot has been judged. */
const settle = (page) => page.evaluate(() => {
    for (let i = 0; i < 3000 && game.state === 'rolling'; i++) advance(1 / 60);
});

/**
 * Lays out the table. `at` gives a place for each ball still on it: { 0: [x, y], ... };
 * the 8 is put out of the way if left out. Ready for side `turn` to play, after the break.
 */
const lay = (page, at, { groups = ['solid', 'stripe'], turn = 0, broken = true } = {}) => page.evaluate(([spots, g, t, b]) => {
    const where = { 8: [60, 380], ...spots };
    for (const ball of game.world.balls) {
        const spot = where[ball.id];
        Object.assign(ball, { potted: !spot, vx: 0, vy: 0 }, spot ? { x: spot[0], y: spot[1] } : {});
    }
    Object.assign(game.match, { groups: g, turn: t, broken: b });
    game.note = null;
    nextTurn();
}, [at, groups, turn, broken]);

/** A straight shot of ball `id` into the bottom right pocket, with the cue ball behind it. */
const potShot = async (page, id, { others = {}, ...match } = {}) => {
    await lay(page, { 0: [600, 240], [id]: [700, 340], ...others }, match);
    await page.evaluate(() => { shoot(Math.PI / 4, 0.55); });
    await settle(page);
};

const startDuo = (page) => page.locator('#btn-duo').click();
const begin = (page) => page.locator('#btn-start').click();

/** A point of the table in page pixels. */
const spot = (page, x, y) => page.evaluate(([a, b]) => {
    const box = canvas.getBoundingClientRect();
    const p = toView(a, b);
    return { x: box.left + p.x, y: box.top + p.y };
}, [x, y]);

const five = [900, 700, 500, 300, 100].map((score, i) => ({ name: `Player ${i + 1}`, score, room: 5 - i }));

module.exports = { GAME_URL, KEYS, open, play, settle, lay, potShot, startDuo, begin, spot, five };
