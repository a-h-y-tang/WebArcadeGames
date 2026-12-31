// Founded upon a Rock: the rules. No drawing and no page: see draw.js and ui.js.

const COLS = 13;
const ROWS = 15; // row 0 is the open surface
const HOME = { r: 0, c: 6 };

const START_LIVES = 3;
const MOST_LIVES = 5;
const LIFE_GROUNDS = [5, 9]; // a life comes with each of these

const TICK_MS = 10;
const PLAYER_STEP_MS = 110; // for each cell dug
const ROCK_LOOSE_MS = 500;  // shaking, before it falls
const ROCK_FALL_MS = 90;    // for each cell fallen
const CAUGHT_MS = 1100;     // the moment after a life is lost

const REACH = 3;            // cells the bellows blow through open tunnel
const PUFFS = 4;            // to float a mole away
const PUMP_MS = 220;        // between puffs while the key is held
const DEFLATE_MS = 600;     // a mole left alone loses one puff
const GUST_MS = 160;        // how long a puff of air is seen

const PUFF_POINTS = 200;
const ROCK_POINTS = 350;
const GROUND_POINTS = 100;  // times the ground's number
const LIFE_POINTS = 500;    // when the house is finished

const DIRS = {
    up: { dr: -1, dc: 0 },
    down: { dr: 1, dc: 0 },
    left: { dr: 0, dc: -1 },
    right: { dr: 0, dc: 1 },
};
const WAYS = Object.values(DIRS);

let state = 'idle'; // idle | running | paused | cleared | over
let won = false;
let level = 1;      // the ground, from 1
let ground;         // GROUNDS[level - 1]
let grid;           // grid[r][c] is true where the earth is open
let player;         // { r, c, dir }
let moles;
let rocks;
let clock = 0;      // ms played of this ground
let moleIn = 0;     // ms until the moles' next step
let heading = null; // the direction held, set by the keys, the pad or a finger
let queued = null;  // a direction pressed while the last step was still being taken
let moveIn = 0;     // ms until the digger may step again
let pumping = false;
let pumpIn = 0;
let gust = null;    // the last puff: { r, c, dir, cells, at }, from where it was blown
let caught = 0;     // ms left of the moment after a life is lost
let caughtBy = '';  // mole | rock
let events = [];    // for the picture: { kind, r, c, text, at }
let score = 0;
let lives = START_LIVES;
let reached = loadReached();
let best = loadBest();

// ---------------------------------------------------------------------------
// The ground
// ---------------------------------------------------------------------------

const inBounds = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const isDug = (r, c) => inBounds(r, c) && grid[r][c];
const hasRock = (r, c) => rocks.some((k) => k.r === r && k.c === c);
const isOpen = (r, c) => isDug(r, c) && !hasRock(r, c);
const isAt = (a, b) => a.r === b.r && a.c === b.c;

const newMole = (r, c) => ({ r, c, home: { r, c }, puff: 0, pumpedAt: 0, shut: 0 });
const newRock = (r, c) => ({ r, c, loose: false, falling: false, wait: 0 });

function loadGround(n) {
    level = n;
    ground = GROUNDS[n - 1];
    grid = [Array(COLS).fill(true)];
    moles = [];
    rocks = [];
    ground.map.forEach((row, i) => {
        const r = i + 1;
        grid.push([...row].map((ch) => ch === '.' || ch === 'm'));
        [...row].forEach((ch, c) => {
            if (ch === 'm') moles.push(newMole(r, c));
            if (ch === 'o') rocks.push(newRock(r, c));
        });
    });
    clock = 0;
    caught = 0;
    events = [];
    goToPlaces();
}

/** The digger to the surface and the moles to their holes. What was dug stays dug. */
function goToPlaces() {
    player = { ...HOME, dir: 'down' };
    for (const m of moles) Object.assign(m, m.home, { puff: 0, shut: 0 });
    rocks = rocks.filter((k) => !moles.some((m) => isAt(m, k))); // one that was falling there is gone
    moleIn = ground.pace;
    moveIn = 0;
    queued = null;
    gust = null;
}

// ---------------------------------------------------------------------------
// From ground to ground
// ---------------------------------------------------------------------------

const lifeAhead = () => LIFE_GROUNDS.includes(level + 1) && lives < MOST_LIVES;

function begin() {
    state = 'running';
    heading = null;
    pumping = false;
    updateHud();
    hideOverlay();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    loadGround(n);
    begin();
}

function nextGround() {
    if (state !== 'cleared') return;
    if (lifeAhead()) lives += 1;
    loadGround(level + 1);
    begin();
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state === 'paused') begin();
}

function endGame() {
    state = 'over';
    best = Math.max(best, score);
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function finishGround() {
    score += GROUND_POINTS * level;
    if (level === GROUNDS.length) {
        won = true;
        score += LIFE_POINTS * lives;
        endGame();
        return;
    }
    // Another tab may have come further since this page was opened.
    reached = Math.max(loadReached(), reached, level + 1);
    store.set(REACHED_KEY, String(reached));
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function loseLife(by) {
    lives -= 1;
    caught = CAUGHT_MS;
    caughtBy = by;
    updateHud();
}

function afterCaught() {
    if (lives > 0) goToPlaces();
    else endGame();
}

// ---------------------------------------------------------------------------
// The digger
// ---------------------------------------------------------------------------

const canAct = () => state === 'running' && !caught;

/** Turns that way and digs one cell, unless a rock or the edge of the board is there. */
function movePlayer(dir) {
    if (!canAct()) return false;
    player.dir = dir;
    const r = player.r + DIRS[dir].dr;
    const c = player.c + DIRS[dir].dc;
    if (!inBounds(r, c) || hasRock(r, c)) return false;
    Object.assign(player, { r, c });
    grid[r][c] = true;
    if (moles.some((m) => isAt(m, player))) loseLife('mole');
    return true;
}

/** A direction has just been pressed. It counts at once, or as soon as the last step is done. */
function press(dir) {
    if (!canAct()) return;
    queued = dir;
    if (moveIn <= 0) takeStep();
}

function takeStep() {
    const dir = queued || heading;
    queued = null;
    if (!dir) return;
    movePlayer(dir);
    moveIn = PLAYER_STEP_MS;
}

/** One puff of the bellows. Returns whether it reached a mole. */
function pump() {
    if (!canAct()) return false;
    pumpIn = PUMP_MS;
    const { dr, dc } = DIRS[player.dir];
    const cells = [];
    let mole = null;
    for (let i = 1; i <= REACH && !mole; i++) {
        const cell = { r: player.r + dr * i, c: player.c + dc * i };
        if (!isOpen(cell.r, cell.c)) break;
        cells.push(cell);
        mole = moles.filter((m) => isAt(m, cell)).sort((a, b) => b.puff - a.puff)[0];
    }
    gust = { r: player.r, c: player.c, dir: player.dir, cells, at: clock };
    if (!mole) return false;
    mole.puff += 1;
    mole.pumpedAt = clock;
    if (mole.puff >= PUFFS) removeMoles([mole], PUFF_POINTS, 'float');
    return true;
}

function removeMoles(gone, points, kind) {
    if (!gone.length) return;
    moles = moles.filter((m) => !gone.includes(m));
    for (const { r, c } of gone) events.push({ kind, r, c, text: `+${points}`, at: clock });
    score += points * gone.length;
    updateHud();
    if (!moles.length) finishGround();
}

// ---------------------------------------------------------------------------
// Moles
// ---------------------------------------------------------------------------

/** How many steps every cell is from the digger, going only by cells that `way` allows; Infinity where there is no way. */
function stepsFrom(way) {
    const dist = grid.map((row) => row.map(() => Infinity));
    dist[player.r][player.c] = 0;
    const queue = [player];
    for (const { r, c } of queue) { // grows as it goes
        for (const { dr, dc } of WAYS) {
            const cell = { r: r + dr, c: c + dc };
            if (!inBounds(cell.r, cell.c) || !way(cell.r, cell.c) || dist[cell.r][cell.c] < Infinity) continue;
            dist[cell.r][cell.c] = dist[r][c] + 1;
            queue.push(cell);
        }
    }
    return dist;
}

/** The neighbour of a cell with the fewest steps to go, or null if there is no way from any. */
function nextCell({ r, c }, dist) {
    let found = null;
    let least = Infinity;
    for (const { dr, dc } of WAYS) {
        const cell = { r: r + dr, c: c + dc };
        if (!inBounds(cell.r, cell.c) || dist[cell.r][cell.c] >= least) continue;
        least = dist[cell.r][cell.c];
        found = cell;
    }
    return found;
}

function moveMoles() {
    const byTunnel = stepsFrom(isOpen);
    const throughEarth = stepsFrom((r, c) => !hasRock(r, c));
    for (const m of moles) {
        if (m.puff > 0) continue;
        let to = nextCell(m, byTunnel);
        if (to) {
            m.shut = 0;
        } else {
            m.shut += ground.pace;
            if (m.shut < ground.patience) continue;
            m.shut = 0;
            to = nextCell(m, throughEarth);
        }
        if (to) Object.assign(m, to);
        if (isAt(m, player)) {
            loseLife('mole');
            return;
        }
    }
}

function shrinkMoles() {
    for (const m of moles) {
        if (m.puff > 0 && clock - m.pumpedAt >= DEFLATE_MS) {
            m.puff -= 1;
            m.pumpedAt = clock;
        }
    }
}

// ---------------------------------------------------------------------------
// Rocks
// ---------------------------------------------------------------------------

function moveRock(rock, ms) {
    const below = { r: rock.r + 1, c: rock.c };
    const free = isOpen(below.r, below.c);
    if (!rock.loose) {
        if (!free) return;
        rock.loose = true;
        rock.wait = ROCK_LOOSE_MS;
    }
    rock.wait -= ms;
    if (rock.wait > 0) return;
    if (!free) { // it has come to rest
        if (rock.falling) {
            rocks = rocks.filter((k) => k !== rock);
            events.push({ kind: 'break', r: rock.r, c: rock.c, at: clock });
        } else {
            rock.loose = false;
        }
        return;
    }
    rock.falling = true;
    rock.wait += ROCK_FALL_MS;
    grid[rock.r][rock.c] = true;
    rock.r = below.r;
    removeMoles(moles.filter((m) => isAt(m, rock)), ROCK_POINTS, 'bowl');
    // The last mole gone, the ground is finished, and the digger is let off.
    if (canAct() && isAt(player, rock)) loseLife('rock');
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

function tick(ms) {
    clock += ms;
    if (caught) {
        caught = Math.max(0, caught - ms);
        if (!caught) afterCaught();
        return;
    }
    moveIn -= ms;
    if (moveIn <= 0) takeStep();
    if (pumping && canAct()) {
        pumpIn -= ms;
        if (pumpIn <= 0) pump();
    }
    for (const rock of rocks) if (canAct()) moveRock(rock, ms);
    if (!canAct()) return;
    moleIn -= ms;
    if (moleIn <= 0) {
        moleIn += ground.pace;
        moveMoles();
    }
    shrinkMoles();
    if (gust && clock - gust.at >= GUST_MS) gust = null;
}

let owed = 0; // time not yet played, less than one tick

function step(ms) {
    if (state !== 'running') return;
    owed += ms;
    while (owed >= TICK_MS && state === 'running') {
        owed -= TICK_MS;
        tick(TICK_MS);
    }
    if (state !== 'running') owed = 0;
}

loadGround(reached);
