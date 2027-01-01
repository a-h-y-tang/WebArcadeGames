// Shared by the Thorns and Thistles specs.
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const KEYS = {
    scores: 'thornsandthistles-scores',
    reached: 'thornsandthistles-reached',
    name: 'thornsandthistles-name',
    save: 'thornsandthistles-save',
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
    window.STILL = { move: 0, fire: false };

    /** A run past its opening pause, with exactly these thistles and walls. */
    window.bare = (thistles = [], walls = []) => {
        const r = newRun(0);
        r.wait = 0;
        r.thistles = thistles.map((t) => ({ vx: 0, vy: 0, ...t }));
        r.walls = walls;
        return r;
    };

    /** Steps for so many seconds, or until the field ends, and gathers what happened. */
    window.runFor = (r, seconds, input = STILL) => {
        const all = { popped: [], cut: [], stung: 0, end: null };
        for (let i = 0; i < Math.round(seconds / DT) && !all.end; i++) {
            const now = step(r, input);
            all.popped.push(...now.popped);
            all.cut.push(...now.cut);
            all.stung += now.stung ? 1 : 0;
            all.end = now.end;
        }
        return all;
    };

    /**
     * Plays a field as an ordinary person might: it looks up only every `look`
     * seconds, thinks a second and a half ahead, and sees where thistles are going a
     * little wrong. Plays until the field is cleared or the lives are gone.
     */
    window.playField = (field, seed, { look = 0.15, wobble = 12 } = {}) => {
        const r = newRun(field);
        let n = seed * 7919 + 1;
        const chance = () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
        let input = STILL;
        let wait = 0;
        let seconds = 0;
        for (; seconds < 400; seconds += DT) {
            wait -= DT;
            if (wait <= 0 && !(r.wait > 0)) {
                wait = look * (0.8 + chance() * 0.4);
                let best = -Infinity;
                for (const move of [0, -1, 1]) {
                    for (const steps of move ? [0.2, 0.5, 1] : [1]) {
                        for (const fire of r.cord ? [false] : [false, true]) {
                            const worth = foresee(r, move, steps, fire, chance, wobble);
                            if (worth > best) { best = worth; input = { move, fire }; }
                        }
                    }
                }
            }
            const now = step(r, input);
            if (now.end) return { end: now.end, seconds: Math.round(seconds), lives: r.lives, light: r.light, score: r.score };
        }
        return { end: 'too long', seconds, lives: r.lives, score: r.score };
    };

    /** How a plan looks to turn out: move for so long, then stand; throw now or not. */
    function foresee(real, move, seconds, fire, chance, wobble) {
        const r = structuredClone(real);
        for (const t of r.thistles) t.x += (chance() * 2 - 1) * wobble;
        const steps = Math.round(1.5 / DT);
        const smallest = Math.min(...r.thistles.map((t) => t.tier));
        let worth = fire ? -3 : 0; // no throwing for its own sake
        for (let i = 0; i < steps; i++) {
            const now = step(r, { move: i * DT < seconds ? move : 0, fire: fire && i === 0 });
            // Finish the small ones first: breaking another big one only crowds the field.
            for (const p of now.popped) worth += p.tier === smallest ? 100 : 30;
            if (now.end === 'cleared') return worth + 100;
            if (now.stung) return worth - 2000 + i * 5;
        }
        // Nothing to hit from here: walk towards the nearest.
        const gap = Math.min(...r.thistles.map((t) => Math.abs(t.x - r.hand.x)));
        return worth - gap * 0.1;
    }
}

/** Starts a journey at a field, past the opening pause. */
const begin = (page, field = 0) => page.evaluate((f) => { startRun(f); run.wait = 0; }, field);

/** Runs the page's own game on by so many seconds. */
const pass = (page, seconds) => page.evaluate((s) => {
    for (let i = 0; i < Math.round(s / DT) && screen === 'playing'; i++) tick();
}, seconds);

/** Lets a thistle touch the hand. */
const sting = (page) => page.evaluate(() => {
    run.wait = 0;
    run.thistles = [{ tier: 0, x: run.hand.x, y: H - 12, vx: 0, vy: 0 }];
    tick();
});

/** Loses the last life with this score. */
async function lose(page, score) {
    await page.evaluate((s) => { run.score = s; run.lives = 1; }, score);
    await sting(page);
}

/** Pops the last thistle of the field. */
const clearField = (page) => page.evaluate(() => {
    run.wait = 0;
    run.thistles = [{ tier: 0, x: run.hand.x, y: 200, vx: 0, vy: 0 }];
    run.cord = { x: run.hand.x, top: 205 };
    tick();
});

/** The cards ignore presses for a moment after play ends by itself. */
const settle = (page) => page.waitForFunction(() => !settling());

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

module.exports = { GAME_URL, KEYS, five, open, begin, pass, sting, lose, clearField, settle, stored };
