// Chain Reaction: the game being played, and the journey it belongs to. The rules
// are in rules.js. What this file needs from the page it calls from ui.js and
// draw.js: render(), animate(), say(), showScreen() and hideOverlay().

const POINTS = { win: 100, field: 20, turn: 5, help: -30, least: 50 };
const HINT_SKILL = { nodes: 6000 };

// Times in ms: Blue's pause before it plants, one round of bursts, and the pause
// before the result covers the field.
const pace = { reply: 600, wave: 260, result: 1200 };

const NAMES = { [RED]: 'Red', [BLUE]: 'Blue' };
const REFUSED = {
    [RED]: 'Red flowers grow there. Choose an empty plot or one of your own.',
    [BLUE]: 'Blue flowers grow there. Choose an empty plot or one of your own.',
    gap: 'Nothing grows there. Choose an empty plot or one of your own.',
};

let journey = null;    // { field, score, tries, helps, pos, ended }, or null
let paused = true;     // a menu covers the field
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    pair: false,       // two people are playing, not the journey
    gap: 'stone',      // what is drawn where there is no plot
    board: FIELDS[0].board,
    pos: newPosition(FIELDS[0].board),
    state: 'idle',     // 'idle' | 'playing' | 'over'
    past: [],          // the position before each turn, for undo
    last: -1,          // the plot last planted in
    hint: -1,          // the plot a hint suggests
    notice: '',        // why a click was refused
};

/** Whether whoever is at the screen may plant now. */
function yourTurn() {
    return game.state === 'playing' && !paused && !motion && (game.pair || sideToMove(game.pos) === RED);
}

const isFresh = () => turnsPlayed(game.pos) === 0;

function plotName(i) {
    const [x, y] = game.board.plots[i];
    return `row ${y + 1}, column ${x + 1}`;
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

/** Begins a game on the board in use from this position. */
function startFrom(pos) {
    result = null;
    Object.assign(game, { state: 'playing', past: [] });
    goTo(pos);
    nextTurn();
}

/** Puts a position on the field and drops everything that belonged to the old one. */
function goTo(pos) {
    clearTimeout(timer);
    Object.assign(game, { pos, last: -1, hint: -1, notice: '' });
    stopMotion();
}

/** Someone at the screen chooses a plot, or -1 for a place with none. */
function choose(i) {
    if (!yourTurn()) return;
    const side = sideToMove(game.pos);
    if (canPlay(game.pos, i, side)) {
        plant(i);
        return;
    }
    game.notice = i < 0 ? REFUSED.gap : REFUSED[-side];
    say(game.notice);
    render();
}

/** Plays a whole turn for whoever's turn it is. */
function plant(i) {
    const { board, pos } = game;
    const side = sideToMove(pos);
    const waves = [];
    const next = play(board, pos, i, side, waves);
    game.past.push(pos);
    goTo(next);
    game.last = i;
    say(`${NAMES[side]}: ${plotName(i)}${waves.length ? `, ${plural(waves.length, 'round')} of bursts` : ''}. `
        + `Red has ${plural(plotsOf(next, RED), 'plot')}, blue ${plotsOf(next, BLUE)}.`);
    nextTurn(animate(pos, i, waves));
}

/** Saves the position and hands the turn over, once `wait` ms of bursts have been shown. */
function nextTurn(wait = 0) {
    const winner = winnerOf(game.pos);
    if (winner) {
        finish(winner, wait);
        return;
    }
    if (game.pair) {
        savePair(game.pos);
    } else {
        journey.pos = game.pos;
        saveJourney(journey);
    }
    awaitBlue(wait);
    render();
}

/** Blue answers after a pause, unless a menu is open. */
function awaitBlue(wait = 0) {
    clearTimeout(timer);
    if (game.pair || paused || game.state !== 'playing' || sideToMove(game.pos) !== BLUE) return;
    timer = setTimeout(() => {
        plant(bestPlot(game.board, game.pos, FIELDS[journey.field - 1].skill));
    }, wait + pace.reply);
}

// ---------------------------------------------------------------------------
// Help. It is free with two players, and costs points on the journey.
// ---------------------------------------------------------------------------

function countHelp() {
    if (!game.pair) journey.helps++;
}

/**
 * Which past position undo goes back to, or -1: the last one in which you could
 * plant, or after a restart (an empty field with a past) the one it wiped.
 */
function undoPoint() {
    if (game.pair || isFresh()) return game.past.length - 1;
    return game.past.findLastIndex((pos) => sideToMove(pos) === RED);
}

const canUndo = () => game.state === 'playing' && !paused && undoPoint() >= 0;
const canRestart = () => game.state === 'playing' && !paused && !isFresh();

function undo() {
    if (!canUndo()) return;
    countHelp();
    const at = undoPoint();
    const pos = game.past[at];
    game.past.length = at;
    goTo(pos);
    nextTurn();
    say('Turn taken back.');
}

function showHint() {
    if (!yourTurn() || game.hint >= 0) return;
    countHelp();
    game.hint = bestPlot(game.board, game.pos, HINT_SKILL);
    game.notice = '';
    say(`Hint: ${plotName(game.hint)}.`);
    nextTurn(); // still yours: this only saves the cost
}

/** Back to the start of this field. It can be undone, so a slip of the finger is no loss. */
function restart() {
    if (!canRestart()) return;
    countHelp();
    game.past.push(game.pos);
    goTo(newPosition(game.board));
    nextTurn();
    say('Started again.');
}

// ---------------------------------------------------------------------------
// The journey, and the game for two
// ---------------------------------------------------------------------------

/** Points for a win: more for later fields and turns saved, fewer for each help. */
function winPoints(field, turnsSaved, helps) {
    return Math.max(POINTS.least, POINTS.win + POINTS.field * field
        + POINTS.turn * Math.max(0, turnsSaved) + POINTS.help * helps);
}

/** Puts a field, or with 0 the board for two, on the screen without starting it. */
function showBoard(field, pos) {
    const { board, gap = 'stone' } = field ? FIELDS[field - 1] : { board: PAIR_BOARD };
    Object.assign(game, { pair: !field, board, gap, state: 'idle' });
    cursor = -1; // it belonged to the last board
    goTo(pos || newPosition(board));
}

function newJourney(field) {
    journey = { field, score: 0, tries: TRIES, helps: 0 };
    playField();
}

/** Opens the journey's field, taking up the saved position if there is one. */
function playField() {
    showBoard(journey.field, journey.pos);
    hideOverlay();
    startFrom(game.pos);
}

function playPair() {
    showBoard(0, loadPair());
    hideOverlay();
    startFrom(game.pos);
}

/** The game is over. What that does to the journey is saved at once; the screen follows. */
function finish(winner, wait) {
    game.state = 'over';
    if (game.pair) {
        result = { kind: 'pair', winner };
        savePair(null);
    } else {
        finishField(winner === RED);
    }
    render();
    timer = setTimeout(() => showScreen('result'), wait + pace.result);
}

function finishField(won) {
    const { field, helps } = journey;
    result = { kind: won ? 'won' : 'lost', field, points: 0 };
    if (won) {
        const yourTurns = Math.ceil(turnsPlayed(game.pos) / 2);
        result.points = winPoints(field, game.board.plots.length - yourTurns, helps);
        journey.score += result.points;
    } else {
        journey.tries--;
    }
    Object.assign(result, { score: journey.score, tries: journey.tries });

    const finished = won && field === FIELDS.length;
    if (finished || !journey.tries) {
        closeJourney(finished);
    } else {
        journey = { field: won ? field + 1 : field, score: journey.score, tries: journey.tries, helps: 0 };
        reach(journey.field);
        saveJourney(journey);
    }
}

/** Ends the journey. Until its score is signed it stays saved, marked as ended. */
function closeJourney(finished) {
    const { field, score, tries } = journey;
    result = { ...result, ended: true, finished, field, score, tries };
    saveJourney({ field, score, tries, helps: 0, ended: true });
    journey = null;
}

/** Ended by choice, from the menu. */
function endJourney() {
    showBoard(journey.field, journey.pos);
    result = { kind: 'left' };
    closeJourney(false);
    showScreen('result');
}

/** Puts an ended journey in the list, if it belongs there, and forgets it. Returns its rank, or -1. */
function signScore(name) {
    const saved = loadJourney();
    if (!saved || !saved.ended) return -1; // another tab has already signed it
    const rank = addScore(name, result.score, result.field);
    saveJourney(null);
    return rank;
}

/** What the last visit left behind: a journey to go on with, or a score nobody signed. */
function restoreJourney() {
    const saved = loadJourney();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.field);
        saveJourney(null);
    } else {
        journey = saved;
    }
}
