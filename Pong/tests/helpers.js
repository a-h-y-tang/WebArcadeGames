// Shared by the Streets of the City specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    // Not with addInitScript: on file:// pages, storage it has touched is sometimes
    // empty after a reload, which these suites test.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

/** Starts a street with the ball already served, and a friend who stands still. */
const start = (page, n = 1) => page.evaluate((street) => {
    startGame(street);
    wait = 0;
    moveFriend = () => {};
}, n);

/** Wins the match in hand: one point, with no returns, worth 100, then the margin. */
const winMatch = (page, theirs = 0) => page.evaluate((lost) => {
    points = { yours: WIN_POINTS - 1, theirs: lost };
    returns = 0;
    endPoint('yours');
}, theirs);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, total) {
    await page.evaluate((n) => { score = n; endGame(false); }, total);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one match the way an ordinary person might: it sees the ball `lag` ms late,
 * judges where it will arrive the less well the quicker it comes, moves the bat no faster than the arrow
 * keys do, and now and then tries for a corner. Runs in the page.
 */
function playMatch({ n, seed, lag = 180, error = 0.065, corners = 0.4 }) {
    let s = seed * 7919 + 1;
    const chance = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    seedRng(seed);
    startGame(n);
    const STEP = 16;
    const seen = [];
    let miss = 0;
    let coming = false;
    let ms = 0;
    while (state === 'playing' && ms < 1800000) {
        ms += STEP;
        seen.push({ ...ball });
        if (seen.length > lag / STEP) seen.shift();
        const b = seen[0];
        if (b.vx < 0 && !coming) {
            miss = (chance() + chance() - 1) * 1.5 * error * Math.hypot(b.vx, b.vy);
            if (chance() < corners) miss += (chance() < 0.5 ? -1 : 1) * you.h * 0.28;
        }
        coming = b.vx < 0;
        let aim = HEIGHT / 2;
        if (coming) {
            // Where it will come to the bat, folded back at the walls.
            const span = HEIGHT - 2 * BALL_R;
            const raw = b.y + (b.vy / -b.vx) * Math.max(0, b.x - you.x) - BALL_R;
            const wrapped = ((raw % (2 * span)) + 2 * span) % (2 * span);
            aim = BALL_R + (wrapped > span ? 2 * span - wrapped : wrapped) + miss;
        }
        held.up = you.y - aim > 8;
        held.down = aim - you.y > 8;
        step(STEP);
    }
    held.up = held.down = false;
    return { won: state === 'cleared' || won, points, score, seconds: ms / 1000 };
}

module.exports = { GAME_URL, SETTLE, open, start, winMatch, finish, playMatch };
