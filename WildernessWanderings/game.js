// Wilderness Wanderings: the rules. The state is in plain top-level variables, so
// draw.js and ui.js can read it and the tests can set it up. Nothing here touches the
// page: it calls updateHud(), say(), showScreen() and hideOverlay() in ui.js.

const START_TRIES = 3;
const STEP = 0.1;         // seconds a cell, walking on
const HOLD_DELAY = 0.2;   // how long a key is held before it walks on
const PILLAR_COST = 5;    // seconds
const PILLAR_REACH = 12;  // steps it marks
const WELL_SECONDS = 10;
const SIGHT = 2.3;        // cells lit at night

const CAMP_POINTS = 100;
const SECOND_POINTS = 2;
const BREAD_POINTS = 20;
const ALL_BREAD_POINTS = 50;

let state = 'idle'; // idle | playing | paused | lost | arrived | over
let won = false;
let level = 1;
let score = 0;
let campScore = 0;  // the score when this camp's journey began
let tries = START_TRIES;
let best = loadBest();
let reached = loadReached();

let maze, COLS, ROWS, player, exit;
let things = [];       // { kind: 'bread' | 'well' | 'standard', name?, x, y, taken }
let timeLimit = 0;
let timeLeft = 0;
let daylightPoints = 0; // what the last camp paid for the time left
let seen = new Set();  // cells seen so far, by cellId(): used at night
let trail = [];        // the cells the pillar has marked
let footsteps = [];    // the last few cells walked, for those who follow

let held = [];         // ways held down, the newest last
let running = null;    // { way, next }: a run down a passage, and the turn asked for
let walkTimer = 0;     // seconds until the next step may be taken

const stage = () => STAGES[level - 1];
const cellId = (x, y) => y * COLS + x;
const isAt = (a, b) => a.x === b.x && a.y === b.y;
const toFind = (kind) => things.filter((t) => t.kind === kind && !t.taken);

// ---------------------------------------------------------------------------
// Setting out
// ---------------------------------------------------------------------------

/** A day long enough to look about: it allows for the size of the maze and for its route. */
const dayLength = (cols, route) => Math.round(6 + cols * 0.9 + route * 0.35);

function loadStage(n) {
    level = n;
    const { size, loops, bread, wells = 0, standards } = stage();
    COLS = size;
    ROWS = size;
    maze = makeMaze(COLS, ROWS, loops);
    exit = { x: COLS - 1, y: ROWS - 1 };

    const kinds = [
        ...(standards ? STANDARDS.map((name) => ({ kind: 'standard', name })) : []),
        ...Array(wells).fill({ kind: 'well' }),
        ...Array(bread).fill({ kind: 'bread' }),
    ];
    // Dead ends first, to be worth looking into; then anywhere.
    const start = { x: 0, y: 0 };
    const all = maze.flatMap((row, y) => row.map((_, x) => ({ x, y })));
    const ends = deadEnds(maze);
    const places = [...shuffle(ends), ...shuffle(all.filter((c) => !ends.some((e) => isAt(c, e))))]
        .filter((c) => !isAt(c, start) && !isAt(c, exit));
    things = kinds.map((thing, i) => ({ ...thing, ...places[i] }));

    setOut();
    timeLimit = dayLength(COLS, solvePath().length);
    timeLeft = timeLimit;
}

/** Puts the company at the start of the maze in hand, with nothing yet found. */
function setOut() {
    player = { x: 0, y: 0 };
    for (const t of things) t.taken = false;
    timeLeft = timeLimit;
    seen = new Set();
    trail = [];
    footsteps = [];
    standStill();
    look();
}

function startGame(n = 1) {
    score = 0;
    tries = START_TRIES;
    won = false;
    beginStage(n);
}

function beginStage(n) {
    loadStage(n);
    campScore = score;
    play();
}

const nextStage = () => beginStage(level + 1);

function retryStage() {
    score = campScore;
    setOut();
    play();
}

function play() {
    state = 'playing';
    updateHud();
    say(`${level}. ${stage().name}${stage().standards ? ': 4 flags to find' : ''}`);
    hideOverlay();
}

// ---------------------------------------------------------------------------
// Walking
// ---------------------------------------------------------------------------

const canMove = (from, way) => !maze[from.y][from.x].walls[MOVES[way].wall];

/** One step. Returns whether there was a way. */
function movePlayer(way) {
    if (state !== 'playing' || !MOVES[way] || !canMove(player, way)) return false;
    footsteps = [player, ...footsteps].slice(0, 2);
    player = cellBeside(player, way);
    if (trail.length) {
        if (isAt(player, trail[0])) trail.shift();
        else trail = [];
    }
    look();
    const found = things.find((t) => !t.taken && isAt(t, player));
    if (found) take(found);
    if (isAt(player, exit)) reachCamp();
    updateHud();
    return true;
}

function look() {
    const r = Math.floor(SIGHT);
    for (let y = Math.max(0, player.y - r); y <= Math.min(ROWS - 1, player.y + r); y++) {
        for (let x = Math.max(0, player.x - r); x <= Math.min(COLS - 1, player.x + r); x++) {
            if (Math.hypot(x - player.x, y - player.y) <= SIGHT) seen.add(cellId(x, y));
        }
    }
}

function take(thing) {
    thing.taken = true;
    if (thing.kind === 'well') {
        timeLeft += WELL_SECONDS;
        say(`A well! ${WELL_SECONDS} seconds more`);
    } else if (thing.kind === 'standard') {
        const left = toFind('standard').length;
        say(`The flag of ${thing.name}! ${left ? `${left} to find` : 'Now to the camp'}`);
    } else {
        const all = !toFind('bread').length;
        score += BREAD_POINTS + (all ? ALL_BREAD_POINTS : 0);
        say(all ? `All the bread gathered! +${BREAD_POINTS + ALL_BREAD_POINTS}` : `Bread +${BREAD_POINTS}`);
    }
}

/** A key goes down: one step now, and more if it is held. */
function press(way) {
    running = null;
    if (!held.includes(way)) held.push(way);
    if (movePlayer(way)) walkTimer = HOLD_DELAY;
}

function release(way) {
    held = held.filter((h) => h !== way);
}

function standStill() {
    held = [];
    running = null;
    walkTimer = 0;
}

/** A swipe: along the passage to the next choice. Asked for on the run, it can wait. */
function run(way) {
    if (state !== 'playing') return;
    if (movePlayer(way)) {
        if (state !== 'playing') return; // that was the camp
        running = { way, next: null };
        walkTimer = STEP;
    } else if (running) {
        running.next = way;
    }
}

/** The way a run goes on from here, or null where it stops. */
function runOnward() {
    const { way, next } = running;
    if (next && canMove(player, next)) {
        running.next = null;
        return next;
    }
    if (isAt(player, exit)) return null;
    const onward = waysFrom(maze, player).filter((w) => w !== OPPOSITE[way]);
    return onward.length === 1 ? onward[0] : null;
}

function walkOn() {
    if (running) {
        const way = runOnward();
        if (way) running.way = way;
        else running = null;
        return way !== null && movePlayer(way);
    }
    return [...held].reverse().some(movePlayer); // the newest way that is open
}

// ---------------------------------------------------------------------------
// Finding the way
// ---------------------------------------------------------------------------

/** The route from a cell to the nearest standard not yet found, or else to the camp. */
function nextLeg(from, standards) {
    if (!standards.length) return { target: exit, route: routeBetween(maze, from, exit) };
    const steps = distances(maze, from);
    const target = standards.reduce((a, b) => (steps[b.y][b.x] < steps[a.y][a.x] ? b : a));
    return { target, route: routeBetween(maze, from, target) };
}

/** A whole route to the camp by way of the standards still to be found, as a list of ways. */
function solvePath() {
    const route = [];
    let from = player;
    let left = toFind('standard');
    for (;;) {
        const leg = nextLeg(from, left);
        route.push(...leg.route);
        if (leg.target === exit) return route;
        from = leg.target;
        left = left.filter((t) => t !== leg.target);
    }
}

/** Waits for the pillar to go ahead, and marks where it went. */
function askPillar() {
    if (state !== 'playing' || trail.length) return;
    if (timeLeft <= PILLAR_COST) {
        say('There is no time to wait');
        return;
    }
    timeLeft -= PILLAR_COST;
    running = null;
    let here = player;
    trail = nextLeg(player, toFind('standard')).route.slice(0, PILLAR_REACH).map((way) => {
        here = cellBeside(here, way);
        return here;
    });
    say(`The pillar goes before you: ${PILLAR_COST} seconds`);
    updateHud();
}

// ---------------------------------------------------------------------------
// Camps, tries and the end
// ---------------------------------------------------------------------------

/** Whether the company stands in the camp, with nothing left to find. */
const atCamp = () => isAt(player, exit) && !toFind('standard').length;

function reachCamp() {
    const left = toFind('standard').length;
    if (left) {
        say(`Not yet: ${left} ${left === 1 ? 'flag' : 'flags'} still to find`);
        return;
    }
    daylightPoints = Math.floor(timeLeft) * SECOND_POINTS;
    score += CAMP_POINTS + daylightPoints;
    if (level === STAGES.length) {
        won = true;
        endGame();
        return;
    }
    state = 'arrived';
    standStill();
    keepBest();
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    showScreen('arrived');
}

function timeUp() {
    tries--;
    if (tries <= 0) {
        endGame();
        return;
    }
    state = 'lost';
    standStill();
    updateHud();
    showScreen('lost');
}

function endGame() {
    state = 'over';
    standStill();
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    standStill();
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideOverlay();
}

/** Moves the clock on. */
function step(dt) {
    if (state !== 'playing') return;
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft === 0) {
        timeUp();
        return;
    }
    walkTimer -= dt;
    while (walkTimer <= 0) {
        if (!walkOn() || state !== 'playing') {
            walkTimer = 0; // a way that opens is taken at once
            break;
        }
        walkTimer += STEP;
    }
    updateHud();
}

loadStage(1);
