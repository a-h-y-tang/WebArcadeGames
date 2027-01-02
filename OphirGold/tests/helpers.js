const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after play stops by itself

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    // Not with addInitScript: on file:// pages, storage it has touched is sometimes
    // empty after a reload.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

/** Ends the game with this score, and waits until its card takes presses. */
async function finishWith(page, points) {
    await page.evaluate((n) => { startGame(); score = n; finish('over'); }, points);
    await page.waitForTimeout(SETTLE);
}

/* eslint-disable no-undef -- these two run inside the page */

/** Takes every piece of gold in the mine, for no points. */
function collectAllGold() {
    for (const row of grid) row.forEach((t, c) => { if (t === '$') row[c] = '.'; });
    goldLeft = 0;
    updateHud();
}

/**
 * Every cell, as 'c,r', that somebody at (c, r) can get to if no badger is about. With
 * `digging` they may also dig, one hole at a time, and drop into it.
 */
function reachable(c, r, digging) {
    const seen = new Set([`${c},${r}`]);
    const queue = [[c, r]];
    for (const [x, y] of queue) {
        const next = [];
        if (isBlocking(x, y)) { // in a hole just dug: down is the only way on
            if (!isBlocking(x, y + 1)) next.push([x, y + 1]);
        } else {
            next.push(...neighbors(x, y));
            if (digging) for (const d of [-1, 1]) if (canDig(x, y, d)) next.push([x + d, y + 1]);
        }
        for (const n of next) {
            if (!seen.has(String(n))) { seen.add(String(n)); queue.push(n); }
        }
    }
    return seen;
}

module.exports = { GAME_URL, SETTLE, open, finishWith, collectAllGold, reachable };
