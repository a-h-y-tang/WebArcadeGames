// Led to Water: the journey. All the state is here; draw.js shows it, and ui.js
// turns presses into the calls below.

const HINT_MOVES = 3; // what a hint costs

let state = 'idle';   // idle, playing, paused, cleared (between stalls) or over
let won = false;      // over, by finishing the twelfth stall
let level = 1;
let score = 0;
let earned = 0;       // what the last stall paid
enterEndedJourney();
let best = loadBest();
let reached = loadReached();

let board = '';       // see board.js
let aim = 0;
let moves = 0;        // spent, plus one for each move in the trail
let spent = 0;        // on hints, and before a journey was taken up again
let trail = [];       // the moves so far: { id, board }, with the board each began from
let dropped = null;   // { board, spent, trail } as it was before starting over
let picked = null;    // the piece the arrow keys and the next click move
let way = null;       // the shortest way out from here, if it is known
let hint = null;      // the move just shown: the first of that way

// ---------------------------------------------------------------------------
// A journey
// ---------------------------------------------------------------------------

/** What stall `n` pays at the most. Later stalls are harder, so they pay more. */
function worthOf(n) {
    return 100 * n;
}

/** Full pay for the aim or fewer, then in proportion, down to a quarter. */
function pointsFor(n, taken, target) {
    return Math.round(worthOf(n) * Math.max(0.25, Math.min(1, target / taken)));
}

const planOf = (n) => STALLS[n - 1].plan.join('');

function setBoard(next, counted = 0) {
    board = next;
    spent = counted;
    trail = [];
    way = hint = picked = dropped = null;
    placePieces();
}

function setOut(n) {
    level = n;
    aim = STALLS[n - 1].aim;
    setBoard(planOf(n));
}

function begin() {
    state = 'playing';
    changed();
    hideOverlay();
}

function startJourney(n) {
    score = 0;
    won = false;
    setOut(n);
    begin();
}

/** Goes on with a saved journey. A board that does not fit its stall is set out afresh. */
function resumeJourney(saved) {
    score = saved.score;
    won = false;
    setOut(saved.stall);
    if (fits(saved)) setBoard(saved.board, saved.moves);
    begin();
}

/** Could this board have come from the plan of its stall? */
function fits(saved) {
    if (typeof saved.board !== 'string' || !isCount(saved.moves)) return false;
    const plan = planOf(saved.stall);
    const inOrder = (cells) => [...cells].sort().join('');
    const sizes = (cells) => piecesOf(cells).map(({ id, w, h }) => id + w + h).sort().join();
    return inOrder(saved.board) === inOrder(plan)
        && sizes(saved.board) === sizes(plan)
        && [...plan].every((mark, i) => (mark === POST) === (saved.board[i] === POST))
        && !isOut(saved.board) && solve(saved.board) !== null;
}

/** Undo can still bring back what this gives up. */
function startOver() {
    if (state !== 'playing') return;
    const before = trail.length || spent ? { board, spent, trail } : dropped;
    setOut(level);
    dropped = before;
    changed();
}

function finishStall() {
    earned = pointsFor(level, moves, aim);
    score += earned;
    picked = null;
    if (level === STALLS.length) {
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

function nextStall() {
    setOut(level + 1);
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
    moves = spent + trail.length;
    if (state === 'over') store.set(JOURNEY_KEY, JSON.stringify({ stall: level, score, ended: true }));
    else if (state === 'cleared') store.set(JOURNEY_KEY, JSON.stringify({ stall: level + 1, score }));
    else store.set(JOURNEY_KEY, JSON.stringify({ stall: level, score, board, moves }));
    updateHud();
}

// ---------------------------------------------------------------------------
// Moving pieces
// ---------------------------------------------------------------------------

/**
 * Slides a piece one cell. Says whether it could. One piece going on, any distance
 * and round any corner, is one move, and if it comes back to where it began it has
 * not moved at all.
 */
function slidePiece(id, dir) {
    if (state !== 'playing') return false;
    const next = slide(board, id, dir);
    if (!next) return false;

    const last = trail[trail.length - 1];
    if (!last || last.id !== id) trail.push({ id, board });
    else if (last.board === next) trail.pop();

    board = next;
    picked = id;
    // A piece on its way can still get to where the hint sends it.
    if (!way || !way.length || way[0].id !== id) way = hint = null;
    else if (way[0].board === board) {
        way = way.slice(1);
        hint = null;
    }

    walkTo(id);
    if (isOut(board)) {
        moves = spent + trail.length;
        finishStall();
    } else changed();
    return true;
}

function pickUp(id) {
    picked = id;
    redraw();
}

/** The next piece that can move, or with -1 the one before. */
function pickNext(by = 1) {
    if (state !== 'playing') return;
    const free = piecesOf(board).map((p) => p.id).filter((id) => waysOf(board, id).length);
    const at = free.indexOf(picked);
    const next = at < 0 ? (by > 0 ? 0 : free.length - 1) : (at + by + free.length) % free.length;
    if (free.length) pickUp(free[next]);
    tellPicked();
}

/** A press on a piece picks it up; one on clear floor sends the piece in hand there. */
function tapCell(cell) {
    if (state !== 'playing') return;
    const id = board[cell];
    if (isPiece(id)) {
        pickUp(id);
        const ways = waysOf(board, id);
        if (ways.length === 1) slidePiece(id, ways[0]); // there is nothing to choose
        return;
    }
    if (!picked) return;
    const mover = picked;
    const place = reach(board, mover).find((p) => p.board[cell] === mover);
    if (place) for (const dir of place.path) slidePiece(mover, dir);
}

function arrow(dir) {
    if (state !== 'playing') return;
    if (!picked) pickNext();
    else if (slidePiece(picked, dir) && state === 'playing') tellPicked();
}

/** Takes the last move back, whole, or a start over. What hints cost stays spent. */
function undo() {
    if (state !== 'playing') return;
    if (trail.length) {
        const last = trail.pop();
        board = last.board;
        picked = last.id;
        way = hint = null;
        walkTo(last.id);
    } else if (dropped) {
        const before = dropped;
        setBoard(before.board, before.spent);
        trail = before.trail;
    }
    changed();
}

/** Shows the next move of the shortest way. Asking again before it is made is free. */
function askHint() {
    if (state !== 'playing' || hint) return;
    if (!way) way = solve(board);
    if (!way || !way.length) return;
    [hint] = way;
    picked = hint.id;
    spent += HINT_MOVES;
    changed();
    tellHint();
}
