// Fallow Ground: the rules. They work on a plain `run` object and touch
// neither the page nor the clock, so the tests can play without a screen.

const COLS = 13;
const ROWS = 11;
const DT = 1 / 120;           // one step of the clock, in seconds

const OPEN = 0;
const THORNS = 1;             // burn
const STONE = 2;              // does not

const HOME = [1, 1];          // where the farmer begins
const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const FARMER_STEP = 0.13;     // seconds from one cell to the next
const FUSE = 2;               // seconds before a bundle blazes up
const FLAME = 0.5;            // seconds that it burns
const SHELTER = 2;            // seconds the farmer cannot be hurt after coming back
const TOUCH = 0.6;            // farmer and serpent touch when they are nearer than this, in cells

const GROWN = 0.72;           // how likely thorns are where the plan leaves it to chance
const GIFTS = ['oil', 'sticks', 'oil', 'sticks', 'oil']; // hidden in each field
const MOST = 6;               // no more reach, and no more bundles, than this
const CLEAR_OF_HOME = 6;      // steps from home within which no serpent begins

const START_LIVES = 3;
const MAX_LIVES = 5;
const THORN_POINTS = 10;
const GIFT_POINTS = 50;
const SERPENT_POINTS = 100;
const LIFE_POINTS = 500;      // for each life left after the last field

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const isLast = (field) => field === FIELDS.length - 1;

// How hard a field is. Fields are counted from 0 here.
const serpentsIn = (field) => 3 + field;
const serpentStep = (field) => 0.42 - field * 0.008;

/** A number from 0 up to 1. The run carries its own chance, so a seed always plays the same. */
function chance(run) {
    run.seed = (Math.imul(run.seed, 1664525) + 1013904223) >>> 0;
    return run.seed / 2 ** 32;
}

function shuffle(run, list) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(chance(run) * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

// ---------------------------------------------------------------------------
// A field at its beginning
// ---------------------------------------------------------------------------

/** The map of a field: its plan mirrored, with stone all round, and thorns where chance puts them. */
function buildGrid(run, { half }) {
    const tile = (ch) => {
        if (ch === '.') return chance(run) < GROWN ? THORNS : OPEN;
        return { _: OPEN, '#': THORNS, o: STONE }[ch];
    };
    const wall = Array(COLS).fill(STONE);
    const rows = half.map((row) => [STONE, ...[...row, ...[...row.slice(0, -1)].reverse()].map(tile), STONE]);
    const grid = [wall, ...rows, [...wall]];
    // The first corner has room to lay a bundle and step round out of the fire.
    const [x, y] = HOME;
    for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1]]) grid[cy][cx] = OPEN;
    return grid;
}

/** All [col, row] of the field with something to be said for them. */
const cellsWhere = (grid, test) => grid.flatMap((row, y) => row.map((tile, x) => [x, y]).filter(([x]) => test(row[x], x, y)));

const walker = (col, row) => ({
    col, row,                 // the cell it is going to, or standing on
    from: [col, row],         // the cell it comes from
    left: 0,                  // seconds until it is there
    time: 1,                  // seconds that the whole step takes
    dir: null,
});

/** `seed` settles everything that is left to chance. */
function newRun(field, score = 0, lives = START_LIVES, seed = 1, reach = 1, most = 1) {
    const run = {
        field,
        score,
        lives,
        reach,                // cells the fire goes each way
        most,                 // bundles that may lie at once
        begun: { score, reach, most }, // as the field began, to be saved
        seed: seed >>> 0,
        clock: 0,
        farmer: { ...walker(...HOME), dir: 'down', shield: SHELTER },
        bundles: [],          // { col, row, fuse, reach }
        flames: [],           // { col, row, left }
        gifts: new Map(),     // 'col,row' to 'oil' or 'sticks', under thorns or in the open
    };
    const grid = run.grid = buildGrid(run, FIELDS[field]);

    const far = (tile, x, y) => tile !== STONE && x - HOME[0] + y - HOME[1] >= CLEAR_OF_HOME;
    run.serpents = shuffle(run, cellsWhere(grid, far)).slice(0, serpentsIn(field)).map(([x, y]) => {
        grid[y][x] = OPEN;
        const time = serpentStep(field);
        return { ...walker(x, y), left: chance(run) * time, time };
    });

    const thorns = shuffle(run, cellsWhere(grid, (tile) => tile === THORNS));
    GIFTS.forEach((kind, i) => run.gifts.set(String(thorns[i]), kind));
    return run;
}

// ---------------------------------------------------------------------------
// Walking
// ---------------------------------------------------------------------------

/** What is in a cell. Outside the field it is all stone. */
const tileAt = (grid, x, y) => grid[y]?.[x] ?? STONE;

const isAt = (x, y) => (thing) => thing.col === x && thing.row === y;
const canWalk = (run, x, y) => tileAt(run.grid, x, y) === OPEN && !run.bundles.some(isAt(x, y));

/** Where a walker is now, in cells, somewhere between two of them. */
function place({ col, row, from, left, time }) {
    const back = clamp(left / time, 0, 1);
    return { x: col + (from[0] - col) * back, y: row + (from[1] - row) * back };
}

const cellAt = ({ x, y }) => [Math.round(x), Math.round(y)];

/** Sets a walker off to the next cell that way, if it can go there. */
function setOff(run, w, dir, time) {
    const [dx, dy] = WAYS[dir];
    if (!canWalk(run, w.col + dx, w.row + dy)) return false;
    w.from = [w.col, w.row];
    w.col += dx;
    w.row += dy;
    w.dir = dir;
    w.time = time;
    w.left += time; // what was left over from the last step counts, so the speed is even
    return true;
}

/** Brings a walker nearer to its cell. Returns whether it is there. */
function arrive(w) {
    w.left -= DT;
    return w.left <= 1e-9;
}

/** Lays a bundle in the cell the farmer is over, if one more may lie and none is there. */
function layBundle(run) {
    const [col, row] = cellAt(place(run.farmer));
    if (run.bundles.length >= run.most || run.bundles.some(isAt(col, row))) return;
    run.bundles.push({ col, row, fuse: FUSE, reach: run.reach });
}

/** `ways` are the ways asked for, the one wanted most first. */
function moveFarmer(run, ways) {
    const { farmer } = run;
    if (arrive(farmer)) {
        if (!ways.some((dir) => setOff(run, farmer, dir, FARMER_STEP))) {
            farmer.left = 0;
            if (ways.length) [farmer.dir] = ways;
        }
    }
}

/** Straight on, or if that is shut any way that is open. */
function moveSerpent(run, serpent) {
    if (!arrive(serpent)) return;
    const time = serpentStep(run.field);
    if (serpent.dir && setOff(run, serpent, serpent.dir, time)) return;
    const open = Object.keys(WAYS).filter((dir) => canWalk(run, serpent.col + WAYS[dir][0], serpent.row + WAYS[dir][1]));
    if (open.length) setOff(run, serpent, open[Math.floor(chance(run) * open.length)], time);
    else serpent.left = 0;
}

// ---------------------------------------------------------------------------
// Fire
// ---------------------------------------------------------------------------

/** The cells a bundle sets alight, as the field is now. Thorns are the last that way; stone is not reached. */
function blazeCells(run, { col, row, reach }) {
    const cells = [[col, row]];
    for (const [dx, dy] of Object.values(WAYS)) {
        for (let d = 1; d <= reach; d++) {
            const cell = [col + dx * d, row + dy * d];
            const tile = tileAt(run.grid, ...cell);
            if (tile === STONE) break;
            cells.push(cell);
            if (tile === THORNS) break;
        }
    }
    return cells;
}

/** Sets off every bundle whose time has come, and every one their fire touches. */
function blaze(run, now) {
    const lit = run.bundles.filter((b) => b.fuse <= 1e-9);
    if (!lit.length) return;
    const alight = new Map();
    for (const bundle of lit) { // grows as it goes
        for (const cell of blazeCells(run, bundle)) {
            alight.set(String(cell), cell);
            const other = run.bundles.find(isAt(...cell));
            if (other && !lit.includes(other)) lit.push(other);
        }
    }
    run.bundles = run.bundles.filter((b) => !lit.includes(b));
    now.lit = lit;
    for (const [x, y] of alight.values()) {
        run.flames = run.flames.filter((f) => !isAt(x, y)(f));
        run.flames.push({ col: x, row: y, left: FLAME });
        // Thorns go only now, when every fire of this moment has been stopped by them.
        if (run.grid[y][x] === THORNS) {
            run.grid[y][x] = OPEN;
            run.score += THORN_POINTS;
            now.burnt.push([x, y]);
        }
    }
}

const inFire = (run, at) => run.flames.some(isAt(...cellAt(at)));

// ---------------------------------------------------------------------------
// One step of the clock
// ---------------------------------------------------------------------------

/**
 * Moves the run on by DT. `input` is { ways, lay }. Returns what happened:
 *   lit      bundles that blazed up
 *   burnt    cells of thorns that burnt, as [col, row]
 *   caught   where serpents were driven off, as { x, y }
 *   found    gifts picked up, as { kind, x, y }
 *   hurt     where the farmer lost a life, as { x, y }, or null
 *   end      null, 'cleared' or 'hurt' (no lives left)
 *   gained   whether the cleared field gave a life
 */
function step(run, input) {
    const now = { lit: [], burnt: [], caught: [], found: [], hurt: null, end: null, gained: false };
    run.clock += DT;
    if (input.lay) layBundle(run);
    moveFarmer(run, input.ways);
    for (const serpent of run.serpents) moveSerpent(run, serpent);

    for (const flame of run.flames) flame.left -= DT;
    run.flames = run.flames.filter((f) => f.left > 1e-9);
    for (const bundle of run.bundles) bundle.fuse -= DT;
    blaze(run, now);

    run.serpents = run.serpents.filter((serpent) => {
        const at = place(serpent);
        if (!inFire(run, at)) return true;
        run.score += SERPENT_POINTS;
        now.caught.push(at);
        return false;
    });
    pickUp(run, now);
    harm(run, now);
    if (!now.end && !run.serpents.length) finishField(run, now);
    return now;
}

function pickUp(run, now) {
    const [col, row] = cellAt(place(run.farmer));
    const cell = `${col},${row}`;
    const kind = run.gifts.get(cell);
    if (!kind || tileAt(run.grid, col, row) !== OPEN) return;
    run.gifts.delete(cell);
    run.score += GIFT_POINTS;
    if (kind === 'oil') run.reach = Math.min(MOST, run.reach + 1);
    else run.most = Math.min(MOST, run.most + 1);
    now.found.push({ kind, x: col, y: row });
}

function harm(run, now) {
    const { farmer } = run;
    const at = place(farmer);
    const burning = inFire(run, at);
    if (farmer.shield > 0) {
        // The shelter holds until the fire is out.
        farmer.shield = Math.max(burning ? DT : 0, farmer.shield - DT);
        return;
    }
    const bitten = run.serpents.some((serpent) => {
        const s = place(serpent);
        return Math.hypot(s.x - at.x, s.y - at.y) < TOUCH;
    });
    if (!burning && !bitten) return;
    now.hurt = at;
    run.lives--;
    if (run.lives === 0) now.end = 'hurt';
    else Object.assign(farmer, walker(...HOME), { dir: 'down', shield: SHELTER });
}

function finishField(run, now) {
    now.end = 'cleared';
    if (isLast(run.field)) {
        run.score += run.lives * LIFE_POINTS;
    } else if ((run.field + 1) % 4 === 0 && run.lives < MAX_LIVES) {
        run.lives++;
        now.gained = true;
    }
}
