// Boar out of the Wood: the rules. They work on a plain `run` object and touch
// neither the page nor the clock, so the tests can play without a screen.

const COLS = 15;
const ROWS = 15;
const CELL = 32;
const SIZE = COLS * CELL;     // the field is square: 480 units a side
const DT = 1 / 120;           // one step of the clock, in seconds

const OPEN = 0;
const HEDGE = 1;              // breaks at a touch
const STONE = 2;              // never does

const VINE = [7, 14];
const FORT = [[6, 13], [7, 13], [8, 13], [6, 14], [8, 14]]; // the hedge round the vine
const GATES = [[0, 0], [7, 0], [14, 0]];                    // where boars come out of the wood
const HOMES = [[4, 14], [10, 14]];                          // where the keeper begins

const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const WAY_NAMES = Object.keys(WAYS);

const HALF = 14;              // half the width of a walker, in a lane of 32
const KEEPER_SPEED = 105;
const STONE_SPEED = 300;
const CLOD_SPEED = 215;
const AWAY = 1;               // seconds a hurt keeper is gone
const SHELTER = 2;            // seconds the keeper cannot be hurt after coming back
const FIRST_BOAR = 1;         // seconds before the first boar
const NEXT_BOAR = 2.4;        // seconds between one boar and the next

const START_LIVES = 3;
const MAX_LIVES = 5;
const BOAR_POINTS = 100;      // times the number of the field
const HEDGE_POINTS = 20;      // for each piece still standing when a field is cleared
const LIFE_POINTS = 500;      // for each life left after the last field

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const middle = (cell) => cell * CELL + CELL / 2;
const isLast = (field) => field === FIELDS.length - 1;

// How hard a field is. Fields are counted from 0 here.
const boarsIn = (field) => 6 + Math.ceil(field / 2);
const boarSpeed = (field) => 58 + field * 2;
const tossEvery = (field) => 1.7 - field * 0.03;
const mostAtOnce = (field) => (field < 6 ? 3 : 4);
const boarPoints = (field) => BOAR_POINTS * (field + 1);

/** The map of a field, mirrored from its left half. */
function buildGrid({ half }) {
    const tiles = { '.': OPEN, '#': HEDGE, o: STONE };
    return half.map((row) => [...row, ...[...row.slice(0, -1)].reverse()].map((ch) => tiles[ch]));
}

/** What is in a cell. Outside the field it is all stone. */
const tileAt = (grid, cx, cy) => grid[cy]?.[cx] ?? STONE;

const countHedge = (grid) => grid.flat().filter((tile) => tile === HEDGE).length;
const hedgePoints = (run) => countHedge(run.grid) * HEDGE_POINTS;

/** A field at its beginning. `seed` settles everything that is left to chance. */
function newRun(field, score = 0, lives = START_LIVES, seed = 1) {
    return {
        field,
        score,
        base: score,          // the score the field began with
        lives,
        seed: seed >>> 0,
        grid: buildGrid(FIELDS[field]),
        vine: true,
        keeper: { x: middle(HOMES[0][0]), y: middle(HOMES[0][1]), dir: 'up', down: 0, shield: SHELTER },
        boars: [],            // { x, y, dir, way, think, toss, stuck }
        shots: [],            // { x, y, dir, mine, by }
        left: boarsIn(field), // still to be driven off
        toCome: boarsIn(field), // still in the wood
        nextIn: FIRST_BOAR,
        gate: 0,
    };
}

/** A number from 0 up to 1. The run carries its own chance, so a seed always plays the same. */
function chance(run) {
    run.seed = (Math.imul(run.seed, 1664525) + 1013904223) >>> 0;
    return run.seed / 2 ** 32;
}

// ---------------------------------------------------------------------------
// Walking
// ---------------------------------------------------------------------------

/** Whether a walker centred on (x, y) has room. `self` does not stand in its own way. */
function hasRoom(run, x, y, self) {
    const [left, top] = [x - HALF, y - HALF];
    const [right, bottom] = [x + HALF, y + HALF];
    if (left < 0 || top < 0 || right > SIZE || bottom > SIZE) return false;
    for (let cy = Math.floor(top / CELL); cy * CELL < bottom; cy++) {
        for (let cx = Math.floor(left / CELL); cx * CELL < right; cx++) {
            if (tileAt(run.grid, cx, cy) !== OPEN) return false;
            if (cx === VINE[0] && cy === VINE[1]) return false;
        }
    }
    // Two units of overlap are let pass, so that walkers do not catch on each other's corners.
    const meets = (t) => t !== self && Math.abs(t.x - x) < 2 * HALF - 2 && Math.abs(t.y - y) < 2 * HALF - 2;
    return !run.boars.some(meets) && (run.keeper.down > 0 || !meets(run.keeper));
}

/** Walks a way, lining up with the lane on a turn. Returns false if something stopped it. */
function walk(run, walker, dir, distance) {
    const [dx, dy] = WAYS[dir];
    if (walker.dir !== dir) {
        walker.dir = dir;
        const lane = (v) => middle(Math.floor(v / CELL));
        const [x, y] = dx ? [walker.x, lane(walker.y)] : [lane(walker.x), walker.y];
        if (hasRoom(run, x, y, walker)) Object.assign(walker, { x, y });
    }
    const go = (d) => hasRoom(run, walker.x + dx * d, walker.y + dy * d, walker);
    let far = distance;
    if (!go(distance)) {
        // As close to whatever is there as it will go.
        far = 0;
        for (let part = distance / 2; part > 0.01; part /= 2) if (go(far + part)) far += part;
    }
    walker.x += dx * far;
    walker.y += dy * far;
    return far === distance;
}

// ---------------------------------------------------------------------------
// The keeper
// ---------------------------------------------------------------------------

function moveKeeper(run, { dir, fire }) {
    const { keeper } = run;
    if (keeper.down > 0) {
        keeper.down = Math.max(0, keeper.down - DT);
        if (keeper.down === 0) comeBack(run);
        return;
    }
    keeper.shield = Math.max(0, keeper.shield - DT);
    if (dir) walk(run, keeper, dir, KEEPER_SPEED * DT);
    if (fire) shoot(run, keeper);
}

/** Back to a place where no boar stands. If there is none, the keeper waits for one. */
function comeBack(run) {
    const { keeper } = run;
    const home = HOMES.find(([cx, cy]) => hasRoom(run, middle(cx), middle(cy), keeper));
    if (home) Object.assign(keeper, { x: middle(home[0]), y: middle(home[1]), dir: 'up', shield: SHELTER });
    else keeper.down = DT;
}

// ---------------------------------------------------------------------------
// The boars
// ---------------------------------------------------------------------------

/** A little under half the time towards the vine or the keeper, and otherwise any way at all. */
function chooseWay(run, boar) {
    if (chance(run) < 0.45) {
        const chase = run.keeper.down === 0 && chance(run) < 0.4;
        const goal = chase ? run.keeper : { x: middle(VINE[0]), y: middle(VINE[1]) };
        const [dx, dy] = [goal.x - boar.x, goal.y - boar.y];
        if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
        return dy > 0 ? 'down' : 'up';
    }
    return WAY_NAMES[Math.floor(chance(run) * 4)];
}

function moveBoar(run, boar) {
    boar.think -= DT;
    if (boar.think <= 0) {
        boar.way = chooseWay(run, boar);
        boar.think = 0.5 + chance(run) * 0.9;
    }
    if (boar.way) {
        boar.stuck = walk(run, boar, boar.way, boarSpeed(run.field) * DT) ? 0 : boar.stuck + DT;
        if (boar.stuck > 0.18) {
            boar.way = chooseWay(run, boar);
            boar.stuck = 0;
        }
    }
    boar.toss -= DT;
    if (boar.toss <= 0) boar.toss = shoot(run, boar) ? tossEvery(run.field) * (0.6 + chance(run) * 0.8) : 0.1;
}

/** Lets the next boar out of the wood when it is time and there is room. */
function letOut(run) {
    if (!run.toCome) return;
    run.nextIn -= DT;
    if (run.nextIn > 0) return;
    run.nextIn = 0.3; // if not now, soon
    if (run.boars.length >= mostAtOnce(run.field)) return;
    const [cx, cy] = GATES[run.gate];
    run.gate = (run.gate + 1) % GATES.length;
    if (!hasRoom(run, middle(cx), middle(cy), null)) return;
    run.boars.push({
        x: middle(cx),
        y: middle(cy),
        dir: 'down',
        way: 'down',
        think: 0.2 + chance(run) * 0.5,
        toss: 0.5 + chance(run) * tossEvery(run.field),
        stuck: 0,
    });
    run.toCome--;
    run.nextIn = NEXT_BOAR;
}

// ---------------------------------------------------------------------------
// Stones and clods
// ---------------------------------------------------------------------------

/** Each walker has one shot in the air at a time. Returns whether it could. */
function shoot(run, by) {
    if (run.shots.some((s) => s.by === by)) return false;
    const [dx, dy] = WAYS[by.dir];
    run.shots.push({ x: by.x + dx * (HALF + 2), y: by.y + dy * (HALF + 2), dir: by.dir, mine: by === run.keeper, by });
    return true;
}

/** Moves a shot on. Returns true while it is still in the air. */
function moveShot(run, shot, now) {
    const [dx, dy] = WAYS[shot.dir];
    const far = (shot.mine ? STONE_SPEED : CLOD_SPEED) * DT;
    shot.x += dx * far;
    shot.y += dy * far;
    if (shot.x < 0 || shot.y < 0 || shot.x >= SIZE || shot.y >= SIZE) return false;

    const [cx, cy] = [Math.floor(shot.x / CELL), Math.floor(shot.y / CELL)];
    if (cx === VINE[0] && cy === VINE[1]) {
        run.vine = false;
        now.end = shot.mine ? 'own' : 'wasted';
        return false;
    }
    const tile = tileAt(run.grid, cx, cy);
    if (tile === HEDGE) {
        run.grid[cy][cx] = OPEN;
        now.broke.push([cx, cy]);
        return false;
    }
    if (tile === STONE) {
        now.stopped.push({ x: shot.x, y: shot.y });
        return false;
    }

    const strikes = (t) => Math.abs(shot.x - t.x) <= HALF && Math.abs(shot.y - t.y) <= HALF;
    if (shot.mine) {
        const boar = run.boars.find(strikes);
        if (!boar) return true;
        run.boars.splice(run.boars.indexOf(boar), 1);
        run.left--;
        run.score += boarPoints(run.field);
        now.hit.push(boar);
        return false;
    }
    const { keeper } = run;
    if (keeper.down > 0 || keeper.shield > 0 || !strikes(keeper)) return true;
    keeper.down = AWAY;
    run.lives--;
    now.hurt = true;
    if (run.lives === 0) now.end = 'hurt';
    return false;
}

// ---------------------------------------------------------------------------
// One step of the clock
// ---------------------------------------------------------------------------

/**
 * Moves the run on by DT. `input` is { dir, fire }. Returns what happened:
 *   hit      boars that were driven off
 *   broke    cells of hedge that were broken, as [col, row]
 *   stopped  where a shot struck stone
 *   hurt     whether the keeper lost a life
 *   end      null, 'cleared', 'hurt' (no lives left), or the vine was
 *            'wasted' by a clod or broken by the keeper's 'own' stone
 *   gained   whether the cleared field gave a life
 */
function step(run, input) {
    const now = { hit: [], broke: [], stopped: [], hurt: false, end: null, gained: false };
    moveKeeper(run, input);
    for (const boar of run.boars) moveBoar(run, boar);
    run.shots = run.shots.filter((shot) => now.end || moveShot(run, shot, now));
    if (!now.end && run.left === 0) finishField(run, now);
    letOut(run);
    return now;
}

function finishField(run, now) {
    now.end = 'cleared';
    run.score += hedgePoints(run);
    if (isLast(run.field)) {
        run.score += run.lives * LIFE_POINTS;
    } else if ((run.field + 1) % 4 === 0 && run.lives < MAX_LIVES) {
        run.lives++;
        now.gained = true;
    }
}
