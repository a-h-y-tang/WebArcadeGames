// A Draught of Fishes: the rules, the other crew, and all state. Nothing here draws.

const START_LIVES = 3;
const MOST_LIVES = 5;
const STAGE = 4;           // something new, and a life, after every four waters
const WATER_POINTS = 100;  // each of these times the water's number
const KEPT_POINTS = 10;    // for a fish of yours not found
const SPARE_POINTS = 2;    // for a square of theirs you had no need to cast at
const LIFE_POINTS = 500;

const THEIR_WAIT = 900;    // ms between your cast and theirs, long enough to see both
const NEXT_WAIT = 700;     // between their two nets
const END_WAIT = 1800;     // to look at the board before the card

// ---------------------------------------------------------------------------
// A crew's half of the water
// ---------------------------------------------------------------------------

const squares = (n, value) => Array.from({ length: n }, () => new Array(n).fill(value));

/** `grid` holds the number of the shoal on a square, or null. */
function newBoard({ size, shoals }, rocks) {
    const board = {
        size,
        grid: squares(size, null),
        cast: squares(size, false),
        rock: squares(size, false),
        shoals: shoals.map((n) => ({ size: n, cells: [], found: 0, along: true })),
    };
    for (const { r, c } of rocks) board.rock[r][c] = true;
    return board;
}

const onBoard = (board, r, c) => r >= 0 && c >= 0 && r < board.size && c < board.size;

const lineOf = (n, r, c, along) => Array.from({ length: n }, (_, i) => (along ? { r, c: c + i } : { r: r + i, c }));

/** The squares a line of n covers from (r, c), or null if one of them is not free. */
function fits(size, n, r, c, along, free) {
    if (r < 0 || c < 0 || (along ? c : r) + n > size || (along ? r : c) >= size) return null;
    const cells = lineOf(n, r, c, along);
    return cells.every(free) ? cells : null;
}

/** Every way a line of n can lie with all its squares free. */
function waysToLie(size, n, free) {
    const ways = [];
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            for (const along of [true, false]) {
                const cells = fits(size, n, r, c, along, free);
                if (cells) ways.push({ r, c, along, cells });
            }
        }
    }
    return ways;
}

const freeOn = (board) => ({ r, c }) => board.grid[r][c] === null && !board.rock[r][c];

/** Lays shoal i from (r, c), if there is room. */
function lay(board, i, r, c, isAlong) {
    const shoal = board.shoals[i];
    const cells = fits(board.size, shoal.size, r, c, isAlong, freeOn(board));
    if (!cells) return false;
    for (const cell of cells) board.grid[cell.r][cell.c] = i;
    Object.assign(shoal, { cells, along: isAlong });
    return true;
}

function takeUp(board, i) {
    for (const { r, c } of board.shoals[i].cells) board.grid[r][c] = null;
    board.shoals[i].cells = [];
}

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

/** Lays every shoal somewhere new. False if the rocks leave no room, which newRocks() rules out. */
function shuffle(board) {
    for (let attempt = 0; attempt < 50; attempt++) {
        board.shoals.forEach((_, i) => takeUp(board, i));
        const laid = board.shoals.every((shoal, i) => {
            const way = pickOne(waysToLie(board.size, shoal.size, freeOn(board)));
            return way && lay(board, i, way.r, way.c, way.along);
        });
        if (laid) return true;
    }
    return false;
}

/** Scatters a water's rocks so that the shoals still have room. */
function newRocks(water) {
    for (;;) {
        const all = lineOf(water.size, 0, 0, false).flatMap(({ r }) => lineOf(water.size, r, 0, true));
        const rocks = Array.from({ length: water.rocks }, () => all.splice(Math.floor(Math.random() * all.length), 1)[0]);
        if (shuffle(newBoard(water, rocks))) return rocks;
    }
}

/**
 * Casts at a square. Null if nobody can cast there; otherwise whether there was a
 * fish, and the number of the shoal if that was the last of it.
 */
function castAt(board, r, c) {
    if (!onBoard(board, r, c) || board.cast[r][c] || board.rock[r][c]) return null;
    board.cast[r][c] = true;
    const i = board.grid[r][c];
    if (i === null) return { fish: false, whole: null };
    const shoal = board.shoals[i];
    shoal.found++;
    return { fish: true, whole: isFound(shoal) ? i : null };
}

const isFound = (shoal) => shoal.found === shoal.size;
const allFound = (board) => board.shoals.every(isFound);

// ---------------------------------------------------------------------------
// The other crew
// ---------------------------------------------------------------------------

/**
 * What a crew casting at this board can see: each square 'open', 'none' (nothing is
 * there, or nothing more) or 'fish' (of a shoal not all found), and the sizes still missing.
 */
function look(board) {
    return {
        size: board.size,
        marks: board.cast.map((row, r) => row.map((cast, c) => {
            if (board.rock[r][c]) return 'none';
            if (!cast) return 'open';
            const i = board.grid[r][c];
            return i === null || isFound(board.shoals[i]) ? 'none' : 'fish';
        })),
        missing: board.shoals.filter((s) => !isFound(s)).map((s) => s.size),
    };
}

const FISH_WEIGHT = 50; // what a way to lie gains for each found fish it runs through

/** The square a crew casts at next. `eye` is how often it is the best one. */
function choose({ size, marks, missing }, eye) {
    const at = ({ r, c }) => marks[r][c];
    const worth = squares(size, 0);
    let best = 0;
    for (const n of missing) {
        for (const { cells } of waysToLie(size, n, (cell) => at(cell) !== 'none')) {
            const weight = FISH_WEIGHT ** cells.filter((cell) => at(cell) === 'fish').length;
            for (const cell of cells) {
                if (at(cell) !== 'open') continue;
                worth[cell.r][cell.c] += weight;
                best = Math.max(best, worth[cell.r][cell.c]);
            }
        }
    }
    const open = [];
    const beside = [];
    const good = [];
    marks.forEach((row, r) => row.forEach((mark, c) => {
        if (mark !== 'open') return;
        open.push({ r, c });
        if (worth[r][c] === best) good.push({ r, c });
        const near = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
        if (near.some(([y, x]) => marks[y] && marks[y][x] === 'fish')) beside.push({ r, c });
    }));
    if (Math.random() < eye) return pickOne(good);
    return pickOne(beside.length ? beside : open);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle'; // idle, placing, casting, ending, paused, cleared, lost, over
let resumeTo = null; // the state a pause goes back to
let won = false;
let gained = false; // the water just finished brought a life
let level = 1;
let water = WATERS[0];
let score = 0;
let lives = START_LIVES;
let best = loadBest();
let reached = loadReached();

let mine = newBoard(water, []);
let theirs = newBoard(water, []);
let hand = -1;      // the shoal waiting to be laid, or -1
let along = true;   // which way it lies
let cursor = { r: 0, c: 0 };
let turn = 'you';   // or 'them'
let nets = 1;       // casts left in this turn
let wait = 0;       // ms until the other crew casts, or the card comes
let clock = 0;      // ms of play, for the picture
let last = null;    // the latest cast: { board, r, c, at }

/** Puts out a water with nothing laid on your half. */
function loadWater(n) {
    level = n;
    water = WATERS[n - 1];
    const rocks = newRocks(water);
    mine = newBoard(water, rocks);
    theirs = newBoard(water, rocks);
    shuffle(theirs);
    hand = 0;
    along = true;
    cursor = { r: Math.floor(water.size / 2), c: Math.floor(water.size / 2) };
    turn = 'you';
    nets = water.nets;
    wait = 0;
    last = null;
}

function begin(n) {
    loadWater(n);
    state = 'placing';
    hideOverlay();
    updateHud();
    say(layWords());
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    begin(n);
}

const nextWater = () => begin(level + 1);
const tryAgain = () => begin(level);

function pauseGame() {
    if (state !== 'placing' && state !== 'casting') return;
    resumeTo = state;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = resumeTo;
    hideOverlay();
}

// ---------------------------------------------------------------------------
// Laying your shoals
// ---------------------------------------------------------------------------

/** Where the shoal in hand would lie with the cursor here: moved in from the edge to fit. */
function layAt({ r, c }) {
    const most = water.size - mine.shoals[hand].size;
    return along ? { r, c: Math.min(c, most) } : { r: Math.min(r, most), c };
}

const nextInHand = () => mine.shoals.findIndex((s) => !s.cells.length);

function layOrTakeUp(r, c) {
    const there = mine.grid[r][c];
    if (there !== null) {
        takeUp(mine, there);
        hand = there;
        along = mine.shoals[there].along;
        say(layWords());
    } else if (hand >= 0) {
        const from = layAt({ r, c });
        if (lay(mine, hand, from.r, from.c, along)) {
            hand = nextInHand();
            say(layWords());
        } else {
            say('There is no room there.');
        }
    }
    updateHud();
}

function turnShoal() {
    if (state !== 'placing' || hand < 0) return;
    along = !along;
    say(layWords());
}

function shuffleMine() {
    if (state !== 'placing') return;
    shuffle(mine);
    hand = -1;
    updateHud();
    say(layWords());
}

/** Starts the casting, once every shoal is laid. */
function ready() {
    if (state !== 'placing' || nextInHand() >= 0) return;
    hand = -1;
    state = 'casting';
    updateHud();
    say(turnWords());
}

// ---------------------------------------------------------------------------
// Casting
// ---------------------------------------------------------------------------

/** What a press on a square does: lay or take up a shoal, or cast. */
function act(r, c) {
    if (!onBoard(mine, r, c)) return;
    cursor = { r, c };
    if (state === 'placing') layOrTakeUp(r, c);
    else if (state === 'casting' && turn === 'you') yourCast(r, c);
}

function yourCast(r, c) {
    const result = castAt(theirs, r, c);
    if (!result) {
        say(theirs.rock[r][c] ? 'That is a rock.' : 'You have cast there already.');
        return;
    }
    last = { board: theirs, r, c, at: clock };
    nets--;
    const over = allFound(theirs);
    if (over) finish();
    else if (!nets) handOver('them', THEIR_WAIT);
    updateHud();
    say(castWords('You', { r, c }, result, theirs) + (over ? ' That is every one!' : ''));
}

function theirCast() {
    const { r, c } = choose(look(mine), water.eye);
    const result = castAt(mine, r, c);
    last = { board: mine, r, c, at: clock };
    nets--;
    const over = allFound(mine);
    if (over) finish();
    else if (!nets) handOver('you', 0);
    else wait = NEXT_WAIT;
    updateHud();
    say(castWords('They', { r, c }, result, mine) + (state === 'casting' && turn === 'you' ? ` ${turnWords()}` : ''));
}

function handOver(to, ms) {
    turn = to;
    nets = water.nets;
    wait = ms;
}

function finish() {
    state = 'ending';
    wait = END_WAIT;
}

/** What the water in hand pays if it is won as it stands. */
function waterPoints() {
    return level * (WATER_POINTS + KEPT_POINTS * fishKept() + SPARE_POINTS * squaresSpared());
}
const fishKept = () => mine.shoals.reduce((sum, s) => sum + s.size - s.found, 0);
const squaresSpared = () => theirs.cast.flat().filter((cast, i) => !cast && !theirs.rock.flat()[i]).length;

function endWater() {
    if (allFound(theirs)) winWater();
    else loseWater();
}

function winWater() {
    score += waterPoints();
    if (level === WATERS.length) {
        won = true;
        score += LIFE_POINTS * lives;
        endGame();
        return;
    }
    gained = level % STAGE === 0 && lives < MOST_LIVES;
    if (gained) lives++;
    state = 'cleared';
    reached = Math.max(reached, loadReached(), level + 1); // another tab may be further on
    store.set(REACHED_KEY, reached);
    updateHud();
    showScreen('cleared');
}

function loseWater() {
    lives--;
    if (!lives) {
        endGame();
        return;
    }
    state = 'lost';
    updateHud();
    showScreen('lost');
}

function endGame() {
    state = 'over';
    best = Math.max(best, score);
    updateHud();
    showScreen(won ? 'won' : 'over');
}

/** Moves play on by ms. Only the other crew and the card after a water wait for it. */
function step(ms) {
    if (state !== 'casting' && state !== 'ending') return;
    clock += ms;
    if (state === 'casting' && turn === 'you') return;
    wait -= ms;
    if (wait > 0) return;
    if (state === 'ending') endWater();
    else theirCast();
}

// ---------------------------------------------------------------------------
// Saying it in words
// ---------------------------------------------------------------------------

const placeName = ({ r, c }) => `${String.fromCharCode(65 + c)}${r + 1}`;

/** A square and what the player may know is on it, for a screen reader. */
function squareWords(board, { r, c }) {
    const seen = board === mine || board.cast[r][c];
    const what = [
        board.rock[r][c] && 'a rock',
        seen && board.grid[r][c] !== null && 'a fish',
        board.cast[r][c] && board.grid[r][c] === null && 'nothing',
    ].find(Boolean);
    return placeName({ r, c }) + (what ? `, ${what}` : '');
}

function layWords() {
    if (hand < 0) return 'All laid. Choose Ready, or a shoal to move it.';
    return `Lay your shoal of ${mine.shoals[hand].size}. It lies ${along ? 'along' : 'down'}.`;
}

function turnWords() {
    return nets > 1 ? `Your turn: cast ${nets} nets.` : 'Your turn to cast.';
}

function castWords(who, cell, { fish, whole }, board) {
    const start = `${who} cast at ${placeName(cell)}:`;
    if (whole !== null) return `${start} the whole shoal of ${board.shoals[whole].size}!`;
    return `${start} ${fish ? 'a fish!' : 'nothing.'}`;
}
