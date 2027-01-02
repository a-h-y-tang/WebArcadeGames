// Living Water: the rules. Nothing here touches the page or keeps time: ui.js
// calls advance() with the milliseconds that have gone by.

const ROWS = 7;
const COLS = 9;
const QUEUE_LENGTH = 5;
const MAX_POTS = 3;

// The sides of a square, as bits, so that a pipe's openings are a sum of them.
const N = 1, E = 2, S = 4, W = 8;
const SPOUTS = { '^': N, '>': E, v: S, '<': W };
const OPENINGS = { h: E | W, v: N | S, ne: N | E, es: E | S, sw: S | W, wn: W | N, cross: N | E | S | W };
const BAG = ['h', 'h', 'v', 'v', 'ne', 'ne', 'es', 'es', 'sw', 'sw', 'wn', 'wn', 'cross'];

const PIPE_POINTS = 50;
const EXTRA_POINTS = 100; // for each pipe past the target
const PALM_POINTS = 200;
const PLACE_POINTS = 250;
const POT_POINTS = 500;   // for each waterpot left at the very end
const FAST_PACE = 120;

const opposite = (dir) => (dir === N ? S : dir === S ? N : dir === E ? W : E);
const axisOf = (dir) => (dir === N || dir === S ? 'v' : 'h');
const neighbour = (row, col, dir) => ({
    row: row + (dir === S) - (dir === N),
    col: col + (dir === E) - (dir === W),
});
const makePipe = (type) => ({ type, axes: { h: false, v: false }, wet: false });

const game = {
    // idle → laying → flowing → cleared | spilled → laying … → over.
    // 'waiting' is a game read back from the browser, before it goes on.
    phase: 'idle',
    place: 0,
    score: 0,
    base: 0,          // the score this place was come to with
    gained: 0,        // points from the place just cleared
    pots: MAX_POTS,
    won: false,
    target: PLACES[0].target,
    filled: 0,
    wait: 0,          // milliseconds until the water comes
    fast: false,
    grid: [],         // grid[row][col]: null or a pipe
    stones: new Set(), // 'row,col'
    palms: new Set(),  // those not watered yet
    source: null,     // { row, col, dir }
    head: null,       // { row, col, from, dir, progress }: the square the water is in, 0 to 1 through it
    spill: null,      // { row, col, dir }: where it ran out
    queue: [],
    bag: [],
};

// ---------------------------------------------------------------------
// The pieces
// ---------------------------------------------------------------------

/** Shapes come from a shuffled bag, so none of them stays away for long. */
function drawPiece() {
    if (!game.bag.length) {
        game.bag = [...BAG];
        for (let i = game.bag.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [game.bag[i], game.bag[j]] = [game.bag[j], game.bag[i]];
        }
    }
    return game.bag.pop();
}

function isFree(row, col) {
    return row >= 0 && col >= 0 && row < ROWS && col < COLS
        && !game.grid[row][col]
        && !game.stones.has(`${row},${col}`)
        && !(row === game.source.row && col === game.source.col);
}

const canLay = () => game.phase === 'laying' || game.phase === 'flowing';

/** Lays the first pipe of the queue on a square. Returns whether it could. */
function layAt(row, col) {
    if (!canLay() || !isFree(row, col)) return false;
    game.grid[row][col] = makePipe(game.queue.shift());
    game.queue.push(drawPiece());
    return true;
}

// ---------------------------------------------------------------------
// The water
// ---------------------------------------------------------------------

/** Lets the water out before its time; if it is running already, hurries it. */
function release() {
    if (game.phase === 'flowing') game.fast = true;
    else if (game.phase === 'laying') startFlow();
}

function startFlow() {
    game.phase = 'flowing';
    game.wait = 0;
    game.head = { ...game.source, from: null, progress: 0 };
}

/** Lets `ms` go by: first the wait, then the water from pipe to pipe. */
function advance(ms) {
    while (ms > 0) {
        if (game.phase === 'laying') {
            if (game.wait > ms) { game.wait -= ms; return; }
            ms -= game.wait;
            startFlow();
        } else if (game.phase === 'flowing') {
            const pace = game.fast ? FAST_PACE : PLACES[game.place].pace;
            const left = (1 - game.head.progress) * pace;
            // A hair's breadth of leeway, so that many short steps come out as one long one.
            if (left > ms + 1e-6) { game.head.progress += ms / pace; return; }
            ms -= left;
            enterNext();
        } else return;
    }
}

/** The water leaves its square for the next, or runs out on the ground. */
function enterNext() {
    const { row, col, dir } = game.head;
    const next = neighbour(row, col, dir);
    const pipe = game.grid[next.row]?.[next.col];
    const from = opposite(dir);
    const axis = axisOf(dir);
    const crossing = pipe?.type === 'cross';
    if (!pipe || !(OPENINGS[pipe.type] & from) || (crossing ? pipe.axes[axis] : pipe.wet)) {
        game.head.progress = 1;
        game.spill = { row, col, dir };
        return endFlow();
    }

    pipe.wet = true;
    pipe.axes[axis] = true;
    game.filled += 1;
    game.score += game.filled > game.target ? EXTRA_POINTS : PIPE_POINTS;
    if (game.palms.delete(`${next.row},${next.col}`)) game.score += PALM_POINTS;
    game.head = { ...next, from, dir: crossing ? dir : OPENINGS[pipe.type] ^ from, progress: 0 };
}

function endFlow() {
    if (game.filled >= game.target) {
        game.score += PLACE_POINTS;
        game.gained = game.score - game.base;
        game.phase = 'cleared';
        saveReached(game.place + 2);
        if (game.place === PLACES.length - 1) {
            game.score += game.pots * POT_POINTS;
            game.won = true;
            game.phase = 'over';
        }
    } else {
        game.pots -= 1;
        game.phase = game.pots > 0 ? 'spilled' : 'over';
    }
    saveGame();
}

// ---------------------------------------------------------------------
// From place to place
// ---------------------------------------------------------------------

/** Sets out the ground of a place, with nothing on it. */
function startPlace() {
    const { map, target, wait } = PLACES[game.place];
    Object.assign(game, {
        phase: 'laying', score: game.base, gained: 0, target, wait, filled: 0, fast: false, head: null, spill: null,
        grid: Array.from({ length: ROWS }, () => Array(COLS).fill(null)),
        stones: new Set(), palms: new Set(), bag: [], queue: [],
    });
    map.forEach((line, row) => [...line].forEach((sign, col) => {
        if (sign === '#') game.stones.add(`${row},${col}`);
        else if (sign === 'p') game.palms.add(`${row},${col}`);
        else if (SPOUTS[sign]) game.source = { row, col, dir: SPOUTS[sign] };
    }));
    while (game.queue.length < QUEUE_LENGTH) game.queue.push(drawPiece());
}

/** A new game, from any place (from 0). */
function newGame(place = 0) {
    Object.assign(game, { place, base: 0, pots: MAX_POTS, won: false });
    startPlace();
    saveGame();
}

/** After a place: on to the next one, or the same again after a spill. */
function goOn() {
    if (!['cleared', 'spilled', 'waiting'].includes(game.phase)) return;
    if (game.phase === 'cleared') {
        game.place += 1;
        game.base = game.score;
    }
    startPlace();
    saveGame();
}

/** Puts a finished game away. */
function closeGame() {
    game.phase = 'idle';
    saveGame();
}

// ---------------------------------------------------------------------
// Keeping the game. A place under way is kept as it was at its start.
// ---------------------------------------------------------------------

function saveGame() {
    const { phase, place, score, base, pots, won } = game;
    if (phase === 'idle') store.set(SAVE_KEY, '');
    else if (phase === 'over') store.set(SAVE_KEY, JSON.stringify({ over: true, place, score, pots, won }));
    else if (phase === 'cleared') store.set(SAVE_KEY, JSON.stringify({ place: place + 1, score, pots }));
    else store.set(SAVE_KEY, JSON.stringify({ place, score: base, pots }));
}

function restoreGame() {
    const save = store.getJSON(SAVE_KEY);
    if (!save || !isCount(save.place) || save.place >= PLACES.length || !isCount(save.score)
        || !isCount(save.pots) || save.pots > MAX_POTS || (!save.over && save.pots === 0)) return;
    const { place, score, pots } = save;
    Object.assign(game, { place, base: score, pots });
    startPlace(); // so that there is a board to show behind the menu
    game.phase = save.over ? 'over' : 'waiting';
    game.won = save.over === true && save.won === true;
}
