// Shared by the Shield of Faith specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'shieldoffaith-scores',
    reached: 'shieldoffaith-reached',
    name: 'shieldoffaith-name',
    save: 'shieldoffaith-save',
};

const five = [9000, 8000, 7000, 6000, 5000].map((score, i) => ({ name: `Player ${i + 1}`, score, place: i + 1 }));

/** Opens the game, as it is when the browser already holds `stored`, with the clock in the test's hands. */
async function open(page, stored = {}) {
    if (!page.gameErrors) {
        page.gameErrors = [];
        page.on('pageerror', (e) => page.gameErrors.push(e.message));
    }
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

    /** A run in which no dart comes of itself, and the place does not end either. */
    window.calm = (place = 0) => {
        const r = newRun({ place });
        r.wait = 1e9;
        return r;
    };

    /** A dart at a point, falling straight down on a village. */
    window.dartAt = (x, y, village = 0, vy = 55) => ({ x, y, fromX: x, vx: 0, vy, village });

    /** One that lands on a village at the next step. */
    window.landing = (village) => dartAt(VILLAGES[village], ROOF - 0.01, village);

    /** Steps for so many seconds, or until the place ends, and gathers what happened. */
    window.runFor = (r, seconds) => {
        const all = { quenched: 0, struck: [], opened: 0, end: null, relit: null };
        for (let i = 0; i < Math.round(seconds / DT) && !all.end; i++) {
            const now = step(r);
            all.quenched += now.quenched.length;
            all.struck.push(...now.struck);
            all.opened += now.opened.length;
            all.end = now.end;
            all.relit = now.relit;
        }
        return all;
    };

    /**
     * Plays a place as an ordinary player might: one shield for one dart, half a
     * second apart or so, some way off the mark. Changes the run it is given.
     */
    window.playPlace = (r, seed, { pace = 0.45, miss = 11 } = {}) => {
        let luck = seed;
        const roll = () => { luck = (Math.imul(luck, 1664525) + 1013904223) >>> 0; return luck / 2 ** 32; };
        const off = () => (roll() + roll() + roll() - 1.5) * 2 * miss;
        const done = new Map(); // a dart, and when another shield may be tried for it
        let rest = 0.5;
        for (let t = 0; t < 300; t += DT) {
            rest -= DT;
            if (rest <= 0) {
                const d = r.darts
                    .filter((x) => x.y > 60 && r.lit[x.village] && !(done.get(x) > t))
                    .sort((a, b) => (ROOF - a.y) / a.vy - (ROOF - b.y) / b.vy)[0];
                if (d) {
                    let ahead = 0.5;
                    for (let i = 0; i < 4; i++) ahead = Math.hypot(d.x + d.vx * ahead - TOWER.x, d.y + d.vy * ahead - TOWER.y) / RAY_SPEED + 0.2;
                    raiseShield(r, d.x + d.vx * ahead + off(), d.y + d.vy * ahead + off());
                    done.set(d, t + ahead + 0.5);
                    rest = pace * (0.7 + 0.6 * roll());
                }
            }
            const { end } = step(r);
            if (end) return { end, time: t, lit: r.lit.filter(Boolean).length, rays: r.rays, score: r.score };
        }
        return { end: 'slow' };
    };
}

/** Starts a journey at a place where no dart comes of itself. */
const begin = (page, place = 0) => page.evaluate((p) => { startRun(p); run.wait = 1e9; }, place);

/** Runs the page's own game on by so many seconds. */
const pass = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s / DT) && screen === 'playing'; i++) tick();
}, seconds);

/** Lets a dart through to a village. */
const strike = (page, village = 0) => page.evaluate((v) => { run.darts.push(landing(v)); tick(); }, village);

/** Loses the last village with this score. */
async function lose(page, score) {
    await page.evaluate((s) => { run.score = s; run.lit = run.lit.map((_, i) => i === 0); }, score);
    await strike(page);
}

/** The last dart of the place has come and gone. */
const clearPlace = (page) => page.evaluate(() => { run.toCome = 0; run.darts = []; tick(); });

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, pass, strike, lose, clearPlace, settle, stored };
