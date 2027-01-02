// Hex: the game being played, and the journey it belongs to. The rules are
// in rules.js. What this file needs from the page it calls from ui.js and
// draw.js: render(), drop(), say(), showScreen(), hideOverlay(), marksFirst()
// and unmark().

const POINTS = { win: 100, place: 20, stone: 3, rows: 3, help: -30, least: 50 };
const HINT_SKILL = { playouts: 3000, swap: true };
const DUO = { // the board two people share
    name: 'Two players', size: 11, first: RED,
    tip: 'Red joins top to bottom, Blue left to right. Red goes first.',
};

// Waits in ms: before Blue answers, and before the result covers the board.
const pace = { reply: 500, result: 2000 };

let journey = null;    // { place, score, tries, helps, moves, ended }, or null
let duo = false;       // two people are playing each other, outside the journey
let paused = true;     // a menu covers the board
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    table: null,       // the Table being played on
    state: 'idle',     // 'idle' | 'playing' | 'over'
    cleared: null,     // the moves a restart threw away, until the next one is played
    hint: null,        // { at, why }
    notice: '',        // a key of TIPS: why a cell was refused
    line: [],          // the winning chain

    /** Puts any moves on the board, for tests. */
    setUp(moves) {
        begin(moves);
        nextTurn();
    },
};

const placeNow = () => (duo ? DUO : PLACES[journey.place - 1]);

/** Whether a side is played by hand. Against the computer you are Red. */
const isYours = (side) => duo || side === RED;

/** Whether you are to move. */
function yourTurn() {
    return game.state === 'playing' && !paused && isYours(game.table.turn);
}

/** Where your last move comes in the moves, or -1. */
const yourLast = () => game.table.moves.findLastIndex((_, k) => isYours(game.table.mover(k)));

/** Whether you have yet to make a move. */
const isFresh = () => yourLast() < 0;

/** What a cell is called aloud: a letter for the column, and rows from the top. */
function cellName(i) {
    const { size } = game.table;
    return 'abcdefghijk'[i % size] + (Math.floor(i / size) + 1);
}

const sideName = (side) => (side === RED ? 'Red' : 'Blue');

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

/** A game starts, or is taken up again, after these moves. */
function begin(moves) {
    clearTimeout(timer);
    result = null;
    game.state = 'playing';
    game.cleared = null;
    goTo(moves);
}

/** Lays the board out afresh. */
function goTo(moves) {
    const { size, first } = placeNow();
    Object.assign(game, { table: new Table(size, first, moves), hint: null, notice: '', line: [] });
    unmark();
}

/** Whether you may play on a cell. If a stone is in the way, says so. */
function mayPlay(i) {
    if (!yourTurn()) return false;
    game.notice = game.table.canPlay(i) ? '' : 'taken';
    if (game.notice) say(TIPS.taken);
    return !game.notice;
}

/** You play on a cell. */
function choose(i) {
    if (mayPlay(i)) commit(i);
    else render();
}

/** You take the first stone instead of answering it. */
function swap() {
    if (yourTurn() && game.table.canSwap) commit(SWAP);
}

/** Makes a move for whoever's turn it is. */
function commit(move) {
    const side = game.table.turn;
    game.table.play(move);
    Object.assign(game, { hint: null, notice: '' });
    if (isYours(side)) game.cleared = null;
    drop(game.table.last);
    say(`${sideName(side)}: ${move === SWAP ? 'takes the stone, now at ' : ''}${cellName(game.table.last)}.`);
    nextTurn();
}

function nextTurn() {
    const end = game.table.outcome();
    if (end) {
        finish(end);
        return;
    }
    keepMoves();
    awaitBlue();
    render();
}

/** The computer answers after a pause, unless a menu is open. */
function awaitBlue() {
    clearTimeout(timer);
    if (game.state !== 'playing' || paused || isYours(game.table.turn)) return;
    timer = setTimeout(() => {
        commit(bestMove(game.table, placeNow().skill));
    }, pace.reply);
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

/** Help costs points, though not between two players. */
function countHelp() {
    if (!duo) journey.helps++;
}

function canUndo() {
    return game.state === 'playing' && !paused && (!isFresh() || Boolean(game.cleared));
}

/** Takes back your last move and any reply, or a restart. */
function undo() {
    if (!canUndo()) return;
    const moves = isFresh() ? game.cleared : game.table.moves.slice(0, yourLast());
    game.cleared = null;
    countHelp();
    goTo(moves);
    nextTurn();
    say('Taken back.');
}

function showHint() {
    if (!yourTurn() || game.hint) return;
    const at = bestMove(game.table, HINT_SKILL);
    game.hint = { at, why: reasonFor(game.table, at) };
    game.notice = '';
    if (marksFirst()) unmark(); // or the words about the mark would hide the hint's
    countHelp();
    say(`Hint: ${at === SWAP ? '' : `${cellName(at)}. `}${HINTS[game.hint.why]}`);
    keepMoves();
    render();
}

/** Clears the board. It can be undone, so a slip of the finger is no loss. */
function restart() {
    if (game.state !== 'playing' || paused || isFresh()) return;
    countHelp();
    game.cleared = [...game.table.moves];
    goTo([]);
    nextTurn();
    say('Started again.');
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

/** Points for a win: more for later places and fewer stones, less for each help. */
function winPoints(place, size, stones, helps) {
    const quick = POINTS.stone * Math.max(0, POINTS.rows * size - stones);
    return Math.max(POINTS.least, POINTS.win + POINTS.place * place + quick + POINTS.help * helps);
}

function newJourney(place) {
    journey = { place, score: 0, tries: TRIES, helps: 0, moves: [] };
    playPlace();
}

/** Opens the journey's place, taking up the saved moves if there are any. */
function playPlace() {
    duo = false;
    paused = false;
    begin(journey.moves);
    hideOverlay();
    nextTurn();
}

/** Opens a game for two players, after these moves. */
function startDuo(moves = loadDuo()) {
    duo = true;
    paused = false;
    begin(moves);
    hideOverlay();
    nextTurn();
}

/** Saves the moves after every turn, so a game survives the page closing. */
function keepMoves() {
    if (duo) {
        saveDuo(game.table.moves);
        return;
    }
    journey.moves = [...game.table.moves];
    saveJourney(journey);
}

/** The game is over. What it does to the journey is saved at once; the screen follows. */
function finish({ winner, line }) {
    clearTimeout(timer);
    Object.assign(game, { state: 'over', line });
    if (duo) {
        result = { kind: 'duo', winner, stones: game.table.stones };
        saveDuo([]);
    } else {
        scoreGame(winner === RED);
    }
    say(tipText());
    render();
    timer = setTimeout(() => showScreen('result'), pace.result);
}

/** What a finished game does to the journey. */
function scoreGame(won) {
    const { place, helps } = journey;
    result = { kind: won ? 'won' : 'lost', place, points: 0 };
    if (won) {
        const { size, cells } = game.table;
        result.points = winPoints(place, size, cells.filter((v) => v === RED).length, helps);
        journey.score += result.points;
    } else {
        journey.tries--;
    }
    Object.assign(result, { score: journey.score, tries: journey.tries });

    const finished = won && place === PLACES.length;
    if (finished || !journey.tries) {
        closeJourney(finished);
    } else {
        journey = { ...journey, place: won ? place + 1 : place, helps: 0, moves: [] };
        reach(journey.place);
        saveJourney(journey);
    }
}

/** Ends the journey. Until its score is signed it stays saved, marked as ended. */
function closeJourney(finished) {
    const { place, score, tries } = journey;
    result = { ...result, ended: true, finished, place, score, tries };
    saveJourney({ place, score, tries, helps: 0, ended: true });
    journey = null;
}

/** Ended by choice, from the menu. */
function endJourney() {
    clearTimeout(timer);
    duo = false;
    game.state = 'idle';
    result = { kind: 'left' };
    closeJourney(false);
    showScreen('result');
}

/** Puts an ended journey in the list, if it belongs there, and forgets it. */
function signScore(name) {
    const rank = addScore(name, result.score, result.place);
    saveJourney(null);
    return rank;
}

/** What the last visit left behind: a journey to go on with, or a score nobody signed. */
function restoreJourney() {
    const saved = loadJourney();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.place);
        saveJourney(null);
    } else {
        journey = saved;
    }
}
