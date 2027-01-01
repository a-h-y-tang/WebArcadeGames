// Plays courses without a page: loads the game's own rules, and searches for presses that finish a run.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILES = ['levels.js', 'course.js', 'physics.js'];
const NAMES = ['LEVELS', 'PSALM_18', 'MODES', 'buildCourse', 'startRun', 'saveAt', 'save', 'press', 'tick', 'percent', 'tunnelMiddle', 'PLAYER_X', 'GROUND_Y', 'CEILING_Y', 'PLAYER_SIZE', 'TICKS_PER_SECOND'];

function loadRules() {
    const code = FILES.map((file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')).join('\n');
    return vm.runInThisContext(`(() => { ${code}\n return { ${NAMES.join(', ')} }; })()`);
}
const rules = loadRules();

// The solver presses or lets go at most once in this many ticks (7 is 58 ms), so it is no quicker than a person.
const TICKS_PER_CHOICE = 7;
const MOST_TRIES = 60000;

const key = (run, holding) => [
    Math.round(run.y / 5), Math.round(run.vy / 50), run.up ? 1 : 0, run.grounded ? 1 : 0, holding ? 1 : 0,
    run.orb, run.memory > 0 ? 1 : 0, run.coins.size,
].join();

const copy = (run) => ({ ...run, coins: new Set(run.coins), events: [] });

/**
 * Searches, deepest first, for a way to the goal (or past `until` along the course). A way that
 * misses a coin is given up. Returns the choices made, one for each `pace` ticks, or null.
 */
function solve(course, from, { until = Infinity, allCoins = false, pace = TICKS_PER_CHOICE } = {}) {
    const first = { run: from, holding: false, parent: null };
    const stack = [first];
    const seen = new Set();
    let tries = 0;
    while (stack.length) {
        const node = stack.pop();
        if (node.run.over === 'goal' || node.run.scroll >= until) {
            const way = [];
            for (let n = node; n.parent; n = n.parent) way.push(n.holding);
            return way.reverse();
        }
        if (++tries > MOST_TRIES) return null;
        // Steady hands first: the choice tried last is the one that carries on as before.
        const order = node.run.mode === 'cloud' ? [true, false] : [!node.holding, node.holding];
        for (const holding of order) {
            const run = copy(node.run);
            if (holding && !node.holding) rules.press(run);
            for (let i = 0; i < pace && !run.over; i++) rules.tick(run, holding);
            if (run.over === 'hurt') continue;
            if (allCoins && course.coins.some((c) => c.x < run.scroll + rules.PLAYER_X - 60 && !run.coins.has(c.id))) continue;
            const k = `${Math.round(run.scroll)}|${key(run, holding)}`;
            if (seen.has(k)) continue;
            seen.add(k);
            stack.push({ run, holding, parent: node });
        }
    }
    return null;
}

/** Plays choices back. Returns the run as it ends. */
function replay(run, way, pace = TICKS_PER_CHOICE) {
    let held = false;
    for (const holding of way) {
        if (holding && !held) rules.press(run);
        held = holding;
        for (let i = 0; i < pace && !run.over; i++) rules.tick(run, holding);
    }
    return run;
}

/** What is wrong with a course, or null: it can be finished with every coin, and from every checkpoint. */
function faultIn(level, { seed = level.seed, pace = TICKS_PER_CHOICE } = {}) {
    const course = rules.buildCourse(level, seed);
    if (course.coins.length !== 3) return 'not three coins';
    const start = () => rules.startRun(level, course);
    const way = solve(course, start(), { allCoins: true, pace });
    if (!way) return 'no way to the goal with every coin';
    const end = replay(start(), way, pace);
    if (end.over !== 'goal' || end.coins.size !== 3) return 'the way found does not play back';
    // From a checkpoint the run must reach the next one; the last must reach the goal.
    const passed = [];
    const run = start();
    let held = false;
    for (const holding of way) {
        if (holding && !held) rules.press(run);
        held = holding;
        for (let i = 0; i < pace && !run.over; i++) {
            rules.tick(run, holding);
            for (const e of run.events) if (e.type === 'checkpoint') passed.push(rules.saveAt(run, e.place));
        }
    }
    for (const [i, place] of passed.entries()) {
        const until = passed[i + 1] ? passed[i + 1].scroll + 200 : Infinity;
        if (!solve(course, rules.startRun(level, course, place), { until, pace })) return `stuck at checkpoint ${i + 1}`;
    }
    return null;
}

module.exports = { ...rules, solve, replay, faultIn, TICKS_PER_CHOICE };
