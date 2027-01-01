// Shared by the Stained Glass Hop specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a game ends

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

/** Starts a window with nothing about, and nothing coming. */
const start = (page, n = 1) => page.evaluate((w) => {
    startGame(w);
    grace = 0;
    for (const kind of Object.keys(timers)) timers[kind] = 1e9;
}, n);

const advance = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s * 60); i++) step(1 / 60);
}, seconds);

/** Presses a key and lets the hop, or the fall, finish. */
async function hop(page, key, seconds = 0.25) {
    await page.keyboard.press(key);
    await advance(page, seconds);
}

const at = (page) => page.evaluate(() => [hopper.r, hopper.c]);

/** Ends the game in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

/**
 * Plays one window the way a careful person might, and says how it went. Runs in
 * the page: page.evaluate(playWindow, { n, seed }).
 */
function playWindow({ n, seed, seconds = 400 }) {
    let s = seed;
    random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    startGame(n);
    lives = 99;
    const w = WINDOWS[n - 1];
    const THINK = 0.25; // between landing and the next press
    const id = (p) => p.r * 10 + p.c;
    const DIRS = Object.keys(HOPS);
    const around = (p) => DIRS.map((dir) => ({ dir, ...neighbour(p.r, p.c, dir) })).filter((q) => hasPane(q.r, q.c));

    // Panes where something harmful is, or soon will be.
    const danger = () => {
        const bad = new Set();
        for (const m of movers) {
            if (m.gone || m.kind === 'draught') continue;
            bad.add(id(m));
            if (m.air <= 0 && m.wait < 0.45) {
                for (const q of around(m)) if (m.kind === 'cat' || q.r > m.r) bad.add(id(q));
            }
        }
        return bad;
    };
    // The first hop of the cheapest way to a pane that `wanted` accepts.
    const route = (wanted, bad) => {
        const cost = new Map([[id(hopper), 0]]);
        const queue = [{ r: hopper.r, c: hopper.c, d: 0, first: null }];
        while (queue.length) {
            queue.sort((a, b) => a.d - b.d);
            const p = queue.shift();
            if (p.first && wanted(p)) return p;
            for (const q of around(p)) {
                const d = p.d + 1 + (bad.has(id(q)) ? 20 : 0);
                if (d < (cost.get(id(q)) ?? Infinity)) {
                    cost.set(id(q), d);
                    queue.push({ r: q.r, c: q.c, d, first: p.first || q.dir });
                }
            }
        }
        return null;
    };
    // For windows that fade: walk the tree of panes, going back once more to any
    // pane left dark. This lights any window, from any state.
    const tour = () => {
        const lit = new Map();
        panes.forEach((row, r) => row.forEach((p, c) => { if (p) lit.set(r * 10 + c, p.lit > 0); }));
        const parent = new Map([[id(hopper), null]]);
        const kids = new Map();
        const order = [{ r: hopper.r, c: hopper.c }];
        for (const p of order) {
            kids.set(id(p), []);
            for (const q of around(p)) {
                if (parent.has(id(q))) continue;
                parent.set(id(q), p);
                kids.get(id(p)).push(q);
                order.push(q);
            }
        }
        const dark = (p) => !lit.get(id(p)) || kids.get(id(p)).some(dark);
        const moves = [];
        const go = (from, to) => {
            moves.push(DIRS.find((d) => { const q = neighbour(from.r, from.c, d); return q.r === to.r && q.c === to.c; }));
            lit.set(id(to), !lit.get(id(to)));
        };
        const visit = (p) => {
            for (const q of kids.get(id(p))) {
                if (!dark(q)) continue;
                go(p, q);
                visit(q);
                go(q, p);
                if (!lit.get(id(q))) { go(p, q); go(q, p); }
            }
        };
        visit(hopper);
        const [q] = kids.get(id(hopper));
        if (!lit.get(id(hopper))) { go(hopper, q); go(q, hopper); go(hopper, q); }
        return moves;
    };

    let still = 0;
    let left = lives;
    let plan = [];
    let t = 0;
    for (; t < seconds * 60 && state === 'playing'; t++) {
        still = hopper.mode === 'stand' ? still + 1 / 60 : 0;
        if (hopper.mode !== 'stand') { if (hopper.mode !== 'hop') plan = []; }
        else if (still >= THINK) {
            const bad = danger();
            const cat = movers.find((m) => m.kind === 'cat' && !m.gone);
            const nearCat = cat && Math.abs(cat.r - hopper.r) + Math.abs(cat.c - hopper.c) <= 3;
            const toDove = (p) => DIRS.find((d) => doveAt(neighbour(p.r, p.c, d)));
            let dir = null;
            if (nearCat && doves.length) {
                dir = toDove(hopper) || (route(toDove, bad) || {}).first;
                plan = [];
            } else if (w.fades) {
                if (!plan.length) plan = tour();
                dir = plan[0];
            } else {
                dir = (route((p) => panes[p.r][p.c].lit < w.coats, bad) || {}).first;
            }
            const safe = (d) => {
                const q = neighbour(hopper.r, hopper.c, d);
                return doveAt(q) || (hasPane(q.r, q.c) && !bad.has(id(q)));
            };
            if (dir && safe(dir)) {
                press(dir);
                if (plan[0] === dir) plan.shift(); else plan = [];
            } else if (bad.has(id(hopper))) {
                const out = around(hopper).filter((q) => !bad.has(id(q)));
                const far = (q) => (cat ? Math.abs(cat.r - q.r) + Math.abs(cat.c - q.c) : 0);
                out.sort((a, b) => far(b) - far(a));
                if (out.length) { press(out[0].dir); plan = []; }
            }
        }
        step(1 / 60);
        if (state === 'playing') left = lives; // clearing a window can change it
    }
    return { cleared: state === 'cleared' || won, lost: 99 - left, seconds: Math.round(t / 60), score };
}

module.exports = { GAME_URL, SETTLE, open, start, advance, hop, at, finish, playWindow };
