// Pleasant Places: the rules. You and your neighbour each lay a measuring line, one
// square to a stride, and neither can stop or turn back. The edge of the land, any
// line already laid and whatever stands in the way stop you. The last one walking
// has the round; three rounds win the place.
//
// Nothing here draws. ui.js calls step(ms); this calls showScreen, hideOverlay
// and updateHud, which are in ui.js.

const COLS = 40;
const ROWS = 40;
const EMPTY = 0; // in `ground`; a square with a line on it holds the number of its walker
const BLOCK = 9;

const DIRS = {
    up: { dx: 0, dy: -1 },
    down: { dx: 0, dy: 1 },
    left: { dx: -1, dy: 0 },
    right: { dx: 1, dy: 0 },
};
const EVERY_WAY = Object.values(DIRS);

const ROUNDS = 3;
const ROUND_POINTS = 100;
const CLEAN_POINTS = 150; // a place won without losing a round
const READY_MS = 900;     // the count before a round
const DONE_MS = 1300;     // the look at how it ended
const MAX_TURNS = 2;      // presses that can wait their turn

/** Where each starts: you, then your neighbour. */
const STARTS = [[5, 20, DIRS.right], [34, 20, DIRS.left]];

let state = 'idle';  // idle, playing, paused, cleared or over
let phase = 'ready'; // in play: ready, go, or done
let won = false;     // the last place is won
let level = 1;
let score = 0;
let rounds = { yours: 0, theirs: 0 };
let lastRound = '';  // yours, theirs or nobody
let roundsWon = 0;   // in this game
let mostRounds = loadMostRounds();
let best = loadBest();
let reached = loadReached();
let ground = [];
let walkers = [];    // you, then your neighbour
let turns = [];      // turns asked for and not yet made
let clock = 0;       // ms into this stride, or this phase
let hold = 0;        // ms still to count after a pause, before play goes on

const place = () => PLACES[level - 1];
const you = () => walkers[0];
const rival = () => walkers[1];

// Chance, from a seed, so that a round can be played again exactly.
let seed = 1;
function seedRng(n) { seed = (n % 2147483646) + 1; }
function random() {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
}
seedRng(Date.now());

// ---------------------------------------------------------------------------
// The ground
// ---------------------------------------------------------------------------

const inside = (range, n) => Boolean(range) && n >= range[0] && n <= range[1];
const isOpen = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && ground[y][x] === EMPTY;

/** The square one stride on: across an open side it is at the far edge. */
function ahead(x, y, { dx, dy }) {
    const [nx, ny] = [x + dx, y + dy];
    if ((nx < 0 || nx >= COLS) && inside(place().sides, y)) return [(nx + COLS) % COLS, y];
    if ((ny < 0 || ny >= ROWS) && inside(place().ends, x)) return [x, (ny + ROWS) % ROWS];
    return [nx, ny];
}

const canGo = ({ x, y }, dir) => isOpen(...ahead(x, y, dir));

/** Everything standing in a place, both halves: { kind, x, y, w, h }. */
function thingsIn({ lay }) {
    return lay.flatMap(([kind, x, y, w, h]) => {
        const there = COLS - x - w;
        const sides = there === x ? [x] : [x, there];
        return sides.map((side) => ({ kind, x: side, y, w, h }));
    });
}

function newRound() {
    ground = Array.from({ length: ROWS }, () => new Array(COLS).fill(EMPTY));
    for (const { x, y, w, h } of thingsIn(place())) {
        for (let row = y; row < y + h; row++) ground[row].fill(BLOCK, x, x + w);
    }
    walkers = STARTS.map(([x, y, dir], i) => {
        ground[y][x] = i + 1;
        return { id: i + 1, x, y, dir, going: true, path: [[x, y]] };
    });
    turns = [];
    phase = 'ready';
    clock = 0;
    hold = 0;
}

// ---------------------------------------------------------------------------
// Turning
// ---------------------------------------------------------------------------

const turnLeft = (d) => EVERY_WAY.find((o) => o.dx === d.dy && o.dy === -d.dx);
const turnRight = (d) => EVERY_WAY.find((o) => o.dx === -d.dy && o.dy === d.dx);

/**
 * Asks for a turn. Going back, or the way you go already, is no turn. The opposite
 * of a turn not made yet takes its place, so a wrong press can be put right.
 */
function steer(dir) {
    if (state !== 'playing' || phase === 'done') return;
    const waiting = turns.length > 0;
    const facing = waiting ? turns[turns.length - 1] : you().dir;
    const alike = dir.dx * facing.dx + dir.dy * facing.dy; // 1 the same way, -1 opposite
    if (alike < 0 && waiting) turns[turns.length - 1] = dir;
    else if (alike === 0 && turns.length < MAX_TURNS) turns.push(dir);
}

/** The ways a walker can go without being stopped, straight on first. */
const waysOn = (walker) => [walker.dir, turnLeft(walker.dir), turnRight(walker.dir)].filter((d) => canGo(walker, d));

/**
 * How much ground a walker would reach before the other, if they went this way: both
 * spread out one square at a time until they meet. Between equals, keeping to an
 * edge or a line is better, as it wastes less.
 */
function roomFor(walker, dir) {
    const start = ahead(walker.x, walker.y, dir);
    const taken = new Uint8Array(COLS * ROWS);
    taken[start[1] * COLS + start[0]] = 1;
    const queue = walkers.filter((w) => w !== walker).map((w) => [w.x, w.y, false]);
    queue.push([...start, true]);
    let mine = 0;
    for (const [x, y, own] of queue) {
        if (own) mine += 1;
        for (const d of EVERY_WAY) {
            const [nx, ny] = ahead(x, y, d);
            if (!isOpen(nx, ny) || taken[ny * COLS + nx]) continue;
            taken[ny * COLS + nx] = 1;
            queue.push([nx, ny, own]);
        }
    }
    const edges = EVERY_WAY.filter((d) => !isOpen(...ahead(...start, d))).length;
    return mine + edges / 10;
}

/** Which way your neighbour goes next. */
function think(walker) {
    const ways = waysOn(walker);
    if (ways.length < 2) return ways[0] || walker.dir;
    if (random() < place().stray) return ways[Math.floor(random() * ways.length)];
    if (random() >= place().care) return ways[0];
    return ways.map((dir) => ({ dir, room: roomFor(walker, dir) }))
        .reduce((a, b) => (b.room > a.room ? b : a)).dir;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

/** How long until the next stride, or the next phase. */
const span = () => ({ ready: READY_MS, go: place().pace, done: DONE_MS }[phase]);

/** Moves the game on by this many milliseconds. */
function step(ms) {
    if (state !== 'playing') return;
    const held = Math.min(hold, ms);
    hold -= held;
    if (held && !hold) updateHud();
    clock += ms - held;
    while (state === 'playing' && clock >= span()) {
        clock -= span();
        if (phase === 'go') {
            stride();
        } else if (phase === 'ready') {
            phase = 'go';
            updateHud();
        } else {
            nextRound();
        }
    }
}

/** Both move one square, at the same moment. */
function stride() {
    rival().dir = think(rival()); // before you turn: they do not see it coming
    if (turns.length) you().dir = turns.shift();

    const moves = walkers.map((w) => ahead(w.x, w.y, w.dir));
    const [[ax, ay], [bx, by]] = moves;
    const meet = ax === bx && ay === by;
    walkers.forEach((w, i) => { w.going = isOpen(...moves[i]) && !meet; });
    walkers.forEach((w, i) => {
        if (!w.going) return;
        [w.x, w.y] = moves[i];
        w.path.push(moves[i]);
        ground[w.y][w.x] = w.id;
    });
    if (!walkers.every((w) => w.going)) endRound();
}

// ---------------------------------------------------------------------------
// Rounds, places and the end
// ---------------------------------------------------------------------------

function endRound() {
    if (you().going) {
        lastRound = 'yours';
        rounds.yours += 1;
        roundsWon += 1;
        score += ROUND_POINTS + you().path.length;
        // Read again first: another tab may have done better since.
        mostRounds = Math.max(roundsWon, loadMostRounds());
        store.set(ROUNDS_KEY, mostRounds);
        if (rounds.yours >= ROUNDS) winPlace();
    } else if (rival().going) {
        lastRound = 'theirs';
        rounds.theirs += 1;
    } else {
        lastRound = 'nobody'; // both stopped together: it is walked again
    }
    turns = [];
    phase = 'done';
    clock = 0;
    updateHud();
}

/** Counted as soon as the last round is won, in case the page closes before the card. */
function winPlace() {
    if (rounds.theirs === 0) score += CLEAN_POINTS;
    reached = Math.max(loadReached(), Math.min(level + 1, PLACES.length));
    store.set(REACHED_KEY, reached);
}

function nextRound() {
    if (rounds.yours >= ROUNDS) clearPlace();
    else if (rounds.theirs >= ROUNDS) endGame(false);
    else newRound();
    updateHud();
}

function openPlace(n) {
    level = n;
    rounds = { yours: 0, theirs: 0 };
    newRound();
}

function beginPlay() {
    state = 'playing';
    hideOverlay();
    updateHud();
}

function startGame(n) {
    won = false;
    score = 0;
    roundsWon = 0;
    openPlace(n);
    beginPlay();
}

function nextPlace() {
    openPlace(level + 1);
    beginPlay();
}

function clearPlace() {
    if (level === PLACES.length) {
        endGame(true);
        return;
    }
    state = 'cleared';
    updateHud();
    showScreen('cleared');
}

function endGame(victory) {
    won = victory;
    state = 'over';
    updateHud();
    showScreen(won ? 'won' : 'over');
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    if (phase === 'go') hold = READY_MS;
    else if (phase === 'ready') clock = 0;
    beginPlay();
}
