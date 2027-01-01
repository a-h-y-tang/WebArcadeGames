// Gomoku: the game being played, and the journey it belongs to. The rules are
// in rules.js. What this file needs from the page it calls from ui.js and
// draw.js: render(), drop(), say(), showScreen(), hideOverlay(), marksFirst()
// and unmark().

const POINTS = { win: 100, place: 20, stone: 3, stones: 40, help: -30, least: 50 };
const HINT_SKILL = { nodes: 1500 };

// Waits in ms: before White answers, and before the result covers the board.
const pace = { reply: 500, result: 2000 };

let journey = null;    // { place, score, tries, helps, moves, ended }, or null
let paused = true;     // a menu covers the board
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    table: null,       // the Table being played on
    state: 'idle',     // 'idle' | 'playing' | 'over'
    cleared: null,     // the moves a restart threw away, until the next one is played
    hint: null,        // { at, why }
    notice: '',        // a key of TIPS: why a point was refused
    line: [],          // the winning stones

    /** Puts any moves on the board, for tests. */
    setUp(moves) {
        begin(moves);
        nextTurn();
    },
};

const placeNow = () => PLACES[journey.place - 1];

/** Whether you are to move. */
function yourTurn() {
    return game.state === 'playing' && !paused && game.table.turn === BLACK;
}

/** Where your last stone comes in the moves, or -1. */
const yourLast = () => game.table.moves.findLastIndex((i) => game.table.cells[i] === BLACK);

/** Whether you have yet to play a stone. */
const isFresh = () => yourLast() < 0;

/** What a point is called aloud: a letter for the column, and rows from the bottom. */
function pointName(i) {
    const { size } = game.table;
    return 'abcdefghijklmno'[i % size] + (size - Math.floor(i / size));
}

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

/** Whether you may play on a point. If a stone is in the way, says so. */
function canPlay(i) {
    if (!yourTurn()) return false;
    game.notice = game.table.cells[i] === EMPTY ? '' : 'taken';
    if (game.notice) say(TIPS.taken);
    return !game.notice;
}

/** You play on a point. */
function choose(i) {
    if (canPlay(i)) commit(i);
    else render();
}

/** Plays a stone for whoever's turn it is. */
function commit(i) {
    const side = game.table.turn;
    game.table.play(i);
    Object.assign(game, { hint: null, notice: '' });
    if (side === BLACK) game.cleared = null;
    drop(i);
    say(`${side === BLACK ? 'You' : 'White'}: ${pointName(i)}.`);
    nextTurn();
}

function nextTurn() {
    const end = game.table.outcome();
    if (end) {
        finish(end);
        return;
    }
    keepMoves();
    awaitWhite();
    render();
}

/** White answers after a pause, unless a menu is open. */
function awaitWhite() {
    clearTimeout(timer);
    if (game.state !== 'playing' || paused || game.table.turn !== WHITE) return;
    timer = setTimeout(() => {
        const { size, first, moves } = game.table;
        commit(bestPoint(size, first, moves, placeNow().skill));
    }, pace.reply);
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

function canUndo() {
    return game.state === 'playing' && !paused && (!isFresh() || Boolean(game.cleared));
}

/** Takes back your last stone and any reply, or a restart. */
function undo() {
    if (!canUndo()) return;
    const moves = isFresh() ? game.cleared : game.table.moves.slice(0, yourLast());
    game.cleared = null;
    journey.helps++;
    goTo(moves);
    nextTurn();
    say('Taken back.');
}

function showHint() {
    if (!yourTurn() || game.hint) return;
    const { table } = game;
    const at = bestPoint(table.size, table.first, table.moves, HINT_SKILL);
    game.hint = { at, why: reasonFor(new Table(table.size, table.first, table.moves), at) };
    game.notice = '';
    if (marksFirst()) unmark(); // or the words about the mark would hide the hint's
    journey.helps++;
    say(`Hint: ${pointName(at)}. ${HINTS[game.hint.why]}`);
    keepMoves();
    render();
}

/** Clears the board. It can be undone, so a slip of the finger is no loss. */
function restart() {
    if (game.state !== 'playing' || paused || isFresh()) return;
    journey.helps++;
    game.cleared = [...game.table.moves];
    goTo([]);
    nextTurn();
    say('Started again.');
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

/** Points for a win: more for later places and fewer stones, less for each help. */
function winPoints(place, stones, helps) {
    const quick = POINTS.stone * Math.max(0, POINTS.stones - stones);
    return Math.max(POINTS.least, POINTS.win + POINTS.place * place + quick + POINTS.help * helps);
}

function newJourney(place) {
    journey = { place, score: 0, tries: TRIES, helps: 0, moves: [] };
    playPlace();
}

/** Opens the journey's place, taking up the saved moves if there are any. */
function playPlace() {
    paused = false;
    begin(journey.moves);
    hideOverlay();
    nextTurn();
}

/** Saves the moves after every turn, so a journey survives the page closing. */
function keepMoves() {
    journey.moves = [...game.table.moves];
    saveJourney(journey);
}

/** The game is over. What it does to the journey is saved at once; the screen follows. */
function finish({ winner, line }) {
    clearTimeout(timer);
    Object.assign(game, { state: 'over', line });
    const { place, helps } = journey;
    const won = winner === BLACK;
    result = { kind: ['draw', 'won', 'lost'][winner], place, points: 0 };
    if (won) {
        const stones = game.table.cells.filter((v) => v === BLACK).length;
        result.points = winPoints(place, stones, helps);
        journey.score += result.points;
        store.set(WINS_KEY, loadWins() + 1);
    } else if (winner === WHITE) {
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
    render();
    timer = setTimeout(() => showScreen('result'), pace.result);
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
