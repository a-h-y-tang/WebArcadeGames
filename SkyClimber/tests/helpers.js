// Shared by the Clefts of the Rock specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a climb ends

const KEYS = { scores: 'clefts-scores', best: 'clefts-best', reached: 'clefts-reached', name: 'clefts-name', oldBest: 'skyclimber-best' };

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

/** Starts a mountain on which nothing falls or comes loose unless the test says so. */
const start = (page, n = 1) => page.evaluate((m) => {
    startGame(m);
    stonesFall = false;
    cleftsLoosen = false;
}, n);

const advance = (page, steps) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, steps);

/** Puts both hands on a row. The height counts as already climbed, and pays nothing. */
const placeHands = (page, row, leftCol = 3) => page.evaluate(([r, c]) => {
    Object.assign(leftHand, { col: c, row: r });
    Object.assign(rightHand, { col: c + 1, row: r });
    maxHeight = Math.max(maxHeight, r);
}, [row, leftCol]);

const hands = (page) => page.evaluate(() => ({ left: { ...leftHand }, right: { ...rightHand } }));

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Climbs one mountain the way a fair player might, and says how it went. Runs in the
 * page: page.evaluate(climbMountain, { n, seedFrom }). It makes one press every `every`
 * seconds and sees danger only `slow` seconds late. `idle` never lets go, and is
 * watched only until it has slipped three times.
 */
function climbMountain({ n, seedFrom = 1, every = 0.2, slow = 0.25, idle = false }) {
    startGame(n);
    setSeed(seedFrom);
    lives = 99;
    const dt = 1 / 60;
    const seen = [];
    const key = (l, r) => `${l.col},${l.row},${r.col},${r.row}`;
    const MOVES = [['left', 0, 1], ['right', 0, 1], ['left', 1, 0], ['left', -1, 0], ['right', 1, 0], ['right', -1, 0], ['left', 0, -1], ['right', 0, -1]];

    /** The first press of the shortest way to a pair of holds that `good` accepts. */
    function firstPress(good, shut) {
        const from = { l: { ...leftHand }, r: { ...rightHand }, first: null };
        const queue = [from];
        const been = new Set([key(from.l, from.r)]);
        for (let at = 0; at < queue.length && at < 3000; at++) {
            const { l, r, first } = queue[at];
            if (first && good(l, r)) return first;
            for (const move of MOVES) {
                const [which, dx, dy] = move;
                const next = { l: { ...l }, r: { ...r } };
                const hand = which === 'left' ? next.l : next.r;
                hand.col += dx;
                hand.row += dy;
                if (blockOf(next.l, next.r, hand) || shut(hand)) continue;
                const k = key(next.l, next.r);
                if (been.has(k)) continue;
                been.add(k);
                queue.push({ ...next, first: first || move });
            }
        }
        return null;
    }

    let wait = 0;
    let time = 0;
    for (; state === 'running' && time < 300 && !(idle && lives < 97); time += dt) {
        seen.push({
            stones: stones.map((s) => ({ ...s })),
            loose: wall.flatMap((cells, row) => cells.flatMap((c, col) => (c.state === 'closing' || c.state === 'closed' ? [`${col},${row}`] : []))),
        });
        const now = seen.length > slow / dt ? seen.shift() : { stones: [], loose: [] };
        wait -= dt;
        if (!idle && wait <= 0) {
            const shut = (h) => now.loose.includes(`${h.col},${h.row}`);
            const fall = stoneSpeed();
            const coming = (h) => now.stones.some((s) => {
                const gap = s.row - fall * slow - h.row; // where it must be by now
                return s.col === h.col && gap > -0.8 && gap < fall * 1.0;
            });
            const safe = (l, r) => !coming(l) && !coming(r) && !shut(l) && !shut(r);
            let press = null;
            if (!safe(leftHand, rightHand)) press = firstPress(safe, shut);
            else {
                const goal = Math.min(roofRow, handRow() + 4);
                press = firstPress((l, r) => Math.min(l.row, r.row) >= goal, shut);
                // Do not reach into the way of a stone: wait for it to go by.
                if (press) {
                    const hand = { ...(press[0] === 'left' ? leftHand : rightHand) };
                    hand.col += press[1];
                    hand.row += press[2];
                    if (coming(hand)) press = null;
                }
            }
            if (press && moveHand(...press)) wait = every;
        }
        step(dt);
    }
    return { top: state === 'cleared' || won, lost: 99 - lives, seconds: Math.round(time), score };
}

module.exports = { GAME_URL, SETTLE, KEYS, open, start, advance, placeHands, hands, finish, climbMountain };
