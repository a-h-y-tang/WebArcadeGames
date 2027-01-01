// Shared by the Temple Vessels specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a game ends

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    // Not with addInitScript: that would write them again on every reload.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => setAutoStep(false));
}

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; lives = 1; killPlayer('guard'); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one storehouse and says how it went. It uses only what a player has: the
 * four ways to run and the two digs. It looks a little ahead by trying each move
 * out, and keeps the most promising. Runs in the page:
 * page.evaluate(playLevel, { n, seed, seconds }).
 */
function playLevel({ n, seed, seconds = 300 }) {
    let s = seed;
    const random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    startGame(n);
    lives = 99;
    const key = (c, r) => r * COLS + c;

    // Where the runner can go from a cell, digging included.
    const moves = (c, r) => {
        const out = [];
        const go = (dc, dr, how) => { if (isPassable(c + dc, r + dr)) out.push([c + dc, r + dr, how]); };
        const dug = rawTileAt(c, r) === TILE.BRICK;
        if (!dug && !isSupported(c, r)) { go(0, 1, 'fall'); return out; }
        go(0, 1, 'down');
        if (tileAt(c, r) === TILE.LADDER) go(0, -1, 'up');
        go(-1, 0, 'left');
        go(1, 0, 'right');
        if (!dug && !['LADDER', 'BAR'].some((t) => tileAt(c, r) === TILE[t])) {
            for (const d of [-1, 1]) {
                if (rawTileAt(c + d, r + 1) === TILE.BRICK && isPassable(c + d, r) && isPassable(c + d, r + 2)) {
                    out.push([c + d, r + 1, d < 0 ? 'digleft' : 'digright']);
                }
            }
        }
        return out;
    };

    const near = (c, r) => Math.min(...guards.filter((g) => !g.trapped && !(g.away > 0))
        .map((g) => Math.abs(g.c - c) + Math.abs(g.r - r)), 99);

    // The cheapest way to a vessel, or to the top, keeping clear of guards.
    const plan = () => {
        const start = key(player.c, player.r);
        const cost = new Map([[start, 0]]);
        const first = new Map();
        const open = [[0, player.c, player.r]];
        while (open.length) {
            let b = 0;
            for (let i = 1; i < open.length; i++) if (open[i][0] < open[b][0]) b = i;
            const [d, c, r] = open.splice(b, 1)[0];
            const k = key(c, r);
            if (d > cost.get(k)) continue;
            if (k !== start && (exitOpen ? r === 0 : rawTileAt(c, r) === TILE.GOLD)) return first.get(k);
            for (const [nc, nr, how] of moves(c, r)) {
                const nk = key(nc, nr);
                const g = near(nc, nr);
                const nd = d + (how.startsWith('dig') ? 12 : 1) + (g < 7 ? (7 - g) * 12 : 0) + random() * 2;
                if (cost.has(nk) && cost.get(nk) <= nd) continue;
                cost.set(nk, nd);
                first.set(nk, k === start ? how : first.get(k));
                open.push([nd, nc, nr]);
            }
        }
        return null;
    };

    const go = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1], fall: [0, 0] };
    let left = lives;
    let t = 0;
    let last = '';
    let into = null; // stepping into a hole just dug: [way, column]
    for (; t < seconds * 50 && state === 'running'; t++) {
        const here = `${player.c},${player.r},${exitOpen},${lives}`;
        if (here !== last || t % 20 === 0) {
            last = here;
            let how = null;
            if (holeAt(player.c, player.r)) how = 'down';
            else if (into && player.c !== into[1]) how = into[0];
            else {
                into = null;
                // A guard close by on the same floor: put a hole between.
                const foe = guards.find((g) => !g.trapped && !(g.away > 0) && g.r === player.r && Math.abs(g.c - player.c) < 5 && Math.abs(g.c - player.c) > 1);
                const side = foe && Math.sign(foe.c - player.c);
                if (foe && !holeAt(player.c + side, player.r + 1) && dig(side)) how = 'stay';
                else if (foe && holeAt(player.c + side, player.r + 1)) how = 'stay';
                else how = plan();
            }
            if (how && how.startsWith('dig')) {
                const d = how === 'digleft' ? -1 : 1;
                dig(d);
                into = [d < 0 ? 'left' : 'right', player.c + d];
                how = into[0];
            }
            setInput(...(go[how] || [0, 0]));
            if (waiting) waiting = false;
        }
        step(1 / 50);
        if (state === 'running') left = lives; // clearing a storehouse can add one
    }
    setInput(0, 0);
    return { cleared: state === 'cleared' || state === 'won', caught: 99 - left, seconds: Math.round(t / 50), score, left: goldRemaining };
}

module.exports = { GAME_URL, SETTLE, open, finish, playLevel };
