// Hand to the Plough: the rules. Every team ploughs on, one square to a stride,
// and none can stop or turn back. A team is stopped by the edge of the field, by
// ground already ploughed and by whatever stands in the way. The last team going
// has the round; three rounds win the field.
//
// Nothing here draws. ui.js calls step(ms); this calls showScreen, hideOverlay
// and updateHud, which are in ui.js.

const COLS = 30;
const ROWS = 30;
const EMPTY = 0; // in `ground`; a ploughed square holds the number of its team
const BLOCK = 9;

const DIRS = {
    up: { dx: 0, dy: -1 },
    down: { dx: 0, dy: 1 },
    left: { dx: -1, dy: 0 },
    right: { dx: 1, dy: 0 },
};

const ROUNDS = 3;
const ROUND_POINTS = 100;
const CLEAN_POINTS = 150; // a field won without losing a round
const READY_MS = 900;     // the count before a round
const DONE_MS = 1300;     // the look at how it ended
const MAX_TURNS = 2;      // presses that can wait their turn

/** Where teams start: yours, then the neighbours, by how many there are. */
const HOME = [5, 15, DIRS.right];
const STARTS = [
    [[24, 15, DIRS.left]],
    [[24, 9, DIRS.left], [24, 20, DIRS.left]],
    [[24, 15, DIRS.left], [15, 4, DIRS.down], [14, 25, DIRS.up]],
];

let state = 'idle';  // idle, playing, paused, cleared or over
let phase = 'ready'; // in play: ready, go, or done
let won = false;     // the last field is won
let level = 1;
let score = 0;
let rounds = { yours: 0, theirs: 0 };
let lastRound = '';  // yours, theirs or nobody
let run = 0;         // rounds won in a row
let bestRun = loadBestRun();
let best = loadBest();
let reached = loadReached();
let ground = [];
let teams = [];      // yours is the first
let turns = [];      // turns asked for and not yet made
let clock = 0;       // ms into this stride, or this phase
let hold = 0;        // ms still to count after a pause, before play goes on

const field = () => FIELDS[level - 1];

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

const isOpen = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && ground[y][x] === EMPTY;
const canGo = (team, d) => isOpen(team.x + d.dx, team.y + d.dy);

/** Everything standing in a field, both halves: { kind, x, y, w, h }. */
function thingsIn({ lay }) {
    return lay.flatMap(([kind, x, y, w, h]) => {
        const there = COLS - x - w;
        const sides = there === x ? [x] : [x, there];
        return sides.map((side) => ({ kind, x: side, y, w, h }));
    });
}

function newRound() {
    ground = Array.from({ length: ROWS }, () => new Array(COLS).fill(EMPTY));
    for (const { x, y, w, h } of thingsIn(field())) {
        for (let row = y; row < y + h; row++) ground[row].fill(BLOCK, x, x + w);
    }
    teams = [HOME, ...STARTS[field().neighbours - 1]].map(([x, y, dir], i) => {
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

const turnLeft = (d) => Object.values(DIRS).find((o) => o.dx === d.dy && o.dy === -d.dx);
const turnRight = (d) => Object.values(DIRS).find((o) => o.dx === -d.dy && o.dy === d.dx);

/**
 * Asks for a turn. Going back, or the way the team goes already, is no turn. The
 * opposite of a turn not made yet takes its place, so a wrong press can be put right.
 */
function steer(dir) {
    if (state !== 'playing' || phase === 'done') return;
    const waiting = turns.length > 0;
    const facing = waiting ? turns[turns.length - 1] : teams[0].dir;
    const alike = dir.dx * facing.dx + dir.dy * facing.dy; // 1 the same way, -1 opposite
    if (alike < 0 && waiting) turns[turns.length - 1] = dir;
    else if (alike === 0 && turns.length < MAX_TURNS) turns.push(dir);
}

/** The ways a team can go without being stopped, straight on first. */
const waysOn = (team) => [team.dir, turnLeft(team.dir), turnRight(team.dir)].filter((d) => canGo(team, d));

/**
 * How much ground a team would reach before any other, if it went this way: every
 * team spreads out one square at a time until they meet. Between equals, keeping
 * to an edge or a furrow is better, as it wastes less.
 */
function roomFor(team, dir) {
    const start = [team.x + dir.dx, team.y + dir.dy];
    const taken = new Set([start[1] * COLS + start[0]]);
    const queue = teams.filter((t) => t.going && t !== team).map((t) => [t.x, t.y, false]);
    queue.push([...start, true]);
    let mine = 0;
    for (const [x, y, own] of queue) {
        if (own) mine += 1;
        for (const { dx, dy } of Object.values(DIRS)) {
            const key = (y + dy) * COLS + x + dx;
            if (!isOpen(x + dx, y + dy) || taken.has(key)) continue;
            taken.add(key);
            queue.push([x + dx, y + dy, own]);
        }
    }
    const edges = Object.values(DIRS).filter((d) => !isOpen(start[0] + d.dx, start[1] + d.dy)).length;
    return mine + edges / 10;
}

/** Which way a neighbour goes next. */
function think(team) {
    const ways = waysOn(team);
    if (ways.length < 2) return ways[0] || team.dir;
    if (random() < field().stray) return ways[Math.floor(random() * ways.length)];
    if (random() >= field().care) return ways[0];
    return ways.map((dir) => ({ dir, room: roomFor(team, dir) }))
        .reduce((a, b) => (b.room > a.room ? b : a)).dir;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

/** How long until the next stride, or the next phase. */
const span = () => ({ ready: READY_MS, go: field().pace, done: DONE_MS }[phase]);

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

/** Every team still going moves one square, all at the same moment. */
function stride() {
    const [you, ...neighbours] = teams;
    for (const t of neighbours) if (t.going) t.dir = think(t); // before you turn: nobody sees it coming
    if (turns.length) you.dir = turns.shift();

    const moves = teams.filter((t) => t.going).map((t) => ({ t, x: t.x + t.dir.dx, y: t.y + t.dir.dy }));
    const stopped = moves.filter((m) => !isOpen(m.x, m.y)
        || moves.some((o) => o !== m && o.x === m.x && o.y === m.y));
    for (const { t } of stopped) t.going = false;
    for (const { t, x, y } of moves) {
        if (!t.going) continue;
        Object.assign(t, { x, y });
        t.path.push([x, y]);
        ground[y][x] = t.id;
    }
    if (!you.going || !neighbours.some((t) => t.going)) endRound();
}

// ---------------------------------------------------------------------------
// Rounds, fields and the end
// ---------------------------------------------------------------------------

function endRound() {
    const [you, ...neighbours] = teams;
    if (you.going) {
        lastRound = 'yours';
        rounds.yours += 1;
        score += ROUND_POINTS + you.path.length;
        run += 1;
        // Read again first: another tab may have done better since.
        bestRun = Math.max(run, loadBestRun());
        store.set(RUN_KEY, bestRun);
        if (rounds.yours >= ROUNDS) winField();
    } else if (neighbours.some((t) => t.going)) {
        lastRound = 'theirs';
        rounds.theirs += 1;
        run = 0;
    } else {
        lastRound = 'nobody'; // all stopped together: it is ploughed again
    }
    turns = [];
    phase = 'done';
    clock = 0;
    updateHud();
}

/** Counted as soon as the last round is won, in case the page closes before the card. */
function winField() {
    if (rounds.theirs === 0) score += CLEAN_POINTS;
    reached = Math.max(loadReached(), Math.min(level + 1, FIELDS.length));
    store.set(REACHED_KEY, reached);
}

function nextRound() {
    if (rounds.yours >= ROUNDS) clearField();
    else if (rounds.theirs >= ROUNDS) endGame(false);
    else newRound();
    updateHud();
}

function openField(n) {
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
    run = 0;
    openField(n);
    beginPlay();
}

function nextField() {
    openField(level + 1);
    beginPlay();
}

function clearField() {
    if (level === FIELDS.length) {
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
