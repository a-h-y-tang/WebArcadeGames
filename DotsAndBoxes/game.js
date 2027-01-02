// Dots and Boxes: the game being played, and the journey it belongs to. The rules
// are in rules.js. What this file needs from the page it calls from ui.js and
// draw.js: render(), animate(), stopMotion(), say(), showScreen() and hideOverlay().

const POINTS = { win: 100, field: 20, box: 5, help: -30, least: 50 };
const HINT_SKILL = { playouts: 12 };

// Times in ms: Red's pause before each line, and the pause before the result covers
// the field.
const pace = { reply: 550, result: 1200 };

const NAMES = { [BLUE]: 'Blue', [RED]: 'Red' };
const SAYINGS = {
    drawn: 'That line is already drawn. Choose another.',
    again: 'You closed a box, so you go again.',
    redAgain: 'Red closed a box, so it goes again…',
    thinking: 'Red is thinking…',
    yours: 'Your turn: draw a line between two dots.',
    hint: 'The gold line is a good one.',
};

let journey = null;    // { field, score, tries, helps, pos, ended }, or null
let paused = true;     // a menu covers the field
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    pair: false,       // two people are playing, not the journey
    gap: 'tree',       // what is drawn where there is no box
    board: FIELDS[0].board,
    pos: newPosition(FIELDS[0].board),
    state: 'idle',     // 'idle' | 'playing' | 'over'
    past: [],          // the position before each turn, for undo
    last: -1,          // the line last drawn
    again: false,      // it closed a box, so the same side goes again
    hint: -1,          // the line a hint suggests
    notice: '',        // why a click was refused
};

/** Whether whoever is at the screen may draw now. */
function yourTurn() {
    return game.state === 'playing' && !paused && (game.pair || game.pos.turn === BLUE);
}

const isFresh = () => !game.pos.lines.some(Boolean);

/** A line in words: the dot it starts from, and which way it goes. */
function lineName(i) {
    const { across, x, y } = game.board.lines[i];
    return `dot row ${y + 1}, column ${x + 1}, going ${across ? 'right' : 'down'}`;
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
    Object.assign(game, { pos, last: -1, again: false, hint: -1, notice: '' });
    stopMotion();
}

/** Someone at the screen chooses a line. */
function choose(i) {
    if (!yourTurn()) return;
    if (!game.pos.lines[i]) {
        drawLine(i);
        return;
    }
    game.notice = SAYINGS.drawn;
    say(game.notice);
    render();
}

/** Draws a line for whoever's turn it is. */
function drawLine(i) {
    const { board, pos } = game;
    const next = play(board, pos, i);
    const closed = countOf(pos, 0) - countOf(next, 0);
    game.past.push(pos);
    goTo(next);
    game.last = i;
    game.again = closed > 0;
    say(`${NAMES[pos.turn]}: ${lineName(i)}${closed ? `, closing ${plural(closed, 'box', 'boxes')}` : ''}. `
        + `Blue has ${countOf(next, BLUE)}, red ${countOf(next, RED)}.`);
    animate(i);
    nextTurn();
}

/** Saves the position, and lets Red draw if it is red's turn. */
function nextTurn() {
    if (isOver(game.pos)) {
        finish(winnerOf(game.pos));
        return;
    }
    if (game.pair) {
        savePair(game.pos);
    } else {
        journey.pos = game.pos;
        saveJourney(journey);
    }
    awaitRed();
    render();
}

/** Red draws after a pause, unless a menu is open. */
function awaitRed() {
    clearTimeout(timer);
    if (game.pair || paused || game.state !== 'playing' || game.pos.turn !== RED) return;
    timer = setTimeout(() => {
        drawLine(bestLine(game.board, game.pos, FIELDS[journey.field - 1].skill));
    }, game.again ? pace.reply / 2 : pace.reply); // a long run of boxes need not take long
}

// ---------------------------------------------------------------------------
// Help. It is free with two players, and costs points on the journey.
// ---------------------------------------------------------------------------

function countHelp() {
    if (!game.pair) journey.helps++;
}

/**
 * Which past position undo goes back to, or -1: the last one in which you could
 * draw, or after a restart (an empty field with a past) the one it wiped.
 */
function undoPoint() {
    if (game.pair || isFresh()) return game.past.length - 1;
    return game.past.findLastIndex((pos) => pos.turn === BLUE);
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
    say('Line taken back.');
}

function showHint() {
    if (!yourTurn() || game.hint >= 0) return;
    countHelp();
    game.hint = bestLine(game.board, game.pos, HINT_SKILL);
    game.notice = '';
    say(`Hint: ${lineName(game.hint)}.`);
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

/** Points for a win: more for later fields and for each box you are ahead, fewer for each help. */
function winPoints(field, ahead, helps) {
    return Math.max(POINTS.least, POINTS.win + POINTS.field * field
        + POINTS.box * ahead + POINTS.help * helps);
}

/** Puts a field, or with 0 the board for two, on the screen without starting it. */
function showBoard(field, pos) {
    const { board, gap = 'tree' } = field ? FIELDS[field - 1] : { board: PAIR_BOARD };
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
function finish(winner) {
    game.state = 'over';
    if (game.pair) {
        result = { kind: 'pair', winner };
        savePair(null);
    } else {
        finishField(winner === BLUE);
    }
    render();
    timer = setTimeout(() => showScreen('result'), pace.result);
}

function finishField(won) {
    const { field, helps } = journey;
    result = { kind: won ? 'won' : 'lost', field, points: 0 };
    if (won) {
        result.points = winPoints(field, countOf(game.pos, BLUE) - countOf(game.pos, RED), helps);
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
