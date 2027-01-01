// Untangle: the net in hand, its clock and its score. After every change it calls refresh,
// showScreen or showBoard, which are in ui.js.

const PAY = { line: 20, move: 20, second: 1, hint: 50, least: 50 };
const MOVES_A_DOT = 2;       // a net untangled in fewer is paid for the moves saved
const SECONDS_A_LINE = 10;   // and one untangled faster than this is paid for speed

let state = 'menu';  // 'menu', 'playing' or 'over'
let game = null;     // { number, moves, hints, hinted, time, before }, `before` being the moves a restart put aside
let net = null;      // { lines, start, answer }
let dots = [];       // where the dots are
let advice = null;   // the move last hinted, until a dot is moved
let message = '';    // what the status line says
let since = null;    // when the clock was last started, or null while it stands
let kept = '';       // this net's game as it was last read or saved

const crossings = () => countCrossings(dots, net.lines);
const canUndo = () => game.moves.length > 0 || Boolean(game.before);

// ---------------------------------------------------------------------------
// The clock
// ---------------------------------------------------------------------------

/** Milliseconds this net has been in play. */
const playTime = () => game.time + (since === null ? 0 : Math.round(performance.now() - since));

function stopClock() {
    if (since === null) return;
    game.time = playTime();
    since = null;
}
function runClock() {
    stopClock();
    if (state === 'playing' && !document.hidden) since = performance.now();
}

// ---------------------------------------------------------------------------
// The score
// ---------------------------------------------------------------------------

/** What an untangled net pays: [points, reason]. */
function payments() {
    const { length } = net.lines;
    const saved = Math.max(0, MOVES_A_DOT * dots.length - game.moves.length);
    const spare = Math.max(0, SECONDS_A_LINE * length - Math.floor(playTime() / 1000));
    return [
        [PAY.line * length, 'for lines'], [PAY.move * saved, 'for moves saved'], [PAY.second * spare, 'for speed'],
        [-PAY.hint * game.hints, `for ${plural(game.hints, 'hint')}`],
    ].filter(([points]) => points);
}
const score = () => Math.max(PAY.least, payments().reduce((sum, [points]) => sum + points, 0));

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

const replay = (moves) => moves.reduce((now, [dot, x, y]) => put(now, dot, { x, y }), net.start);

/** The saved game of the net laid out, or null if there is none that is sound. */
function readGame(number) {
    const saved = loadGames()[number - 1];
    if (!saved) return null;
    const { moves, hints, hinted, time, before } = saved;
    const isPlace = (n) => Number.isInteger(n) && n >= EDGE && n <= SIZE - EDGE;
    const isMove = (move) => Array.isArray(move) && isCount(move[0]) && move[0] < net.start.length && isPlace(move[1]) && isPlace(move[2]);
    const isMoves = (list) => Array.isArray(list) && list.every(isMove);
    if (!isMoves(moves) || !(before === null || isMoves(before)) || !isCount(hints) || !isCount(time)) return null;
    if (!countCrossings(replay(moves), net.lines).count) return null;
    return { number, moves, hints, hinted: hinted === true, time, before };
}

const savedText = (number) => JSON.stringify(loadGames()[number - 1]);

function saveGame() {
    const { number, ...rest } = game;
    keepGame(number, state === 'over' ? null : { ...rest, time: playTime() });
    save(LAST_KEY, number);
    kept = savedText(number);
}

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

const made = new Map();

/** Lays out a net, with the game saved for it unless a fresh one is wanted. Returns whether there was one. */
function layNet(number, isFresh = false) {
    if (!made.has(number)) made.set(number, buildNet(NETS[number - 1]));
    net = made.get(number);
    const saved = isFresh ? null : readGame(number);
    game = saved || { number, moves: [], hints: 0, hinted: false, time: 0, before: null };
    since = null;
    dots = replay(game.moves);
    advice = game.hinted ? findHint(net, dots) : null;
    message = advice ? hintText() : '';
    kept = savedText(number);
    return Boolean(saved);
}

function play() {
    state = 'playing';
    runClock();
    saveGame();
    showBoard();
}

function newGame(number) {
    layNet(number, true);
    play();
}

/** Goes on with a net, or begins it. */
function resumeGame(number) {
    layNet(number);
    play();
}

/** Forgets the hint, which was only about the places just left. */
function settle(text) {
    advice = null;
    game.hinted = false;
    message = text;
}

const keepIn = (v) => Math.round(Math.min(SIZE - EDGE, Math.max(EDGE, v)));

function moveDot(i, x, y) {
    if (state !== 'playing') return;
    const was = crossings().count;
    const spot = { x: keepIn(x), y: keepIn(y) };
    dots = put(dots, i, spot);
    game.moves.push([i, spot.x, spot.y]);
    game.before = null;
    const { count } = crossings();
    settle(count === was ? 'As many crossings as before.' : `${plural(Math.abs(was - count), count < was ? 'fewer crossing' : 'more crossing')}.`);
    if (!count) return endNet();
    saveGame();
    refresh();
}

function undo() {
    if (state !== 'playing') return;
    settle(canUndo() ? 'Undone.' : 'There is nothing to undo.');
    if (game.moves.length) game.moves.pop();
    else if (game.before) {
        game.moves = game.before; // taking back a restart
        game.before = null;
    }
    dots = replay(game.moves);
    saveGame();
    refresh();
}

/** Puts every dot back where it started. Time and hints stay charged. */
function restart() {
    if (state !== 'playing') return;
    settle('');
    if (game.moves.length) {
        game.before = game.moves;
        game.moves = [];
        message = 'Back to the start. Undo brings your moves back.';
    }
    dots = net.start;
    saveGame();
    refresh();
}

/** Marks a move. It is charged once, however often it is asked for before a dot is moved. */
function giveHint() {
    if (state !== 'playing' || advice) return;
    advice = findHint(net, dots);
    game.hinted = true;
    game.hints++;
    message = hintText();
    saveGame();
    refresh();
}

/** The score is kept by the screen that follows. */
function endNet() {
    stopClock();
    state = 'over';
    message = 'No lines cross.';
    addUntangled(game.number, score(), game.moves.length);
    saveGame();
    refresh();
    showScreen('over');
}
