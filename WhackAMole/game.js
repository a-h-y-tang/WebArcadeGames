// Conies in the Rocks: the rules. Nothing here touches the page, and all chance comes from run.rng.

const W = 600;
const H = 600;
const GRID = 3;
const CLEFTS = GRID * GRID;
const DT = 1 / 120;

const ROUND_TIME = 30;        // seconds at each rock
const QUICKEN_EVERY = 10;
const PACES = [1, 0.9, 0.8];  // what is left of every wait, in each part of the round
const FIRST_COMING = 0.8;
const EAT_TIME = 0.35;        // how long a fed cony keeps its cleft
const TRAIL_GAP = 0.25;       // between two conies of a trail

const FEED_POINTS = 10;
const FULL_POINTS = 50;       // for a rock where none went in hungry

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const isLast = (rock) => rock === ROCKS.length - 1;

function newRun(rock, score = 0, rng = Math.random) {
    return {
        rock, score, rng,
        base: score,          // what it was when the round began
        fed: 0,
        hungry: 0,            // how many went in with nothing
        left: ROUND_TIME,
        nextComing: FIRST_COMING,
        due: [],              // on their way: { cleft, after }, with `after` in seconds
        clefts: Array.from({ length: CLEFTS }, (_, i) => ({
            open: ROCKS[rock].clefts.includes(i + 1),
            state: 'empty',   // 'empty' | 'up' | 'fed'
            age: 0,           // seconds in this state
            stay: 0,          // seconds until it changes
        })),
    };
}

/** What the waits are multiplied by now. */
const pace = (run) => PACES[clamp(Math.floor((ROUND_TIME - run.left) / QUICKEN_EVERY), 0, PACES.length - 1)];

const goalMet = (run) => run.fed >= ROCKS[run.rock].goal;
const noneHungry = (run) => goalMet(run) && run.hungry === 0;

// ---------------------------------------------------------------------------
// Where the clefts are. Each is given by the middle of its lower edge.
// ---------------------------------------------------------------------------

const cleftSpot = (i) => ({ x: 100 + 200 * (i % GRID), y: 192 + 182 * Math.floor(i / GRID) });

/** The cleft that a press at a point of the board is meant for: the whole third around it counts. */
function cleftAt(x, y) {
    const column = clamp(Math.floor(x / 200), 0, GRID - 1);
    const row = clamp(Math.floor((y - 32) / 182), 0, GRID - 1);
    return row * GRID + column;
}

// ---------------------------------------------------------------------------
// Coming out
// ---------------------------------------------------------------------------

const pickOne = (rng, list) => list[Math.floor(rng() * list.length)];

/** So many of a list, in any order. */
function pickSome(rng, list, count) {
    const rest = [...list];
    const some = [];
    while (rest.length && some.length < count) some.push(...rest.splice(Math.floor(rng() * rest.length), 1));
    return some;
}

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8]];

/** Each takes the free clefts and says who comes, and how long after the first. */
const COMINGS = {
    one: (rng, free) => pickSome(rng, free, 1).map((cleft) => ({ cleft, after: 0 })),
    pair: (rng, free) => pickSome(rng, free, 2).map((cleft) => ({ cleft, after: 0 })),
    trail: (rng, free) => pickSome(rng, free, 3).map((cleft, i) => ({ cleft, after: i * TRAIL_GAP })),
    /** Three in a line; if no line is free, a pair. */
    family(rng, free) {
        const lines = LINES.filter((line) => line.every((i) => free.includes(i)));
        if (!lines.length) return COMINGS.pair(rng, free);
        return pickOne(rng, lines).map((cleft) => ({ cleft, after: 0 }));
    },
};

/** The open clefts with nobody in them and nobody on the way. */
function freeClefts(run) {
    const free = [];
    run.clefts.forEach((c, i) => {
        if (c.open && c.state === 'empty' && !run.due.some((d) => d.cleft === i)) free.push(i);
    });
    return free;
}

function turn(cleft, state, stay) {
    Object.assign(cleft, { state, age: 0, stay });
}

/** A cony looks out of a cleft. Returns whether it could. */
function comeOut(run, i) {
    const cleft = run.clefts[i];
    if (!cleft.open || cleft.state !== 'empty') return false;
    turn(cleft, 'up', ROCKS[run.rock].stay * pace(run));
    return true;
}

// ---------------------------------------------------------------------------
// Time and feeding
// ---------------------------------------------------------------------------

/** Tosses green to a cleft. Returns whether a cony was there to take it. */
function feed(run, i) {
    const cleft = run.clefts[i];
    if (!cleft || cleft.state !== 'up') return false;
    turn(cleft, 'fed', EAT_TIME);
    run.fed += 1;
    run.score += FEED_POINTS;
    return true;
}

/** Moves everything on by DT. Returns the clefts where a cony went in hungry, and how the round ended, if it did. */
function step(run) {
    const hungry = [];
    run.left -= DT;
    if (run.left <= 0) {
        run.left = 0;
        if (noneHungry(run)) run.score += FULL_POINTS;
        return { hungry, end: goalMet(run) ? 'cleared' : 'over' };
    }

    run.clefts.forEach((cleft, i) => {
        if (cleft.state === 'empty') return;
        cleft.age += DT;
        if (cleft.age < cleft.stay) return;
        if (cleft.state === 'up') hungry.push(i);
        turn(cleft, 'empty', 0);
    });
    run.hungry += hungry.length;

    run.nextComing -= DT;
    if (run.nextComing <= 0) {
        const rock = ROCKS[run.rock];
        const coming = COMINGS[pickOne(run.rng, rock.comes)](run.rng, freeClefts(run));
        run.due.push(...coming);
        run.nextComing = rock.every * pace(run) * (1 + Math.max(0, coming.length - 1) / 2);
    }
    for (const d of run.due) d.after -= DT;
    for (const d of run.due) if (d.after <= 0) comeOut(run, d.cleft);
    run.due = run.due.filter((d) => d.after > 0);
    return { hungry, end: null };
}
