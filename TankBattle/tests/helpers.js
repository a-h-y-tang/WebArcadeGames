// Shared by the Boar out of the Wood specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'boaroutofthewood-scores',
    reached: 'boaroutofthewood-reached',
    name: 'boaroutofthewood-name',
    save: 'boaroutofthewood-save',
};

const five = [9000, 8000, 7000, 6000, 5000].map((score, i) => ({ name: `Player ${i + 1}`, score, field: i + 1 }));

/** Opens the game, as it is when the browser already holds `stored`, with the clock in the test's hands. */
async function open(page, stored = {}) {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.goto(GAME_URL);
    if (Object.keys(stored).length) {
        await page.evaluate((entries) => {
            for (const [key, value] of Object.entries(entries)) {
                localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
            }
        }, stored);
        await page.reload();
    }
    await page.evaluate(installHelpers);
}

/** Functions the tests use inside the page. */
function installHelpers() {
    autoRun = false;
    window.STILL = { dir: null, fire: false };

    /** A quiet run on open ground: no boars to come, no hedge or stone but what is given as [col, row, tile]. */
    window.bare = (tiles = [], boars = []) => {
        const r = newRun(0);
        r.grid = r.grid.map((row) => row.map(() => OPEN));
        for (const [cx, cy, tile] of tiles) r.grid[cy][cx] = tile;
        r.keeper.shield = 0;
        r.toCome = 0;
        r.left = Math.max(1, boars.length);
        r.boars = boars.map(([cx, cy, dir = 'down']) => quietBoar(cx, cy, dir));
        return r;
    };

    /** A boar that stands where it is put and tosses nothing. */
    window.quietBoar = (cx, cy, dir = 'down') => ({
        x: middle(cx), y: middle(cy), dir, way: null, think: 1e9, toss: 1e9, stuck: 0,
    });

    /** Steps for so many seconds, or until the field ends, and gathers what happened. */
    window.runFor = (r, seconds, input = STILL) => {
        const all = { hit: 0, broke: [], hurt: 0, end: null };
        for (let i = 0; i < Math.round(seconds / DT) && !all.end; i++) {
            const now = step(r, input);
            all.hit += now.hit.length;
            all.broke.push(...now.broke);
            all.hurt += now.hurt ? 1 : 0;
            all.end = now.end;
        }
        return all;
    };

    /** The cells that can be walked to from a cell without breaking anything, as 'col,row'. */
    window.reach = (grid, from) => {
        const seen = new Set([from.join()]);
        const queue = [from];
        for (const [cx, cy] of queue) {
            for (const [dx, dy] of Object.values(WAYS)) {
                const next = [cx + dx, cy + dy];
                if (seen.has(next.join()) || tileAt(grid, ...next) !== OPEN || next.join() === VINE.join()) continue;
                seen.add(next.join());
                queue.push(next);
            }
        }
        return seen;
    };

    /**
     * Plays a field as an ordinary person might: it looks up only every `look`
     * seconds, steps out of the way of a clod it notices, and otherwise walks to
     * where it has a clear line to the boar nearest the vine. Plays until the
     * field ends.
     */
    window.playField = (field, seed, { look = 0.22, miss = 0.25 } = {}) => {
        const r = newRun(field, 0, START_LIVES, seed);
        let n = seed * 7919 + 1;
        const chance = () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
        let input = STILL;
        let wait = 0;
        for (let seconds = 0; seconds < 600; seconds += DT) {
            wait -= DT;
            if (wait <= 0) {
                wait = look * (0.7 + chance() * 0.6);
                input = decide(r, chance, miss);
            }
            const now = step(r, input);
            if (now.end) return { end: now.end, seconds: Math.round(seconds), lives: r.lives, score: r.score, hedge: countHedge(r.grid) };
        }
        return { end: 'too long', seconds: 600, lives: r.lives, score: r.score };
    };

    const cellOf = (t) => [Math.floor(t.x / CELL), Math.floor(t.y / CELL)];

    /** Which way to sling from a cell to reach another, if nothing but hedge is between; else null. */
    function lineTo(r, [cx, cy], [bx, by], throughHedge) {
        if (cx !== bx && cy !== by) return null;
        const dir = cx === bx ? (by < cy ? 'up' : 'down') : (bx < cx ? 'left' : 'right');
        const [dx, dy] = WAYS[dir];
        for (let x = cx, y = cy; x !== bx || y !== by;) {
            x += dx;
            y += dy;
            if (x === VINE[0] && y === VINE[1]) return null;
            const tile = tileAt(r.grid, x, y);
            if (tile === STONE || (tile === HEDGE && !throughHedge)) return null;
        }
        return dir;
    }

    function decide(r, chance, miss) {
        const me = cellOf(r.keeper);
        // A clod on its way here?
        for (const s of r.shots) {
            if (s.mine) continue;
            const [dx, dy] = WAYS[s.dir];
            const ahead = (r.keeper.x - s.x) * dx + (r.keeper.y - s.y) * dy;
            const aside = Math.abs((r.keeper.x - s.x) * dy) + Math.abs((r.keeper.y - s.y) * dx);
            if (ahead < 0 || ahead > 170 || aside > 18 || chance() < miss) continue;
            const ways = (dx ? ['up', 'down'] : ['left', 'right']).filter((d) => tileAt(r.grid, me[0] + WAYS[d][0], me[1] + WAYS[d][1]) === OPEN);
            if (ways.length) return { dir: ways[Math.floor(chance() * ways.length)], fire: false };
        }
        const threat = (b) => Math.hypot(b.x - middle(VINE[0]), b.y - middle(VINE[1]));
        const boars = r.boars.map((b) => ({ at: cellOf(b), threat: threat(b) })).sort((a, b) => a.threat - b.threat);
        for (const b of boars) {
            const dir = lineTo(r, me, b.at);
            if (dir) return { dir: r.keeper.dir === dir ? null : dir, fire: r.keeper.dir === dir };
        }
        // Walk the shortest way to a clear line on the nearest threat, or back to the vine.
        const goal = boars.length ? (c) => lineTo(r, c, boars[0].at) : (c) => Math.abs(c[0] - 7) < 3 && c[1] === 11;
        const first = new Map([[me.join(), null]]);
        const queue = [me];
        for (const c of queue) {
            if (c !== me && goal(c)) return { dir: first.get(c.join()), fire: false };
            for (const [dir, [dx, dy]] of Object.entries(WAYS)) {
                const next = [c[0] + dx, c[1] + dy];
                if (first.has(next.join()) || tileAt(r.grid, ...next) !== OPEN || next.join() === VINE.join()) continue;
                first.set(next.join(), first.get(c.join()) || dir);
                queue.push(next);
            }
        }
        return STILL;
    }
}

/** Starts a journey at a field with no boars near, and the keeper's first shelter over. */
const begin = (page, field = 0) => page.evaluate((f) => {
    startRun(f);
    run.keeper.shield = 0;
    run.nextIn = 1e9;
}, field);

/** Runs the page's own game on by so many seconds. */
const pass = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s / DT) && screen === 'playing'; i++) tick();
}, seconds);

/** Lets a clod hit the keeper. */
const strike = (page) => page.evaluate(() => {
    run.keeper.shield = 0;
    run.shots = [{ x: run.keeper.x, y: run.keeper.y - 4, dir: 'down', mine: false, by: null }];
    tick();
});

/** Loses the last life with this score. */
async function lose(page, score) {
    await page.evaluate((s) => { run.score = s; run.lives = 1; }, score);
    await strike(page);
}

/** Drives off the last boar of the field. */
const clearField = (page) => page.evaluate(() => {
    run.toCome = 0;
    run.left = 1;
    run.boars = [quietBoar(0, 1)];
    run.shots = [{ x: middle(0), y: middle(1) + 4, dir: 'up', mine: true, by: run.keeper }];
    tick();
});

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, pass, strike, lose, clearField, settle, stored };
