// Pitch the Camp: the journey. All the state is here; draw.js shows it, and ui.js
// turns presses into the calls below.

const HINT_MOVES = 3;  // what asking Hobab costs
const LEAST_AIM = 4;   // a camp that takes fewer slides than this is mixed again

let random = Math.random; // the tests put a seeded one here

let state = 'idle';    // idle, playing, paused, cleared (between camps) or over
let won = false;       // over, by finishing the twelfth camp
let level = 1;
let score = 0;
let earned = 0;        // what the last camp paid
enterEndedJourney();
let best = loadBest();
let reached = loadReached();

let camp = null;       // the shape and the finished board: see makeCamp()
let board = [];
let active = 0;        // the gap the arrow keys fill
let moves = 0;
let aim = 0;           // how many slides Hobab would take
let way = null;        // his way from here, if it is known
let hint = null;       // the slide he has just shown
let lastPush = null;   // { dir, from } of the last slide

// ---------------------------------------------------------------------------
// A journey
// ---------------------------------------------------------------------------

/** What camp `n` pays at the most. Later camps are harder, so they pay more. */
function worthOf(n) {
    return 100 * n;
}

/** Full pay for Hobab's number of moves or fewer, then in proportion, down to a quarter. */
function pointsFor(n, taken, target) {
    return Math.round(worthOf(n) * Math.max(0.25, Math.min(1, target / taken)));
}

function goTo(n) {
    level = n;
    camp = makeCamp(CAMPS[n - 1]);
}

/** Puts camp `n` in place, mixed up and ready. */
function pitch(n) {
    goTo(n);
    do {
        board = mixUp(camp, CAMPS[n - 1].mix, random);
        way = solve(camp, board);
    } while (!way || way.length < LEAST_AIM);
    aim = way.length;
    moves = 0;
    settleBoard();
}

function settleBoard() {
    active = board.indexOf(GAP);
    hint = null;
    lastPush = null;
}

function begin() {
    state = 'playing';
    changed();
    hideOverlay();
}

function startJourney(n) {
    score = 0;
    won = false;
    pitch(n);
    begin();
}

/** Goes on with a saved journey. A board that does not fit its camp is mixed afresh. */
function resumeJourney(saved) {
    goTo(saved.camp);
    score = saved.score;
    won = false;
    if (fits(saved)) {
        ({ board, moves, aim } = saved);
        way = null;
        settleBoard();
    } else {
        pitch(level);
    }
    begin();
}

function fits(saved) {
    const inOrder = (cells) => [...cells].sort((a, b) => a - b).join();
    return Array.isArray(saved.board) && saved.board.every(Number.isInteger)
        && inOrder(saved.board) === inOrder(camp.goal)
        && camp.goal.every((v, i) => (v === WALL) === (saved.board[i] === WALL))
        && !isPitched(camp, saved.board) && canFinish(camp, saved.board)
        && isCount(saved.moves) && isCount(saved.aim) && saved.aim >= 1;
}

/** Stirs the same camp up again, and counts from nothing. */
function mixAgain() {
    if (state !== 'playing') return;
    pitch(level);
    changed();
}

function finishCamp() {
    earned = pointsFor(level, moves, aim);
    score += earned;
    if (level === CAMPS.length) {
        won = true;
        endJourney();
        return;
    }
    state = 'cleared';
    reached = Math.max(loadReached(), level + 1); // another tab may have gone further
    store.set(REACHED_KEY, reached);
    changed();
    showScreen('cleared');
}

function nextCamp() {
    pitch(level + 1);
    begin();
}

function endJourney() {
    state = 'over';
    changed();
    showScreen(won ? 'won' : 'over');
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideOverlay();
}

/** After anything that counts: the figures are redrawn, and the journey is saved as it stands. */
function changed() {
    if (state === 'over') store.set(JOURNEY_KEY, JSON.stringify({ camp: level, score, ended: true }));
    else if (state === 'cleared') store.set(JOURNEY_KEY, JSON.stringify({ camp: level + 1, score }));
    else store.set(JOURNEY_KEY, JSON.stringify({ camp: level, score, board, moves, aim }));
    updateHud();
}

// ---------------------------------------------------------------------------
// Sliding
// ---------------------------------------------------------------------------

/** Pushes the tent in cell `from`, and any between it and the gap. Says whether it could. */
function pushTent(from, dir) {
    if (state !== 'playing') return false;
    const gap = gapFrom(camp, board, from, dir);
    if (gap < 0) return false;

    // Filling the gap the last slide left, the same way, is that same line moving on:
    // one move, as it is when the line is pushed all at once.
    const goesOn = lastPush && lastPush.dir === dir && lastPush.from === gap;
    if (!goesOn) moves++;
    lastPush = { dir, from };

    const [advice] = way || [];
    if (!advice || !isPartOf(advice, from, dir, gap)) way = null;
    else if (advice.from === from) way = way.slice(1);
    // Otherwise only some of the line has gone, and the advice still stands.
    if (!way || way[0] !== advice) hint = null;

    const before = board;
    board = push(camp, board, from, dir);
    active = from;
    showSlide(before, dir);
    if (isPitched(camp, board)) finishCamp();
    else changed();
    return true;
}

/** Is this push the one advised, or the front of the same line? */
function isPartOf(advice, from, dir, gap) {
    if (advice.dir !== dir) return false;
    for (let at = advice.from; at >= 0 && at !== gap; at = camp.next[dir][at]) {
        if (at === from) return true;
    }
    return false;
}

/** A press on a cell: its tent goes to the nearest gap in line with it. */
function tap(cell) {
    const steps = (dir) => {
        const gap = gapFrom(camp, board, cell, dir);
        return gap < 0 ? Infinity : Math.abs(gap - cell) / (dir === 'up' || dir === 'down' ? camp.cols : 1);
    };
    const [dir] = [...DIRS].sort((a, b) => steps(a) - steps(b));
    return pushTent(cell, dir);
}

/** An arrow key: the tent beside the active gap goes that way into it. */
function arrow(dir) {
    if (state !== 'playing') return;
    const beside = camp.next[OPPOSITE[dir]][active];
    if (beside >= 0 && board[beside] === GAP) chooseGap(beside);
    else if (beside >= 0) pushTent(beside, dir);
}

function chooseGap(cell) {
    active = cell;
    lastPush = null;
    redraw();
}

function nextGap() {
    if (state !== 'playing') return;
    const later = board.indexOf(GAP, active + 1);
    chooseGap(later < 0 ? board.indexOf(GAP) : later);
}

/** Hobab shows the next slide. Asking again before it is made is free. */
function askHobab() {
    if (state !== 'playing' || hint) return;
    if (!way) way = solve(camp, board);
    if (!way) return;
    [hint] = way;
    moves += HINT_MOVES;
    changed();
}
