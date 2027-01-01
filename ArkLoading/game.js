// Ark Loading: the game. All the state is here; draw.js shows it, and ui.js turns
// presses into the calls below.

const HINT_MOVES = 5; // what a hint costs

let state = 'idle';   // idle, playing, paused, cleared (between rooms) or over
let won = false;      // over, by loading the twelfth room
let level = 1;
let score = 0;
let earned = 0;       // what the last room paid
enterEndedGame();
let reached = loadReached();
let fewest = loadFewest();

let room = null;      // see board.js
let position = null;  // { noah, crates }
let aim = 0;
let moves = 0;        // spent, plus one for each step in the trail
let spent = 0;        // on hints
let trail = [];       // the steps so far: { dir, before }, with the position each began from
let dropped = null;   // { position, spent, trail } as it was before a reset
let hint = null;      // the push just shown: { crate, dir }

// ---------------------------------------------------------------------------
// A game
// ---------------------------------------------------------------------------

/** What room `n` pays at the most. Later rooms are harder, so they pay more. */
function worthOf(n) {
    return 100 * n;
}

/** Full pay for the aim or fewer, then in proportion, down to a quarter. */
function pointsFor(n, taken, target) {
    return Math.round(worthOf(n) * Math.max(0.25, Math.min(1, target / taken)));
}

function setPosition(next) {
    position = next;
    spent = 0;
    trail = [];
    dropped = hint = null;
    placeAll();
}

function setOut(n) {
    level = n;
    aim = ROOMS[n - 1].aim;
    room = makeRoom(ROOMS[n - 1].plan);
    setPosition(room.start);
}

function begin() {
    state = 'playing';
    changed();
    hideOverlay();
}

function startGame(n) {
    score = 0;
    won = false;
    setOut(n);
    begin();
}

/** Goes on with a saved game. A path that cannot be walked again is dropped. */
function resumeSaved(saved) {
    score = saved.score;
    won = false;
    setOut(saved.room);
    const walked = isCount(saved.spent) ? retrace(saved.path) : null;
    if (walked) {
        trail = walked.trail;
        position = walked.position;
        spent = saved.spent;
        placeAll();
    }
    begin();
}

/** Walks a saved path from the start of the room, or returns null. */
function retrace(path) {
    if (typeof path !== 'string') return null;
    let at = room.start;
    const steps = [];
    for (const letter of path) {
        const dir = DIRS.find((d) => d[0] === letter);
        const next = dir && stepFrom(room, at, dir);
        if (!next || isLoaded(room, next)) return null;
        steps.push({ dir, before: at });
        at = next;
    }
    return { trail: steps, position: at };
}

/** Undo can still bring back what this gives up. After a room is loaded, it is done again. */
function resetRoom() {
    if (state === 'cleared') {
        score -= earned;
        setOut(level);
        begin();
    } else if (state === 'playing') {
        const before = trail.length || spent ? { position, spent, trail } : dropped;
        setOut(level);
        dropped = before;
        changed();
    }
}

function finishRoom() {
    earned = pointsFor(level, moves, aim);
    score += earned;
    hint = null;
    keepFewest(level, moves);
    fewest = loadFewest();
    if (level === ROOMS.length) {
        won = true;
        endGame();
        return;
    }
    state = 'cleared';
    openRoom(level + 1);
    changed();
    showScreen('cleared');
}

function openRoom(n) {
    reached = Math.max(loadReached(), n); // another tab may have gone further
    store.set(REACHED_KEY, reached);
}

/** On to the next room. One left unfinished pays nothing. */
function nextRoom() {
    if (level === ROOMS.length) return;
    openRoom(level + 1);
    setOut(level + 1);
    begin();
}

function endGame() {
    state = 'over';
    changed();
    showScreen(won ? 'won' : 'over');
}

function pauseGame(name = 'paused') {
    if (state !== 'playing') return;
    state = 'paused';
    showScreen(name);
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideOverlay();
}

/** After anything that counts: the figures are redrawn, and the game is saved as it stands. */
function changed() {
    moves = spent + trail.length;
    let saved = { room: level, score, spent, path: trail.map(({ dir }) => dir[0]).join('') };
    if (state === 'over') saved = { room: level, score, ended: true };
    if (state === 'cleared') saved = { room: level + 1, score };
    store.set(GAME_KEY, JSON.stringify(saved));
    updateHud();
}

// ---------------------------------------------------------------------------
// Moving Noah
// ---------------------------------------------------------------------------

/** Takes one step, pushing a crate if one is in the way. Says whether it could. */
function move(dir) {
    if (state !== 'playing') return false;
    const next = stepFrom(room, position, dir);
    if (!next) return false;
    if (next.pushed !== null) hint = null;
    trail.push({ dir, before: position });
    position = next;
    moves = spent + trail.length;
    showStep(dir);
    clearNotice();
    if (isLoaded(room, position)) finishRoom();
    else changed();
    return true;
}

/** A press on the floor walks there. One on a crate walks up to it, or pushes if Noah is beside it. */
function tapCell(cell) {
    if (state !== 'playing' || room.wall[cell] !== false || cell === position.noah) return;
    const isCrate = position.crates.includes(cell);
    const beside = (at) => DIRS.find((dir) => at + room.step[dir] === cell);
    if (isCrate && beside(position.noah)) {
        move(beside(position.noah));
        return;
    }
    const way = walkTo(room, position, (at) => (isCrate ? beside(at) !== undefined : at === cell));
    if (way) way.forEach(move);
    else notice('There is no way there without moving a crate.');
}

/** Takes the last step back, or a reset. What hints cost stays spent. */
function undo() {
    if (state !== 'playing') return;
    if (trail.length) {
        position = trail.pop().before;
        showStep();
    } else if (dropped) {
        ({ position, spent, trail } = dropped);
        dropped = null;
        placeAll();
    } else {
        return;
    }
    hint = null;
    clearNotice();
    changed();
}

/**
 * Shows the next push of the shortest way. Asking again before it is made is free, and
 * so is asking when the room can no longer be loaded.
 */
function askHint() {
    if (state !== 'playing' || hint) return;
    const way = solve(room, position);
    if (!way) {
        const steps = stepsBack();
        notice(`This room cannot be finished from here. Undo ${count(steps, 'move')}, or reset.`);
        return;
    }
    let at = position;
    for (const dir of way) {
        const next = stepFrom(room, at, dir);
        if (next.pushed !== null) {
            hint = { crate: next.noah, dir };
            break;
        }
        at = next;
    }
    spent += HINT_MOVES;
    changed();
    tellHint();
}

/** How many steps to undo until the room can be loaded again. Found by halving. */
function stepsBack() {
    let good = 0; // the room can be loaded from trail[good].before
    let bad = trail.length;
    while (bad - good > 1) {
        const middle = (good + bad) >> 1;
        if (solve(room, trail[middle].before)) good = middle;
        else bad = middle;
    }
    return trail.length - good;
}
