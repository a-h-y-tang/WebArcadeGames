const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = { scores: 'minigolf-scores', name: 'minigolf-name', round: 'minigolf-round' };

/**
 * Opens the game with `stored` put in localStorage before its scripts run (first load only).
 * The clock stands still, so a test moves time itself with page.clock.runFor().
 */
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
    await page.clock.install({ time: 0 });
    await page.goto(GAME_URL);
    await page.clock.pauseAt(60_000);
}

/** Plays on from the last hole of a round with `card` strokes on the first eleven, ready to tap in. */
async function lastPutt(page, card = Array(11).fill(3), strokes = 2) {
    await page.evaluate(([done, n]) => {
        startRound();
        Object.assign(game, { hole: 11, card: done, strokes: n });
        placeBall(HOLES[11].cup.x + 15, HOLES[11].cup.y);
        render();
    }, [card, strokes]);
}

/** Leaves the ball 15 from the cup, on its right, and putts it in. Takes one stroke. */
async function tapIn(page) {
    await page.evaluate(() => {
        const { cup } = HOLES[game.hole];
        placeBall(cup.x + 15, cup.y);
        putt(Math.PI, 0.2);
    });
    await page.clock.runFor(3000);
}

/** A point of the course (500 by 500) in page pixels. */
async function spot(page, x, y) {
    const box = await page.locator('#canvas').boundingBox();
    return { x: box.x + (x * box.width) / 500, y: box.y + (y * box.height) / 500 };
}

const five = [30, 32, 34, 36, 38].map((strokes, i) => ({ name: `Player ${i + 1}`, strokes }));

module.exports = { GAME_URL, KEYS, open, lastPutt, tapIn, spot, five };
