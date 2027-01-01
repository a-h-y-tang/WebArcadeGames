const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'marbleshooter-scores',
    reached: 'marbleshooter-reached',
    name: 'marbleshooter-name',
    save: 'marbleshooter-save',
    oldBest: 'marbleshooter-best',
};

const five = [9000, 8000, 7000, 6000, 5000].map((score, i) => ({ name: `Player ${i + 1}`, score, stage: i + 1 }));

/** Opens the game, as it is when the browser already holds `stored`. */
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
    /** A run with exactly this line, leader first, and nothing more to come. */
    window.lineRun = (colors, head, stage = 0) => {
        const r = newRun(stage, 0, 1);
        r.queue = 0;
        r.head = head;
        r.line = colors.map((color, i) => ({ color, d: head - i * D, link: 0 }));
        return r;
    };

    /** Puts a marble of this colour down just ahead of marble i, or behind it. */
    window.land = (r, color, i, ahead = false) => {
        const p = trackOf(r).at(r.line[i].d + (ahead ? 4 : -4));
        r.shots = [{ x: p.x, y: p.y, vx: 0, vy: 0, color }];
        return step(r);
    };

    /** Steps for so many seconds and gathers what happened. */
    window.runFor = (r, seconds) => {
        const all = { pops: [], end: null };
        for (let i = 0; i < seconds / DT && !all.end; i++) {
            const happened = step(r);
            all.pops.push(...happened.pops);
            all.end = happened.end;
        }
        return all;
    };

    /**
     * Plays a stage as a careful person might: a decision every `pause` seconds,
     * the best of the shots in sight, and an aim that is a little out.
     */
    window.playStage = (stage, seed, { pause = 0.8, wobble = 0.02 } = {}) => {
        const r = newRun(stage, 0, seed);
        let n = seed * 7919;
        const noise = () => { n = (n * 16807) % 2147483647; return (n / 2147483647) * 2 - 1; };
        const worth = (color, sight) => {
            if (!sight || sight.at === undefined) return -1;
            const line = r.line.map((m) => m.color);
            line.splice(sight.at, 0, color);
            let from = sight.at, to = sight.at;
            while (line[from - 1] === color) from--;
            while (line[to + 1] === color) to++;
            const count = to - from + 1;
            if (count === 2) return 10;
            if (count < 3) return 0;
            let chain = 0;
            if (from > 0 && line[from - 1] === line[to + 1]) {
                let a = from - 1, b = to + 1;
                while (line[a - 1] === line[from - 1]) a--;
                while (line[b + 1] === line[from - 1]) b++;
                if (from - a + b - to >= 3) chain = 40;
            }
            return 50 + count + chain + (from === 0 ? 20 : 0);
        };
        let wait = 1;
        let seconds = 0;
        for (; seconds < 600; seconds += DT) {
            const { end } = step(r);
            if (end) return { end, seconds, score: r.score };
            wait -= DT;
            if (wait > 0 || !r.line.length || r.shots.length) continue;
            // Of all the ways to make the best shot, the middle of the widest: nobody aims at the edge.
            const RAYS = 180;
            const sights = Array.from({ length: RAYS }, (_, i) => lookAlong(r, (i / RAYS) * Math.PI * 2));
            let best = { value: -1 };
            for (const other of [false, true]) {
                const values = sights.map((sight) => worth(other ? r.next : r.loaded, sight));
                for (let i = 0; i < RAYS;) {
                    let end = i + 1;
                    while (end < RAYS && values[end] === values[i] && sights[end].at === sights[i].at) end++;
                    const value = values[i];
                    const width = end - i;
                    if (value > best.value || (value === best.value && width > best.width)) {
                        best = { value, width, aim: ((i + end - 1) / 2 / RAYS) * Math.PI * 2, other };
                    }
                    i = end;
                }
            }
            if (best.value < 0) continue;
            if (best.other) swap(r);
            r.aim = best.aim + noise() * wobble;
            fire(r);
            wait = pause;
        }
        return { end: 'too long', seconds, score: r.score };
    };
}

/** Starts a run with the clock stopped, so nothing moves unless a test says so. */
async function begin(page, stage = 0) {
    await page.evaluate((s) => { autoRun = false; startRun(s); }, stage);
}

/** Lets the first marble reach the pit. */
async function lose(page, score) {
    await page.evaluate((s) => {
        if (s !== undefined) run.score = s;
        run.queue = 0;
        run.head = trackOf(run).length - 0.01;
        run.line = [{ color: 0, d: run.head, link: 0 }];
        run.shots = [];
        tick();
    }, score);
}

/** Pops the last three marbles of the stage. */
async function clearStage(page) {
    await page.evaluate(() => {
        run.queue = 0;
        run.head = 400;
        run.line = [0, 1].map((i) => ({ color: 2, d: 400 - i * D, link: 0 }));
        const p = trackOf(run).at(400);
        run.shots = [{ x: p.x, y: p.y, vx: 0, vy: 0, color: 2 }];
        tick();
    });
}

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, lose, clearStage, settle, stored, installHelpers };
