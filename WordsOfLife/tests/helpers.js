// Shared by the Words of Life specs.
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

/** Starts a verse. Nothing falls until the test calls step(). */
const start = (page, n = 1, speed = 'steady') => page.evaluate(([v, p]) => { pace = p; startGame(v); }, [n, speed]);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/** Catches every word of the verse in hand. Runs in the page. */
function catchVerse() {
    for (let i = 0; i < 5000 && state === 'running'; i++) {
        step(100);
        while (state === 'running' && words.length) typeKey((activeWord || words[0]).text[(activeWord || words[0]).typed]);
    }
}

/**
 * Plays one verse as somebody would who types `cps` letters a second, takes
 * `think` seconds to find each word, and hits a wrong key now and then. Runs in
 * the page: page.evaluate(typeVerse, { n, pace, cps, seed }).
 */
function typeVerse({ n, pace: chosen, cps, think = 0.4, seed = 1 }) {
    let s = seed * 7919;
    random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    pace = chosen;
    startGame(n);
    lives = 99;
    let left = lives;
    let wait = 0;
    let t = 0;
    for (; t < 60 * 600 && state === 'running'; t++) {
        step(1000 / 60);
        if (state !== 'running') break;
        left = lives;
        if (!words.length) { wait = Math.max(wait, think); continue; }
        wait -= 1 / 60;
        if (wait > 0) continue;
        // The lowest word is the first in the list: all fall at one speed.
        const word = activeWord || words[0];
        typeKey(random() < 0.04 ? 'q' : word.text[word.typed]);
        wait += 1 / cps + (activeWord ? 0 : think);
        if (state === 'running') left = lives;
    }
    return { cleared: state === 'cleared' || won, dropped: 99 - left, seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, finish, catchVerse, typeVerse };
