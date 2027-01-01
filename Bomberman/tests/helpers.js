// Shared by the Fallow Ground specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'fallowground-scores',
    reached: 'fallowground-reached',
    name: 'fallowground-name',
    save: 'fallowground-save',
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
    window.STILL = { ways: [], lay: false };
    window.go = (...ways) => ({ ways, lay: false });

    /** A serpent that stays where it is put. */
    window.quiet = (col, row) => ({ col, row, from: [col, row], left: 1e9, time: 1, dir: null });

    /** One that is about to go that way. */
    window.lively = (col, row, dir) => ({ ...quiet(col, row), left: 0, dir });

    window.edge = (c, r) => c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;

    /** Open ground with only what is given as [col, row, tile]. One quiet serpent, far off, unless some are given. */
    window.bare = (tiles = [], serpents = [quiet(11, 9)]) => {
        const r = newRun(0);
        r.grid = r.grid.map((row, y) => row.map((_, x) => (edge(x, y) ? STONE : OPEN)));
        for (const [cx, cy, tile] of tiles) r.grid[cy][cx] = tile;
        r.gifts = new Map();
        r.farmer.shield = 0;
        r.serpents = serpents;
        return r;
    };

    window.stand = (r, col, row) => Object.assign(r.farmer, { col, row, from: [col, row], left: 0 });
    window.bundle = (col, row, fuse = 0, reach = 1) => ({ col, row, fuse, reach });
    window.burning = (r) => r.flames.map((f) => `${f.col},${f.row}`).sort();

    /** Steps for so many seconds, or until the field ends, and gathers what happened. */
    window.runFor = (r, seconds, input = STILL) => {
        const all = { caught: 0, burnt: [], found: [], hurt: 0, end: null, gained: false };
        for (let i = 0; i < Math.round(seconds / DT) && !all.end; i++) {
            const now = step(r, input);
            all.caught += now.caught.length;
            all.burnt.push(...now.burnt.map(String));
            all.found.push(...now.found.map((g) => g.kind));
            if (now.hurt) all.hurt++;
            all.end = now.end;
            all.gained = now.gained;
        }
        return all;
    };

    /** Every cell that can be walked to from `start`, as `passes(tile)` allows, with the steps to it. */
    window.reach = (grid, start, passes = (tile) => tile === OPEN) => {
        const steps = new Map([[String(start), 0]]);
        for (const [cell, n] of steps) {
            const [x, y] = cell.split(',').map(Number);
            for (const [dx, dy] of Object.values(WAYS)) {
                const next = `${x + dx},${y + dy}`;
                if (!steps.has(next) && passes(tileAt(grid, x + dx, y + dy))) steps.set(next, n + 1);
            }
        }
        return steps;
    };

    /**
     * Plays a field as an ordinary player might: takes a moment now and then, and
     * overlooks a serpent one time in six.
     */
    window.playField = (field, seed, limit = 400) => {
        const r = newRun(field, 0, START_LIVES, seed);
        let luck = seed;
        const roll = () => { luck = (Math.imul(luck, 1664525) + 1013904223) >>> 0; return luck / 2 ** 32; };
        let wait = 0;
        for (let i = 0; i < limit / DT; i++) {
            let input = STILL;
            if (wait > 0) wait -= DT;
            else if (r.farmer.left <= 0) {
                input = decide(r, roll);
                if (input === STILL || roll() < 0.1) wait = 0.1 + roll() * 0.2;
            }
            const now = step(r, input);
            if (now.end) return { end: now.end, time: i * DT, score: r.score, lives: r.lives, reach: r.reach, most: r.most };
        }
        return { end: 'slow' };
    };

    window.decide = (r, roll) => {
        const here = [r.farmer.col, r.farmer.row];
        const fire = new Set(r.flames.map((f) => `${f.col},${f.row}`));
        const soon = new Set(r.bundles.flatMap((b) => blazeCells(r, b).map(String)));
        const fangs = new Set();
        for (const s of r.serpents) {
            if (roll() < 1 / 6) continue;
            fangs.add(`${s.col},${s.row}`).add(String(s.from));
            for (const [dx, dy] of Object.values(WAYS)) fangs.add(`${s.col + dx},${s.row + dy}`);
            if (s.dir) fangs.add(`${s.col + 2 * WAYS[s.dir][0]},${s.row + 2 * WAYS[s.dir][1]}`);
        }

        /** The first step of the shortest way to a cell that will do, or null; [] when this one will. */
        const path = (good, bad) => {
            const from = new Map([[String(here), null]]);
            for (const [cell] of from) {
                if (good(cell)) {
                    const way = [];
                    for (let c = cell; from.get(c); c = from.get(c)[0]) way.unshift(from.get(c)[1]);
                    return way;
                }
                const [x, y] = cell.split(',').map(Number);
                for (const [dir, [dx, dy]] of Object.entries(WAYS)) {
                    const next = `${x + dx},${y + dy}`;
                    if (!from.has(next) && canWalk(r, x + dx, y + dy) && !bad(next)) from.set(next, [cell, dir]);
                }
            }
            return null;
        };
        const walk = (way) => (way && way.length ? { ways: [way[0]], lay: false } : STILL);

        const safe = (cell) => !fire.has(cell) && !soon.has(cell) && !fangs.has(cell);
        if (!safe(String(here))) {
            return walk(path(safe, (c) => fire.has(c) || fangs.has(c)) || path(safe, (c) => fire.has(c)));
        }

        const use = (cell) => {
            const [col, row] = cell.split(',').map(Number);
            return blazeCells(r, { col, row, reach: r.reach })
                .some(([x, y]) => tileAt(r.grid, x, y) === THORNS || r.serpents.some((s) => s.col === x && s.row === y));
        };
        if (r.bundles.length < r.most && use(String(here))) {
            const mine = new Set(blazeCells(r, { col: here[0], row: here[1], reach: r.reach }).map(String));
            const out = path((c) => safe(c) && !mine.has(c), (c) => fire.has(c) || fangs.has(c));
            if (out && out.length < 9) return { ways: [], lay: true };
        }
        const gift = (c) => r.gifts.has(c) && tileAt(r.grid, ...c.split(',').map(Number)) === OPEN;
        const bad = (c) => !safe(c);
        return walk(path(gift, bad) || path((c) => c !== String(here) && use(c), bad));
    };
}

/** Starts a journey at a field with its serpents quiet, and the farmer's first shelter over. */
const begin = (page, field = 0) => page.evaluate((f) => {
    startRun(f);
    run.farmer.shield = 0;
    run.serpents = [quiet(11, 9), quiet(9, 9), quiet(11, 7)];
}, field);

/** Runs the page's own game on by so many seconds. */
const pass = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s / DT) && screen === 'playing'; i++) tick();
}, seconds);

/** Lets fire reach the farmer. */
const strike = (page) => page.evaluate(() => {
    run.farmer.shield = 0;
    run.flames = [{ col: run.farmer.col, row: run.farmer.row, left: 0.1 }];
    tick();
});

/** Loses the last life with this score. */
async function lose(page, score) {
    await page.evaluate((s) => { run.score = s; run.lives = 1; }, score);
    await strike(page);
}

/** Drives off the last serpent of the field. */
const clearField = (page) => page.evaluate(() => {
    run.serpents = [quiet(11, 9)];
    run.flames = [{ col: 11, row: 9, left: 0.1 }];
    tick();
});

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, pass, strike, lose, clearField, settle, stored };
